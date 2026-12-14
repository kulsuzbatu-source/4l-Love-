import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProfileId } from '../types/app';
import { shouldInitiateRtcOffer } from '../utils/realtimeLogic';

export interface OnlinePeer {
  clientId: string;
  profileId: string;
  micEnabled: boolean;
  camEnabled: boolean;
}

export interface SignalingEnvelope {
  type: string;
  fromClientId?: string;
  fromProfileId?: string;
  toClientId?: string;
  clientId?: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  peers?: OnlinePeer[];
}

interface UseWebRTCMeshOptions {
  enabled: boolean;
  localClientId: string;
  currentUserId: ProfileId | null;
  onlinePeers: OnlinePeer[];
  sendSignal: (payload: Record<string, unknown>) => void;
  subscribeSignal: (handler: (msg: SignalingEnvelope) => void) => () => void;
  updatePresenceMedia: (micEnabled: boolean, camEnabled: boolean) => void;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
      'stun:stun2.l.google.com:19302',
    ],
  },
];

export function useWebRTCMesh({
  enabled,
  localClientId,
  currentUserId,
  onlinePeers,
  sendSignal,
  subscribeSignal,
  updatePresenceMedia,
}: UseWebRTCMeshOptions) {
  const [micEnabled, setMicEnabled] = useState(false);
  const [speakerEnabled, setSpeakerEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});

  const iceServersRef = useRef<RTCIceServer[]>(DEFAULT_ICE_SERVERS);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const localAudioStreamRef = useRef<MediaStream | null>(null);
  const localVideoStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const updatePresenceMediaRef = useRef(updatePresenceMedia);
  updatePresenceMediaRef.current = updatePresenceMedia;

  // Fetch STUN/TURN config once from server
  useEffect(() => {
    let active = true;
    fetch('/api/rtc-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { iceServers?: RTCIceServer[] } | null) => {
        if (active && Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
          iceServersRef.current = data.iceServers;
        }
      })
      .catch(() => {
        // Fallback cleanly to default STUN list
      });
    return () => {
      active = false;
    };
  }, []);

  const closePeer = useCallback((remoteClientId: string) => {
    const pc = peersRef.current.get(remoteClientId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.oniceconnectionstatechange = null;
      pc.close();
      peersRef.current.delete(remoteClientId);
    }
    pendingIceRef.current.delete(remoteClientId);
    setRemoteStreams((prev) => {
      if (!(remoteClientId in prev)) return prev;
      const next = { ...prev };
      delete next[remoteClientId];
      return next;
    });
  }, []);

  const attachLocalTracksToPeer = useCallback((pc: RTCPeerConnection) => {
    const existingSenders = pc.getSenders();
    const audioTrack = localAudioStreamRef.current?.getAudioTracks()[0] || null;
    const videoTrack = localVideoStreamRef.current?.getVideoTracks()[0] || null;

    if (audioTrack) {
      const audioSender = existingSenders.find((s) => s.track?.kind === 'audio');
      if (audioSender) {
        void audioSender.replaceTrack(audioTrack);
      } else {
        pc.addTrack(audioTrack, localAudioStreamRef.current!);
      }
    }

    if (videoTrack) {
      const videoSender = existingSenders.find((s) => s.track?.kind === 'video');
      if (videoSender) {
        void videoSender.replaceTrack(videoTrack);
      } else {
        pc.addTrack(videoTrack, localVideoStreamRef.current!);
      }
    }
  }, []);

  const createOfferToPeer = useCallback(
    async (remoteClientId: string, pc: RTCPeerConnection) => {
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendSignal({
          type: 'rtc:offer',
          toClientId: remoteClientId,
          sdp: pc.localDescription,
        });
      } catch {
        // Ignore transient negotiation race
      }
    },
    [sendSignal]
  );

  const ensurePeerConnection = useCallback(
    (remoteClientId: string): RTCPeerConnection => {
      const existing = peersRef.current.get(remoteClientId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      peersRef.current.set(remoteClientId, pc);

      attachLocalTracksToPeer(pc);

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSignal({
            type: 'rtc:ice',
            toClientId: remoteClientId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const stream = event.streams[0] || new MediaStream([event.track]);
        setRemoteStreams((prev) => ({
          ...prev,
          [remoteClientId]: stream,
        }));
      };

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed') {
          try {
            pc.restartIce();
          } catch {
            // Ignore
          }
        } else if (pc.iceConnectionState === 'closed') {
          closePeer(remoteClientId);
        }
      };

      return pc;
    },
    [attachLocalTracksToPeer, closePeer, sendSignal]
  );

  // Sync peer connections whenever onlinePeers change
  useEffect(() => {
    if (!enabled) return;
    const remotePeerIds = new Set(
      onlinePeers
        .filter((p) => p.clientId !== localClientId)
        .map((p) => p.clientId)
    );

    // Clean up departed peers immediately (onDisconnect)
    for (const existingId of peersRef.current.keys()) {
      if (!remotePeerIds.has(existingId)) {
        closePeer(existingId);
      }
    }

    // Establish connections with active peers (deterministic polite initiator)
    for (const peerId of remotePeerIds) {
      if (!peersRef.current.has(peerId)) {
        const pc = ensurePeerConnection(peerId);
        if (shouldInitiateRtcOffer(localClientId, peerId)) {
          void createOfferToPeer(peerId, pc);
        }
      }
    }
  }, [closePeer, createOfferToPeer, enabled, ensurePeerConnection, localClientId, onlinePeers]);

  // Listen to WebRTC signaling envelopes
  useEffect(() => {
    if (!enabled) return;
    return subscribeSignal(async (msg) => {
      const fromId = msg.fromClientId;
      if (msg.type === 'peer:left' && msg.clientId) {
        closePeer(msg.clientId);
        return;
      }
      if (!fromId || fromId === localClientId) return;

      if (msg.type === 'rtc:offer' && msg.sdp) {
        const pc = ensurePeerConnection(fromId);
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          const queued = pendingIceRef.current.get(fromId) || [];
          pendingIceRef.current.delete(fromId);
          for (const candidate of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
          }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendSignal({
            type: 'rtc:answer',
            toClientId: fromId,
            sdp: pc.localDescription,
          });
        } catch {
          // Ignore stale SDP collision
        }
      } else if (msg.type === 'rtc:answer' && msg.sdp) {
        const pc = peersRef.current.get(fromId);
        if (!pc) return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          const queued = pendingIceRef.current.get(fromId) || [];
          pendingIceRef.current.delete(fromId);
          for (const candidate of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
          }
        } catch {
          // Ignore duplicate answer
        }
      } else if (msg.type === 'rtc:ice' && msg.candidate) {
        const pc = peersRef.current.get(fromId);
        if (!pc || !pc.remoteDescription) {
          const list = pendingIceRef.current.get(fromId) || [];
          list.push(msg.candidate);
          pendingIceRef.current.set(fromId, list);
        } else {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
        }
      }
    });
  }, [closePeer, enabled, ensurePeerConnection, localClientId, sendSignal, subscribeSignal]);

  // Full cleanup when leaving Cinema tab
  useEffect(() => {
    return () => {
      localAudioStreamRef.current?.getTracks().forEach((t) => t.stop());
      localAudioStreamRef.current = null;
      localVideoStreamRef.current?.getTracks().forEach((t) => t.stop());
      localVideoStreamRef.current = null;
      for (const peerId of Array.from(peersRef.current.keys())) {
        closePeer(peerId);
      }
      updatePresenceMediaRef.current(false, false);
    };
  }, [closePeer]);

  const renegotiateAll = useCallback(() => {
    for (const [peerId, pc] of peersRef.current.entries()) {
      attachLocalTracksToPeer(pc);
      void createOfferToPeer(peerId, pc);
    }
  }, [attachLocalTracksToPeer, createOfferToPeer]);

  const toggleMic = useCallback(async () => {
    setMediaNotice(null);
    const existingTrack = localAudioStreamRef.current?.getAudioTracks()[0] || null;
    if (existingTrack) {
      const next = !micEnabled;
      existingTrack.enabled = next;
      setMicEnabled(next);
      updatePresenceMedia(next, camEnabled);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaNotice('Bu cihazda mikrofon desteği bulunmuyor.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localAudioStreamRef.current = stream;
      setMicEnabled(true);
      updatePresenceMedia(true, camEnabled);
      renegotiateAll();
    } catch {
      setMediaNotice('Mikrofon izni alınamadı.');
    }
  }, [camEnabled, micEnabled, renegotiateAll, updatePresenceMedia]);

  const toggleCamera = useCallback(async () => {
    setMediaNotice(null);
    if (!camEnabled) {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaNotice('Bu cihazda kamera desteği bulunmuyor.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
        });
        localVideoStreamRef.current = stream;
        setCamEnabled(true);
        updatePresenceMedia(micEnabled, true);
        renegotiateAll();
      } catch {
        setMediaNotice('Kamera izni alınamadı.');
      }
    } else {
      localVideoStreamRef.current?.getTracks().forEach((t) => t.stop());
      localVideoStreamRef.current = null;
      for (const pc of peersRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          void sender.replaceTrack(null);
        }
      }
      setCamEnabled(false);
      updatePresenceMedia(micEnabled, false);
    }
  }, [camEnabled, micEnabled, renegotiateAll, updatePresenceMedia]);

  const toggleSpeaker = useCallback(() => {
    setSpeakerEnabled((prev) => !prev);
  }, []);

  const getStreamForProfile = useCallback(
    (profileId: ProfileId): { stream: MediaStream | null; isLocal: boolean } => {
      if (profileId === currentUserId && camEnabled && localVideoStreamRef.current) {
        return { stream: localVideoStreamRef.current, isLocal: true };
      }
      const remotePeer = onlinePeers.find(
        (p) => p.clientId !== localClientId && p.profileId === profileId
      );
      if (remotePeer && remoteStreams[remotePeer.clientId]) {
        return { stream: remoteStreams[remotePeer.clientId], isLocal: false };
      }
      return { stream: null, isLocal: false };
    },
    [camEnabled, currentUserId, localClientId, onlinePeers, remoteStreams]
  );

  return {
    micEnabled,
    speakerEnabled,
    camEnabled,
    mediaNotice,
    remoteStreams,
    localVideoStream: localVideoStreamRef.current,
    toggleMic,
    toggleSpeaker,
    toggleCamera,
    getStreamForProfile,
  };
}
