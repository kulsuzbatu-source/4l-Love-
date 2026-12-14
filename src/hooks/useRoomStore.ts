import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_APP_STATE,
  DEFAULT_CINEMA_SYNC,
  DEFAULT_USERS,
  type AppState,
  type CinemaMessage,
  type CinemaSyncState,
  type GameCategory,
  type GroupMessage,
  type MemoryItem,
  type ProfileId,
  type UserProfile,
} from '../types/app';
import {
  applyVoteToScores,
  isSafeImageSource,
  isValidPin,
  pickNextCuratedQuestion,
  swapSeats,
} from '../utils/roomLogic';
import { buildRoomWsUrl, computeReconnectDelay } from '../utils/realtimeLogic';
import type { OnlinePeer, SignalingEnvelope } from './useWebRTCMesh';

const LOCAL_STORAGE_KEY = 'dortlu_love_v3_state';
const SESSION_PIN_KEY = 'dortlu_pin_verified';
const SESSION_USER_KEY = 'dortlu_current_user';
const CLOUD_ROOM_KEY = 'dortlu_cloud_room_id';
const CHANNEL_NAME = 'dortlu_love_sync_v3';

interface BroadcastPacket {
  type: 'STATE_UPDATE' | 'EMOJI_BLAST' | 'NUDGE_USER';
  payload?: AppState;
  emoji?: string;
  targetId?: ProfileId;
  fromName?: string;
}

function loadInitialLocalState(): AppState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return DEFAULT_APP_STATE;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      ...DEFAULT_APP_STATE,
      ...parsed,
      users: Array.isArray(parsed.users) && parsed.users.length === 4 ? parsed.users : DEFAULT_USERS,
      scores: parsed.scores || DEFAULT_APP_STATE.scores,
      seatOrder:
        Array.isArray(parsed.seatOrder) && parsed.seatOrder.length === 4
          ? parsed.seatOrder
          : DEFAULT_APP_STATE.seatOrder,
      cinemaSync: {
        ...DEFAULT_CINEMA_SYNC,
        ...(parsed.cinemaSync || {}),
      },
      game: {
        ...DEFAULT_APP_STATE.game,
        ...(parsed.game || {}),
      },
      dj: {
        ...DEFAULT_APP_STATE.dj,
        ...(parsed.dj || {}),
      },
    };
  } catch {
    return DEFAULT_APP_STATE;
  }
}

function isAutostartMode(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export function useRoomStore() {
  const autostart = isAutostartMode();
  const [appState, setAppState] = useState<AppState>(loadInitialLocalState);
  const [pinVerified, setPinVerified] = useState<boolean>(
    () => autostart || sessionStorage.getItem(SESSION_PIN_KEY) === 'true'
  );
  const [currentUserId, setCurrentUserId] = useState<ProfileId | null>(() => {
    if (autostart) return 'u1';
    const saved = sessionStorage.getItem(SESSION_USER_KEY);
    return saved === 'u1' || saved === 'u2' || saved === 'u3' || saved === 'u4' ? saved : null;
  });

  // Cloud state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudRoomId, setCloudRoomId] = useState<string | null>(
    () => localStorage.getItem(CLOUD_ROOM_KEY) || null
  );
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);

  // Ephemeral UI effects
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState(false);
  const [floatingEmojis, setFloatingEmojis] = useState<{ id: string; emoji: string; rightPx: number }[]>([]);
  const [aiQuestionLoading, setAiQuestionLoading] = useState(false);
  const [aiQuestionNotice, setAiQuestionNotice] = useState<string | null>(null);

  const channelRef = useRef<BroadcastChannel | null>(null);
  const currentUserRef = useRef<ProfileId | null>(currentUserId);
  currentUserRef.current = currentUserId;
  const seenEventIdsRef = useRef<Set<string>>(new Set());

  // WebSocket signaling & presence state
  const localClientIdRef = useRef<string>(
    `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  );
  const wsRef = useRef<WebSocket | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [onlinePeers, setOnlinePeers] = useState<OnlinePeer[]>([]);
  const mediaPresenceRef = useRef({ micEnabled: false, camEnabled: false });
  const signalSubscribersRef = useRef<Set<(msg: SignalingEnvelope) => void>>(new Set());

  // Firestore real-time room listeners when connected to a cloud room
  const isCloudConnected = Boolean(authReady && firebaseUser && cloudRoomId);
  const isCloudConnectedRef = useRef(isCloudConnected);
  isCloudConnectedRef.current = isCloudConnected;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const triggerLocalNudge = useCallback(
    (fromName: string) => {
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      setIsShaking(true);
      window.setTimeout(() => setIsShaking(false), 950);
      showToast(`${fromName} seni dürttü!`);
    },
    [showToast]
  );

  const spawnFloatingEmoji = useCallback((emoji: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const rightPx = Math.round(24 + Math.random() * 56);
    setFloatingEmojis((prev) => [...prev, { id, emoji, rightPx }]);
    window.setTimeout(() => {
      setFloatingEmojis((prev) => prev.filter((item) => item.id !== id));
    }, 2100);
  }, []);

  const sendWsSignal = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const subscribeWsSignal = useCallback((handler: (msg: SignalingEnvelope) => void) => {
    signalSubscribersRef.current.add(handler);
    return () => {
      signalSubscribersRef.current.delete(handler);
    };
  }, []);

  const updatePresenceMedia = useCallback(
    (micEnabled: boolean, camEnabled: boolean) => {
      mediaPresenceRef.current = { micEnabled, camEnabled };
      sendWsSignal({
        type: 'presence:update',
        profileId: currentUserRef.current || '',
        micEnabled,
        camEnabled,
      });
    },
    [sendWsSignal]
  );

  // Notify server when profile identity changes
  useEffect(() => {
    sendWsSignal({
      type: 'presence:update',
      profileId: currentUserId || '',
      micEnabled: mediaPresenceRef.current.micEnabled,
      camEnabled: mediaPresenceRef.current.camEnabled,
    });
  }, [currentUserId, sendWsSignal]);

  // WebSocket room connection with auto-reconnect, heartbeat, and onDisconnect cleanup
  useEffect(() => {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;

    let disposed = false;
    let attempt = 0;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    const roomScope = cloudRoomId || 'dortlu-default';

    const clearTimers = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
    };

    const connect = () => {
      if (disposed) return;
      clearTimers();

      const wsUrl = buildRoomWsUrl(
        window.location.origin,
        roomScope,
        localClientIdRef.current,
        currentUserRef.current
      );
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        attempt = 0;
        setWsConnected(true);
        ws.send(
          JSON.stringify({
            type: 'presence:update',
            profileId: currentUserRef.current || '',
            micEnabled: mediaPresenceRef.current.micEnabled,
            camEnabled: mediaPresenceRef.current.camEnabled,
          })
        );
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        if (typeof event.data !== 'string') return;
        let msg: SignalingEnvelope & {
          payload?: AppState;
          state?: AppState | null;
          emoji?: string;
          targetId?: ProfileId;
          fromName?: string;
        };
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (
          msg.type === 'room:welcome' ||
          msg.type === 'peer:joined' ||
          msg.type === 'peer:left' ||
          msg.type === 'presence:sync'
        ) {
          if (Array.isArray(msg.peers)) {
            setOnlinePeers(msg.peers);
          }
          if (msg.type === 'room:welcome' && msg.state && !isCloudConnectedRef.current) {
            setAppState(msg.state);
            try {
              localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(msg.state));
            } catch {
              // Ignore storage quota errors
            }
          }
          if (msg.type === 'peer:left') {
            signalSubscribersRef.current.forEach((cb) => cb(msg));
          }
          return;
        }

        if (msg.type === 'state:update' && msg.payload && !isCloudConnectedRef.current) {
          setAppState(msg.payload);
          try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(msg.payload));
          } catch {
            // Ignore storage quota errors
          }
          return;
        }

        if (msg.type === 'nudge' && msg.targetId === currentUserRef.current && !isCloudConnectedRef.current) {
          triggerLocalNudge(msg.fromName || 'Biri');
          return;
        }

        if (msg.type === 'emoji' && msg.emoji && !isCloudConnectedRef.current) {
          spawnFloatingEmoji(msg.emoji);
          return;
        }

        if (msg.type === 'rtc:offer' || msg.type === 'rtc:answer' || msg.type === 'rtc:ice') {
          signalSubscribersRef.current.forEach((cb) => cb(msg));
        }
      };

      ws.onclose = () => {
        clearTimers();
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        setWsConnected(false);
        if (!disposed) {
          const delay = computeReconnectDelay(attempt++);
          reconnectTimer = window.setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        // Closed via onclose -> auto-reconnect handles backoff
      };
    };

    const handleReconnectSignal = () => {
      if (disposed) return;
      if (document.visibilityState === 'hidden') return;
      if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
        attempt = 0;
        connect();
      }
    };

    const handlePageHide = () => {
      disposed = true;
      clearTimers();
      wsRef.current?.close();
    };

    connect();
    window.addEventListener('online', handleReconnectSignal);
    document.addEventListener('visibilitychange', handleReconnectSignal);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      disposed = true;
      clearTimers();
      window.removeEventListener('online', handleReconnectSignal);
      document.removeEventListener('visibilitychange', handleReconnectSignal);
      window.removeEventListener('pagehide', handlePageHide);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [cloudRoomId, spawnFloatingEmoji, triggerLocalNudge]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // BroadcastChannel local cross-tab sync
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = ch;
    ch.onmessage = (e: MessageEvent<BroadcastPacket>) => {
      const msg = e.data;
      if (msg.type === 'STATE_UPDATE' && msg.payload && !cloudRoomId) {
        setAppState(msg.payload);
      } else if (msg.type === 'EMOJI_BLAST' && msg.emoji) {
        spawnFloatingEmoji(msg.emoji);
      } else if (msg.type === 'NUDGE_USER' && msg.targetId === currentUserRef.current) {
        triggerLocalNudge(msg.fromName || 'Biri');
      }
    };
    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, [cloudRoomId, spawnFloatingEmoji, triggerLocalNudge]);

  const commitLocalState = useCallback(
    (updater: (prev: AppState) => AppState) => {
      setAppState((prev) => {
        const next = updater(prev);
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        channelRef.current?.postMessage({ type: 'STATE_UPDATE', payload: next });
        sendWsSignal({ type: 'state:update', payload: next });
        return next;
      });
    },
    [sendWsSignal]
  );

  useEffect(() => {
    if (!authReady || !firebaseUser || !cloudRoomId) return;

    const roomPath = `rooms/${cloudRoomId}`;
    const roomUnsub = onSnapshot(
      doc(db, 'rooms', cloudRoomId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        setAppState((prev) => ({
          ...prev,
          roomPin: typeof data.roomPin === 'string' ? data.roomPin : prev.roomPin,
          scores: {
            couple1: typeof data.couple1Score === 'number' ? data.couple1Score : 0,
            couple2: typeof data.couple2Score === 'number' ? data.couple2Score : 0,
          },
          seatOrder: Array.isArray(data.seatOrder) ? (data.seatOrder as ProfileId[]) : prev.seatOrder,
          cinemaVideoUrl: typeof data.cinemaVideoUrl === 'string' ? data.cinemaVideoUrl : '',
          cinemaSync: {
            isPlaying: Boolean(data.cinemaPlaying),
            currentTime: typeof data.cinemaTime === 'number' ? data.cinemaTime : 0,
            updatedAt: typeof data.cinemaSyncAt === 'number' ? data.cinemaSyncAt : 0,
            updatedBy:
              typeof data.cinemaSyncBy === 'string' ? (data.cinemaSyncBy as ProfileId | '') : '',
            eventId: typeof data.cinemaSyncEventId === 'string' ? data.cinemaSyncEventId : '',
          },
          dj: {
            active: Boolean(data.djActive),
            title: typeof data.djTitle === 'string' ? data.djTitle : '',
            url: typeof data.djUrl === 'string' ? data.djUrl : '',
          },
          game: {
            ...prev.game,
            category: (data.gameCategory as GameCategory) || 'jealousy',
            question: typeof data.gameQuestion === 'string' ? data.gameQuestion : prev.game.question,
            revealed: Boolean(data.gameRevealed),
          },
        }));
      },
      (err) => {
        setCloudError('Oda senkronizasyon izni reddedildi. Lütfen oda PIN kodunu doğrulayın.');
        handleFirestoreError(err, OperationType.GET, roomPath);
      }
    );

    const profilesPath = `rooms/${cloudRoomId}/profiles`;
    const profilesUnsub = onSnapshot(
      query(collection(db, 'rooms', cloudRoomId, 'profiles'), limit(10)),
      (snap) => {
        if (snap.empty) return;
        const map = new Map<ProfileId, UserProfile>();
        snap.docs.forEach((d) => {
          const data = d.data();
          const id = data.id as ProfileId;
          map.set(id, {
            id,
            role: String(data.role || ''),
            name: String(data.name || ''),
            status: String(data.status || ''),
            avatar: String(data.avatar || ''),
            color: String(data.color || '#f43f5e'),
            couple: data.couple === 2 ? 2 : 1,
            partnerId: (data.partnerId as ProfileId) || 'u2',
          });
        });
        setAppState((prev) => ({
          ...prev,
          users: prev.users.map((u) => map.get(u.id) || u),
        }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, profilesPath)
    );

    const messagesPath = `rooms/${cloudRoomId}/messages`;
    const messagesUnsub = onSnapshot(
      query(collection(db, 'rooms', cloudRoomId, 'messages'), orderBy('createdAt', 'asc'), limit(60)),
      (snap) => {
        const msgs: GroupMessage[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            senderId: (data.senderId as ProfileId) || 'u1',
            text: String(data.text || ''),
            time: String(data.timeLabel || ''),
          };
        });
        setAppState((prev) => ({ ...prev, groupMessages: msgs }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, messagesPath)
    );

    const cinemaPath = `rooms/${cloudRoomId}/cinemaMessages`;
    const cinemaUnsub = onSnapshot(
      query(
        collection(db, 'rooms', cloudRoomId, 'cinemaMessages'),
        orderBy('createdAt', 'desc'),
        limit(35)
      ),
      (snap) => {
        const msgs: CinemaMessage[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              senderId: (data.senderId as ProfileId) || 'u1',
              whisperTo: data.whisperTo ? (data.whisperTo as ProfileId) : null,
              text: String(data.text || ''),
            };
          })
          .reverse();
        setAppState((prev) => ({ ...prev, cinemaMessages: msgs }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, cinemaPath)
    );

    const memoriesPath = `rooms/${cloudRoomId}/memories`;
    const memoriesUnsub = onSnapshot(
      query(collection(db, 'rooms', cloudRoomId, 'memories'), orderBy('createdAt', 'desc'), limit(40)),
      (snap) => {
        const items: MemoryItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            img: String(data.img || ''),
            caption: String(data.caption || ''),
          };
        });
        setAppState((prev) => ({ ...prev, memories: items }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, memoriesPath)
    );

    const answersPath = `rooms/${cloudRoomId}/gameAnswers`;
    const answersUnsub = onSnapshot(
      query(collection(db, 'rooms', cloudRoomId, 'gameAnswers'), limit(10)),
      (snap) => {
        const answers: AppState['game']['answers'] = {};
        const votes: AppState['game']['votes'] = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          const pid = data.profileId as ProfileId;
          if (data.ready) {
            answers[pid] = {
              text: String(data.text || ''),
              ready: true,
            };
          }
          if (data.votedFor) {
            votes[pid] = data.votedFor as ProfileId;
          }
        });
        setAppState((prev) => ({
          ...prev,
          game: {
            ...prev.game,
            answers,
            votes,
          },
        }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, answersPath)
    );

    const eventsPath = `rooms/${cloudRoomId}/events`;
    const eventsUnsub = onSnapshot(
      query(collection(db, 'rooms', cloudRoomId, 'events'), orderBy('createdAt', 'desc'), limit(10)),
      (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          if (seenEventIdsRef.current.has(change.doc.id)) return;
          seenEventIdsRef.current.add(change.doc.id);
          // Skip old events on initial hydration
          if (seenEventIdsRef.current.size <= 10 && snap.metadata.fromCache) return;
          const data = change.doc.data();
          const created = data.createdAt?.toMillis?.() ?? Date.now();
          if (Date.now() - created > 15000) return;

          if (data.type === 'emoji' && data.emoji) {
            spawnFloatingEmoji(String(data.emoji));
          } else if (data.type === 'nudge' && data.targetProfileId === currentUserRef.current) {
            const sender = DEFAULT_USERS.find((u) => u.id === data.fromProfileId);
            triggerLocalNudge(sender?.name || 'Biri');
          }
        });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, eventsPath)
    );

    return () => {
      roomUnsub();
      profilesUnsub();
      messagesUnsub();
      cinemaUnsub();
      memoriesUnsub();
      answersUnsub();
      eventsUnsub();
    };
  }, [authReady, cloudRoomId, firebaseUser, spawnFloatingEmoji, triggerLocalNudge]);

  // Auth & Cloud Room actions
  const signInWithGoogle = useCallback(async () => {
    setCloudError(null);
    setCloudBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Google ile giriş başarısız.');
    } finally {
      setCloudBusy(false);
    }
  }, []);

  const signOutGoogle = useCallback(async () => {
    await signOut(auth);
    localStorage.removeItem(CLOUD_ROOM_KEY);
    setCloudRoomId(null);
  }, []);

  const connectCloudRoom = useCallback(
    async (roomCodeInput: string, pinAttempt: string, profileId: ProfileId) => {
      if (!firebaseUser) {
        setCloudError('Önce Google ile giriş yapmalısın.');
        return false;
      }
      const normalizedRoom = roomCodeInput
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '-');
      if (!normalizedRoom || !isValidPin(pinAttempt)) {
        setCloudError('Geçerli bir oda kodu ve 4 haneli PIN girin.');
        return false;
      }

      setCloudBusy(true);
      setCloudError(null);
      const roomRef = doc(db, 'rooms', normalizedRoom);
      const memberRef = doc(db, 'rooms', normalizedRoom, 'members', firebaseUser.uid);

      try {
        const existingMember = await getDoc(memberRef).catch(() => null);
        if (existingMember?.exists()) {
          localStorage.setItem(CLOUD_ROOM_KEY, normalizedRoom);
          setCloudRoomId(normalizedRoom);
          setCurrentUserId(profileId);
          sessionStorage.setItem(SESSION_USER_KEY, profileId);
          setPinVerified(true);
          sessionStorage.setItem(SESSION_PIN_KEY, 'true');
          showToast('Bulut odasına bağlandın!');
          return true;
        }

        const roomSnap = await getDoc(roomRef).catch(() => null);
        if (!roomSnap || !roomSnap.exists()) {
          // Try creating new room atomically with member + 4 profiles
          const batch = writeBatch(db);
          batch.set(roomRef, {
            ownerId: firebaseUser.uid,
            roomPin: pinAttempt,
            couple1Score: appState.scores.couple1,
            couple2Score: appState.scores.couple2,
            seatOrder: appState.seatOrder,
            cinemaVideoUrl: appState.cinemaVideoUrl.slice(0, 500),
            cinemaPlaying: appState.cinemaSync.isPlaying,
            cinemaTime: Math.max(0, appState.cinemaSync.currentTime),
            cinemaSyncAt: Math.max(0, Math.round(appState.cinemaSync.updatedAt)),
            cinemaSyncBy: appState.cinemaSync.updatedBy,
            cinemaSyncEventId: appState.cinemaSync.eventId.slice(0, 64),
            djActive: appState.dj.active,
            djTitle: appState.dj.title.slice(0, 120),
            djUrl: appState.dj.url.slice(0, 500),
            gameCategory: appState.game.category,
            gameQuestion: appState.game.question.slice(0, 500),
            gameRevealed: appState.game.revealed,
            updatedAt: serverTimestamp(),
          });
          batch.set(memberRef, {
            uid: firebaseUser.uid,
            pinAttempt,
            profileId,
            joinedAt: serverTimestamp(),
          });
          appState.users.forEach((u) => {
            batch.set(doc(db, 'rooms', normalizedRoom, 'profiles', u.id), {
              ...u,
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
        } else {
          await setDoc(memberRef, {
            uid: firebaseUser.uid,
            pinAttempt,
            profileId,
            joinedAt: serverTimestamp(),
          });
        }

        localStorage.setItem(CLOUD_ROOM_KEY, normalizedRoom);
        setCloudRoomId(normalizedRoom);
        setCurrentUserId(profileId);
        sessionStorage.setItem(SESSION_USER_KEY, profileId);
        setPinVerified(true);
        sessionStorage.setItem(SESSION_PIN_KEY, 'true');
        showToast('Bulut odası aktif!');
        return true;
      } catch (err) {
        setCloudError('Odaya katılınamadı. PIN yanlış olabilir veya oda zaten mevcut.');
        console.error(err);
        return false;
      } finally {
        setCloudBusy(false);
      }
    },
    [appState, firebaseUser, showToast]
  );

  const disconnectCloudRoom = useCallback(() => {
    localStorage.removeItem(CLOUD_ROOM_KEY);
    setCloudRoomId(null);
    showToast('Yerel oda moduna geçildi.');
  }, [showToast]);

  // App Actions
  const verifyPin = useCallback(
    (attempt: string): boolean => {
      if (attempt.trim() === appState.roomPin) {
        setPinVerified(true);
        sessionStorage.setItem(SESSION_PIN_KEY, 'true');
        return true;
      }
      return false;
    },
    [appState.roomPin]
  );

  const selectUser = useCallback((id: ProfileId) => {
    setCurrentUserId(id);
    sessionStorage.setItem(SESSION_USER_KEY, id);
  }, []);

  const updatePin = useCallback(
    async (newPin: string): Promise<boolean> => {
      if (!isValidPin(newPin)) return false;
      const clean = newPin.trim();
      if (isCloudConnected && cloudRoomId) {
        try {
          await updateDoc(doc(db, 'rooms', cloudRoomId), {
            roomPin: clean,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `rooms/${cloudRoomId}`);
        }
      } else {
        commitLocalState((prev) => ({ ...prev, roomPin: clean }));
      }
      showToast(`Oda PIN güncellendi: ${clean}`);
      return true;
    },
    [cloudRoomId, commitLocalState, isCloudConnected, showToast]
  );

  const nudgeUser = useCallback(
    async (targetId: ProfileId) => {
      if (!currentUserId || targetId === currentUserId) return;
      const me = appState.users.find((u) => u.id === currentUserId);
      const target = appState.users.find((u) => u.id === targetId);
      if (isCloudConnected && cloudRoomId && firebaseUser) {
        try {
          await addDoc(collection(db, 'rooms', cloudRoomId, 'events'), {
            type: 'nudge',
            fromProfileId: currentUserId,
            targetProfileId: targetId,
            emoji: '',
            authorUid: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `rooms/${cloudRoomId}/events`);
        }
      } else {
        channelRef.current?.postMessage({
          type: 'NUDGE_USER',
          targetId,
          fromName: me?.name || 'Biri',
        });
        sendWsSignal({
          type: 'nudge',
          targetId,
          fromName: me?.name || 'Biri',
        });
      }
      showToast(`${target?.name || 'Kullanıcı'} dürtüldü!`);
    },
    [appState.users, cloudRoomId, currentUserId, firebaseUser, isCloudConnected, sendWsSignal, showToast]
  );

  const generateNextQuestion = useCallback(
    async (category: GameCategory, useAi: boolean) => {
      setAiQuestionNotice(null);
      let nextQuestion = '';

      if (useAi) {
        setAiQuestionLoading(true);
        try {
          const res = await fetch('/api/game/question', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              category,
              previousQuestion: appState.game.question,
            }),
          });
          const data = (await res.json()) as { question?: string; error?: string };
          if (!res.ok || !data.question) {
            throw new Error(data.error || 'Soru oluşturulamadı');
          }
          nextQuestion = data.question;
        } catch (err) {
          setAiQuestionNotice(
            err instanceof Error
              ? err.message
              : 'Yapay zeka servisine ulaşılamadı. Hazır soru havuzundan seçebilirsin.'
          );
          setAiQuestionLoading(false);
          return;
        } finally {
          setAiQuestionLoading(false);
        }
      } else {
        nextQuestion = pickNextCuratedQuestion(category, appState.game.question);
      }

      if (isCloudConnected && cloudRoomId) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'rooms', cloudRoomId), {
            gameCategory: category,
            gameQuestion: nextQuestion.slice(0, 500),
            gameRevealed: false,
            updatedAt: serverTimestamp(),
          });
          (['u1', 'u2', 'u3', 'u4'] as ProfileId[]).forEach((pid) => {
            batch.delete(doc(db, 'rooms', cloudRoomId, 'gameAnswers', pid));
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `rooms/${cloudRoomId}`);
        }
      } else {
        commitLocalState((prev) => ({
          ...prev,
          game: {
            category,
            question: nextQuestion,
            answers: {},
            revealed: false,
            votes: {},
          },
        }));
      }
    },
    [appState.game.question, cloudRoomId, commitLocalState, isCloudConnected]
  );

  const submitGameAnswer = useCallback(
    async (text: string) => {
      if (!currentUserId) return;
      const clean = text.trim().slice(0, 500);
      if (!clean) return;

      if (isCloudConnected && cloudRoomId && firebaseUser) {
        try {
          await setDoc(doc(db, 'rooms', cloudRoomId, 'gameAnswers', currentUserId), {
            profileId: currentUserId,
            text: clean,
            ready: true,
            votedFor: appState.game.votes[currentUserId] || '',
            authorUid: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
          const readyCount =
            Object.keys(appState.game.answers).filter((k) => k !== currentUserId && appState.game.answers[k as ProfileId]?.ready)
              .length + 1;
          if (readyCount >= 4) {
            await updateDoc(doc(db, 'rooms', cloudRoomId), {
              gameRevealed: true,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `rooms/${cloudRoomId}/gameAnswers`);
        }
      } else {
        commitLocalState((prev) => {
          const nextAnswers = {
            ...prev.game.answers,
            [currentUserId]: { text: clean, ready: true },
          };
          const readyCount = Object.values(nextAnswers).filter((a) => a?.ready).length;
          return {
            ...prev,
            game: {
              ...prev.game,
              answers: nextAnswers,
              revealed: prev.game.revealed || readyCount >= 4,
            },
          };
        });
      }
    },
    [appState.game.answers, appState.game.votes, cloudRoomId, commitLocalState, currentUserId, firebaseUser, isCloudConnected]
  );

  const revealAnswers = useCallback(async () => {
    if (isCloudConnected && cloudRoomId) {
      try {
        await updateDoc(doc(db, 'rooms', cloudRoomId), {
          gameRevealed: true,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rooms/${cloudRoomId}`);
      }
    } else {
      commitLocalState((prev) => ({
        ...prev,
        game: { ...prev.game, revealed: true },
      }));
    }
  }, [cloudRoomId, commitLocalState, isCloudConnected]);

  const voteAnswer = useCallback(
    async (targetId: ProfileId) => {
      if (!currentUserId || appState.game.votes[currentUserId]) return;
      const nextScores = applyVoteToScores(appState.scores, appState.users, targetId);

      if (isCloudConnected && cloudRoomId && firebaseUser) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'rooms', cloudRoomId), {
            couple1Score: nextScores.couple1,
            couple2Score: nextScores.couple2,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'rooms', cloudRoomId, 'gameAnswers', currentUserId), {
            profileId: currentUserId,
            text: appState.game.answers[currentUserId]?.text || '',
            ready: Boolean(appState.game.answers[currentUserId]?.ready),
            votedFor: targetId,
            authorUid: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `rooms/${cloudRoomId}`);
        }
      } else {
        commitLocalState((prev) => ({
          ...prev,
          scores: applyVoteToScores(prev.scores, prev.users, targetId),
          game: {
            ...prev.game,
            votes: { ...prev.game.votes, [currentUserId]: targetId },
          },
        }));
      }
    },
    [appState.game.answers, appState.game.votes, appState.scores, appState.users, cloudRoomId, commitLocalState, currentUserId, firebaseUser, isCloudConnected]
  );

  const sendGroupMessage = useCallback(
    async (text: string) => {
      if (!currentUserId) return;
      const clean = text.trim().slice(0, 1000);
      if (!clean) return;
      const timeLabel = new Date().toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
      });

      if (isCloudConnected && cloudRoomId && firebaseUser) {
        try {
          await addDoc(collection(db, 'rooms', cloudRoomId, 'messages'), {
            senderId: currentUserId,
            senderUid: firebaseUser.uid,
            text: clean,
            timeLabel,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `rooms/${cloudRoomId}/messages`);
        }
      } else {
        commitLocalState((prev) => ({
          ...prev,
          groupMessages: [
            ...prev.groupMessages,
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              senderId: currentUserId,
              text: clean,
              time: timeLabel,
            },
          ],
        }));
      }
    },
    [cloudRoomId, commitLocalState, currentUserId, firebaseUser, isCloudConnected]
  );

  const setCinemaVideoUrl = useCallback(
    async (url: string) => {
      const clean = url.trim().slice(0, 500);
      const nextSync: CinemaSyncState = {
        isPlaying: Boolean(clean),
        currentTime: 0,
        updatedAt: Date.now(),
        updatedBy: currentUserId || 'u1',
        eventId: `load-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      if (isCloudConnected && cloudRoomId) {
        try {
          await updateDoc(doc(db, 'rooms', cloudRoomId), {
            cinemaVideoUrl: clean,
            cinemaPlaying: nextSync.isPlaying,
            cinemaTime: nextSync.currentTime,
            cinemaSyncAt: nextSync.updatedAt,
            cinemaSyncBy: nextSync.updatedBy,
            cinemaSyncEventId: nextSync.eventId,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `rooms/${cloudRoomId}`);
        }
      } else {
        commitLocalState((prev) => ({
          ...prev,
          cinemaVideoUrl: clean,
          cinemaSync: nextSync,
        }));
      }
    },
    [cloudRoomId, commitLocalState, currentUserId, isCloudConnected]
  );

  const syncCinemaPlayback = useCallback(
    async (isPlaying: boolean, currentTime: number) => {
      const safeTime = Number.isFinite(currentTime) ? Math.max(0, Math.min(86400, Number(currentTime.toFixed(2)))) : 0;
      const now = Date.now();
      const eventId = `sync-${now}-${Math.random().toString(36).slice(2, 6)}`;
      const updatedBy: ProfileId | '' = currentUserId || 'u1';

      if (isCloudConnected && cloudRoomId) {
        try {
          await updateDoc(doc(db, 'rooms', cloudRoomId), {
            cinemaPlaying: Boolean(isPlaying),
            cinemaTime: safeTime,
            cinemaSyncAt: now,
            cinemaSyncBy: updatedBy,
            cinemaSyncEventId: eventId,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `rooms/${cloudRoomId}`);
        }
      } else {
        commitLocalState((prev) => ({
          ...prev,
          cinemaSync: {
            isPlaying: Boolean(isPlaying),
            currentTime: safeTime,
            updatedAt: now,
            updatedBy,
            eventId,
          },
        }));
      }
    },
    [cloudRoomId, commitLocalState, currentUserId, isCloudConnected]
  );

  const swapCinemaSeats = useCallback(
    async (idxA: number, idxB: number) => {
      const nextOrder = swapSeats(appState.seatOrder, idxA, idxB);
      if (isCloudConnected && cloudRoomId) {
        try {
          await updateDoc(doc(db, 'rooms', cloudRoomId), {
            seatOrder: nextOrder,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `rooms/${cloudRoomId}`);
        }
      } else {
        commitLocalState((prev) => ({ ...prev, seatOrder: swapSeats(prev.seatOrder, idxA, idxB) }));
      }
    },
    [appState.seatOrder, cloudRoomId, commitLocalState, isCloudConnected]
  );

  const sendCinemaMessage = useCallback(
    async (text: string, whisperTo: ProfileId | null) => {
      if (!currentUserId) return;
      const clean = text.trim().slice(0, 500);
      if (!clean) return;

      if (isCloudConnected && cloudRoomId && firebaseUser) {
        try {
          await addDoc(collection(db, 'rooms', cloudRoomId, 'cinemaMessages'), {
            senderId: currentUserId,
            senderUid: firebaseUser.uid,
            whisperTo: whisperTo || '',
            text: clean,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `rooms/${cloudRoomId}/cinemaMessages`);
        }
      } else {
        commitLocalState((prev) => {
          const next = [
            ...prev.cinemaMessages,
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              senderId: currentUserId,
              whisperTo,
              text: clean,
            },
          ];
          return {
            ...prev,
            cinemaMessages: next.slice(-35),
          };
        });
      }
    },
    [cloudRoomId, commitLocalState, currentUserId, firebaseUser, isCloudConnected]
  );

  const sendCinemaEmoji = useCallback(
    async (emoji: string) => {
      spawnFloatingEmoji(emoji);
      if (isCloudConnected && cloudRoomId && firebaseUser && currentUserId) {
        try {
          await addDoc(collection(db, 'rooms', cloudRoomId, 'events'), {
            type: 'emoji',
            fromProfileId: currentUserId,
            targetProfileId: '',
            emoji: emoji.slice(0, 8),
            authorUid: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `rooms/${cloudRoomId}/events`);
        }
      } else {
        channelRef.current?.postMessage({ type: 'EMOJI_BLAST', emoji });
        sendWsSignal({ type: 'emoji', emoji: emoji.slice(0, 8) });
      }
    },
    [cloudRoomId, currentUserId, firebaseUser, isCloudConnected, sendWsSignal, spawnFloatingEmoji]
  );

  const saveProfiles = useCallback(
    async (updatedUsers: UserProfile[]) => {
      const sanitizedUsers = updatedUsers.map((u) => {
        const safeAvatar = isSafeImageSource(u.avatar) ? u.avatar.trim().slice(0, 380000) : '';
        return {
          ...u,
          name: u.name.trim().slice(0, 32) || u.id,
          status: u.status.trim().slice(0, 80),
          avatar: safeAvatar,
          role: u.role.trim().slice(0, 40),
        };
      });

      if (isCloudConnected && cloudRoomId) {
        try {
          const batch = writeBatch(db);
          sanitizedUsers.forEach((u) => {
            batch.update(doc(db, 'rooms', cloudRoomId, 'profiles', u.id), {
              name: u.name,
              status: u.status,
              avatar: u.avatar,
              role: u.role,
              color: u.color,
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `rooms/${cloudRoomId}/profiles`);
        }
      } else {
        commitLocalState((prev) => ({ ...prev, users: sanitizedUsers }));
      }
      showToast('Profiller kaydedildi!');
    },
    [cloudRoomId, commitLocalState, isCloudConnected, showToast]
  );

  const addMemory = useCallback(
    async (imgUrl: string, caption: string) => {
      const trimmed = imgUrl.trim();
      if (!isSafeImageSource(trimmed) || trimmed.length > 720000) {
        showToast('Fotoğraf boyutu çok büyük veya geçersiz.');
        return;
      }
      const cleanCaption = (caption.trim() || 'Güzel bir gün ❤️').slice(0, 200);

      if (isCloudConnected && cloudRoomId && firebaseUser) {
        try {
          await addDoc(collection(db, 'rooms', cloudRoomId, 'memories'), {
            img: trimmed,
            caption: cleanCaption,
            authorUid: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `rooms/${cloudRoomId}/memories`);
        }
      } else {
        commitLocalState((prev) => ({
          ...prev,
          memories: [
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              img: trimmed,
              caption: cleanCaption,
            },
            ...prev.memories,
          ],
        }));
      }
      showToast('Anı duvarına eklendi!');
    },
    [cloudRoomId, commitLocalState, firebaseUser, isCloudConnected, showToast]
  );

  const removeMemory = useCallback(
    async (id: string) => {
      if (isCloudConnected && cloudRoomId) {
        try {
          await deleteDoc(doc(db, 'rooms', cloudRoomId, 'memories', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `rooms/${cloudRoomId}/memories/${id}`);
        }
      } else {
        commitLocalState((prev) => ({
          ...prev,
          memories: prev.memories.filter((m) => m.id !== id),
        }));
      }
    },
    [cloudRoomId, commitLocalState, isCloudConnected]
  );

  const updateDj = useCallback(
    async (active: boolean, title: string, url: string) => {
      const cleanTitle = (title.trim() || 'Ortak Şarkı').slice(0, 120);
      const cleanUrl = url.trim().slice(0, 500);
      if (isCloudConnected && cloudRoomId) {
        try {
          await updateDoc(doc(db, 'rooms', cloudRoomId), {
            djActive: active,
            djTitle: active ? cleanTitle : '',
            djUrl: active ? cleanUrl : '',
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `rooms/${cloudRoomId}`);
        }
      } else {
        commitLocalState((prev) => ({
          ...prev,
          dj: active ? { active: true, title: cleanTitle, url: cleanUrl } : { active: false, title: '', url: '' },
        }));
      }
    },
    [cloudRoomId, commitLocalState, isCloudConnected]
  );

  const activeUser = appState.users.find((u) => u.id === currentUserId) || null;

  return {
    appState,
    pinVerified,
    currentUserId,
    activeUser,
    toastMsg,
    isShaking,
    floatingEmojis,
    aiQuestionLoading,
    aiQuestionNotice,
    // Realtime WS & WebRTC presence
    localClientId: localClientIdRef.current,
    wsConnected,
    onlinePeers,
    sendWsSignal,
    subscribeWsSignal,
    updatePresenceMedia,
    // Cloud
    firebaseUser,
    cloudRoomId,
    isCloudConnected,
    cloudError,
    cloudBusy,
    signInWithGoogle,
    signOutGoogle,
    connectCloudRoom,
    disconnectCloudRoom,
    // Actions
    verifyPin,
    selectUser,
    updatePin,
    nudgeUser,
    generateNextQuestion,
    submitGameAnswer,
    revealAnswers,
    voteAnswer,
    sendGroupMessage,
    setCinemaVideoUrl,
    syncCinemaPlayback,
    swapCinemaSeats,
    sendCinemaMessage,
    sendCinemaEmoji,
    saveProfiles,
    addMemory,
    removeMemory,
    updateDj,
    showToast,
  };
}
