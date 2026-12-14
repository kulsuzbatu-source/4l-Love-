import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Clapperboard,
  Mic,
  MicOff,
  Moon,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SmilePlus,
  Sun,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CinemaMessage, CinemaSyncState, ProfileId, UserProfile } from '../types/app';
import {
  useWebRTCMesh,
  type OnlinePeer,
  type SignalingEnvelope,
} from '../hooks/useWebRTCMesh';
import {
  computeSyncedVideoTime,
  filterVisibleCinemaMessages,
  formatDuration,
} from '../utils/roomLogic';
import { parseVideoUrl } from '../utils/videoParser';
import { AvatarImage } from './AvatarImage';

interface CinemaTabProps {
  users: UserProfile[];
  currentUserId: ProfileId | null;
  seatOrder: ProfileId[];
  cinemaVideoUrl: string;
  cinemaSync: CinemaSyncState;
  cinemaMessages: CinemaMessage[];
  floatingEmojis: { id: string; emoji: string; rightPx: number }[];
  lightsOff: boolean;
  localClientId: string;
  onlinePeers: OnlinePeer[];
  sendWsSignal: (payload: Record<string, unknown>) => void;
  subscribeWsSignal: (handler: (msg: SignalingEnvelope) => void) => () => void;
  updatePresenceMedia: (micEnabled: boolean, camEnabled: boolean) => void;
  onToggleLightsOff: () => void;
  onExitRoom: () => void;
  onSetVideoUrl: (url: string) => void;
  onSyncPlayback: (isPlaying: boolean, currentTime: number) => void;
  onSwapSeats: (idxA: number, idxB: number) => void;
  onSendCinemaMessage: (text: string, whisperTo: ProfileId | null) => void;
  onSendEmoji: (emoji: string) => void;
  onRequireIdentity: () => void;
}

const EMOJI_OPTIONS = ['❤️', '😂', '😱', '🔥', '🍿', '💋'];

function PeerAudioPlayer({ stream, muted }: { stream: MediaStream; muted: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.srcObject = stream;
  }, [stream]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.muted = muted;
  }, [muted]);

  return <audio ref={audioRef} autoPlay playsInline muted={muted} className="hidden" />;
}

function PeerVideoAvatar({
  stream,
  isLocal,
  borderColor,
}: {
  stream: MediaStream;
  isLocal: boolean;
  borderColor: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.srcObject = stream;
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted
      style={{ borderColor }}
      className={`w-7 h-7 rounded-full object-cover border-2 shrink-0 bg-black ${
        isLocal ? 'scale-x-[-1]' : ''
      }`}
    />
  );
}

function postYouTubeCommand(iframe: HTMLIFrameElement | null, func: string, args: unknown[] = []) {
  if (!iframe?.contentWindow) return;
  iframe.contentWindow.postMessage(
    JSON.stringify({
      event: 'command',
      func,
      args,
    }),
    '*'
  );
}

export function CinemaTab({
  users,
  currentUserId,
  seatOrder,
  cinemaVideoUrl,
  cinemaSync,
  cinemaMessages,
  floatingEmojis,
  lightsOff,
  localClientId,
  onlinePeers,
  sendWsSignal,
  subscribeWsSignal,
  updatePresenceMedia,
  onToggleLightsOff,
  onExitRoom,
  onSetVideoUrl,
  onSyncPlayback,
  onSwapSeats,
  onSendCinemaMessage,
  onSendEmoji,
  onRequireIdentity,
}: CinemaTabProps) {
  const [urlInput, setUrlInput] = useState(cinemaVideoUrl);
  const [seatSwapActive, setSeatSwapActive] = useState(false);
  const [selectedSeatIdx, setSelectedSeatIdx] = useState<number | null>(null);
  const [whisperTargetId, setWhisperTargetId] = useState<ProfileId | null>(null);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [chatText, setChatText] = useState('');

  const {
    micEnabled,
    speakerEnabled,
    camEnabled,
    mediaNotice,
    remoteStreams,
    toggleMic,
    toggleSpeaker,
    toggleCamera,
    getStreamForProfile,
  } = useWebRTCMesh({
    enabled: true,
    localClientId,
    currentUserId,
    onlinePeers,
    sendSignal: sendWsSignal,
    subscribeSignal: subscribeWsSignal,
    updatePresenceMedia,
  });

  const [displaySeconds, setDisplaySeconds] = useState<number>(() =>
    computeSyncedVideoTime(cinemaSync)
  );

  const movieVideoRef = useRef<HTMLVideoElement | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatListRef = useRef<HTMLDivElement | null>(null);
  const lastTapRef = useRef<number>(0);

  const lastHandledEventIdRef = useRef<string>('');
  const suppressLocalSyncUntilRef = useRef<number>(0);
  const latestYtTimeRef = useRef<number>(0);
  const ytReadyRef = useRef<boolean>(false);
  const ytListenTimerRef = useRef<number | null>(null);

  const parsedMedia = parseVideoUrl(cinemaVideoUrl);
  const visibleMessages = filterVisibleCinemaMessages(cinemaMessages, currentUserId);
  const whisperTargetUser = users.find((u) => u.id === whisperTargetId) || null;
  const syncActor = users.find((u) => u.id === cinemaSync.updatedBy) || null;

  useEffect(() => {
    setUrlInput(cinemaVideoUrl);
    ytReadyRef.current = false;
  }, [cinemaVideoUrl]);

  useEffect(() => {
    if (chatListRef.current) {
      chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
    }
  }, [visibleMessages.length]);

  useEffect(() => {
    return () => {
      if (ytListenTimerRef.current) window.clearTimeout(ytListenTimerRef.current);
    };
  }, []);

  // Keep live sync clock ticking when video is playing
  useEffect(() => {
    setDisplaySeconds(computeSyncedVideoTime(cinemaSync));
    if (!cinemaSync.isPlaying) return;
    const timer = window.setInterval(() => {
      setDisplaySeconds(computeSyncedVideoTime(cinemaSync));
    }, 500);
    return () => window.clearInterval(timer);
  }, [cinemaSync]);

  // Apply remote playback sync to <video> or YouTube <iframe>
  useEffect(() => {
    if (!parsedMedia) return;
    if (!cinemaSync.eventId || cinemaSync.eventId === lastHandledEventIdRef.current) {
      return;
    }
    lastHandledEventIdRef.current = cinemaSync.eventId;

    const targetTime = computeSyncedVideoTime(cinemaSync);
    setDisplaySeconds(targetTime);
    latestYtTimeRef.current = targetTime;
    suppressLocalSyncUntilRef.current = Date.now() + 900;

    if (parsedMedia.type === 'video' && movieVideoRef.current) {
      const video = movieVideoRef.current;
      if (Math.abs(video.currentTime - targetTime) > 0.75) {
        try {
          video.currentTime = targetTime;
        } catch {
          // Ignore seek before metadata is loaded
        }
      }
      if (cinemaSync.isPlaying && video.paused) {
        video.play().catch(() => {});
      } else if (!cinemaSync.isPlaying && !video.paused) {
        video.pause();
      }
    } else if (parsedMedia.type === 'iframe' && ytIframeRef.current && ytReadyRef.current) {
      postYouTubeCommand(ytIframeRef.current, 'seekTo', [targetTime, true]);
      postYouTubeCommand(ytIframeRef.current, cinemaSync.isPlaying ? 'playVideo' : 'pauseVideo');
    }
  }, [cinemaSync, parsedMedia]);

  // Listen to YouTube IFrame postMessage onReady & infoDelivery for native player controls
  useEffect(() => {
    if (parsedMedia?.type !== 'iframe') return;
    const handleMessage = (event: MessageEvent) => {
      if (typeof event.data !== 'string' || !event.data.startsWith('{')) return;
      try {
        const payload = JSON.parse(event.data) as {
          event?: string;
          info?: { playerState?: number; currentTime?: number };
        };
        if (payload.event === 'onReady' || payload.event === 'initialDelivery') {
          ytReadyRef.current = true;
          const target = computeSyncedVideoTime(cinemaSync);
          suppressLocalSyncUntilRef.current = Date.now() + 900;
          if (target > 0.5) {
            postYouTubeCommand(ytIframeRef.current, 'seekTo', [target, true]);
          }
          if (!cinemaSync.isPlaying) {
            postYouTubeCommand(ytIframeRef.current, 'pauseVideo');
          }
          return;
        }
        if (payload.event !== 'infoDelivery' || !payload.info) return;
        if (typeof payload.info.currentTime === 'number') {
          latestYtTimeRef.current = payload.info.currentTime;
        }
        if (Date.now() < suppressLocalSyncUntilRef.current) return;

        if (payload.info.playerState === 1 && !cinemaSync.isPlaying) {
          onSyncPlayback(true, latestYtTimeRef.current);
        } else if (payload.info.playerState === 2 && cinemaSync.isPlaying) {
          onSyncPlayback(false, latestYtTimeRef.current);
        }
      } catch {
        // Ignore unrelated cross-frame messages
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [cinemaSync, onSyncPlayback, parsedMedia?.type]);

  const handleLoadVideo = (e: FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    onSetVideoUrl(urlInput);
  };

  const handleVideoLoadedMetadata = () => {
    const video = movieVideoRef.current;
    if (!video) return;
    const targetTime = computeSyncedVideoTime(cinemaSync);
    suppressLocalSyncUntilRef.current = Date.now() + 900;
    if (targetTime > 0.5) {
      video.currentTime = targetTime;
    }
    if (cinemaSync.isPlaying) {
      video.play().catch(() => {});
    }
  };

  const handleNativeVideoPlay = () => {
    if (Date.now() < suppressLocalSyncUntilRef.current) return;
    const t = movieVideoRef.current?.currentTime ?? 0;
    onSyncPlayback(true, t);
  };

  const handleNativeVideoPause = () => {
    if (Date.now() < suppressLocalSyncUntilRef.current) return;
    const t = movieVideoRef.current?.currentTime ?? 0;
    onSyncPlayback(false, t);
  };

  const handleNativeVideoSeeked = () => {
    if (Date.now() < suppressLocalSyncUntilRef.current) return;
    const video = movieVideoRef.current;
    if (!video) return;
    onSyncPlayback(!video.paused, video.currentTime);
  };

  const handleManualSyncToggle = () => {
    if (!parsedMedia) return;
    const currentSec =
      parsedMedia.type === 'video' && movieVideoRef.current
        ? movieVideoRef.current.currentTime
        : computeSyncedVideoTime(cinemaSync);
    const nextPlaying = !cinemaSync.isPlaying;
    suppressLocalSyncUntilRef.current = Date.now() + 900;

    if (parsedMedia.type === 'video' && movieVideoRef.current) {
      if (nextPlaying) {
        movieVideoRef.current.play().catch(() => {});
      } else {
        movieVideoRef.current.pause();
      }
    } else if (parsedMedia.type === 'iframe' && ytIframeRef.current && ytReadyRef.current) {
      postYouTubeCommand(ytIframeRef.current, nextPlaying ? 'playVideo' : 'pauseVideo');
    }
    onSyncPlayback(nextPlaying, currentSec);
  };

  const handleManualSeekDelta = (deltaSec: number) => {
    if (!parsedMedia) return;
    const baseSec =
      parsedMedia.type === 'video' && movieVideoRef.current
        ? movieVideoRef.current.currentTime
        : computeSyncedVideoTime(cinemaSync);
    const nextSec = Math.max(0, baseSec + deltaSec);
    suppressLocalSyncUntilRef.current = Date.now() + 900;

    if (parsedMedia.type === 'video' && movieVideoRef.current) {
      movieVideoRef.current.currentTime = nextSec;
    } else if (parsedMedia.type === 'iframe' && ytIframeRef.current && ytReadyRef.current) {
      postYouTubeCommand(ytIframeRef.current, 'seekTo', [nextSec, true]);
    }
    onSyncPlayback(cinemaSync.isPlaying, nextSec);
  };

  const handlePillowClick = (idx: number, uid: ProfileId) => {
    if (seatSwapActive) {
      lastTapRef.current = 0;
      if (selectedSeatIdx === null) {
        setSelectedSeatIdx(idx);
      } else {
        onSwapSeats(selectedSeatIdx, idx);
        setSelectedSeatIdx(null);
        setSeatSwapActive(false);
      }
      return;
    }

    const now = Date.now();
    if (now - lastTapRef.current < 320 && uid !== currentUserId) {
      setWhisperTargetId(uid);
      window.setTimeout(() => chatInputRef.current?.focus(), 40);
      lastTapRef.current = 0;
      return;
    }
    lastTapRef.current = now;
  };

  const handlePillowDoubleClick = (uid: ProfileId) => {
    if (seatSwapActive || uid === currentUserId) return;
    setWhisperTargetId(uid);
    window.setTimeout(() => chatInputRef.current?.focus(), 40);
  };

  const handleSendChat = (e: FormEvent) => {
    e.preventDefault();
    if (!currentUserId) {
      onRequireIdentity();
      return;
    }
    if (!chatText.trim()) return;
    onSendCinemaMessage(chatText, whisperTargetId);
    setChatText('');
    setWhisperTargetId(null);
  };

  return (
    <div
      data-lights-off={lightsOff ? 'true' : 'false'}
      className={`h-full w-full transition-colors duration-300 ${
        lightsOff ? 'bg-black' : 'bg-[#06060a]'
      }`}
    >
      {/* Uzak Katılımcıların WebRTC Ses Akışları */}
      {Object.entries(remoteStreams).map(([clientId, stream]) => (
        <PeerAudioPlayer key={clientId} stream={stream} muted={!speakerEnabled} />
      ))}

      <section
        aria-label="Sinema Odası"
        className="h-full max-w-4xl mx-auto flex flex-col overflow-hidden relative"
      >
        {/* Uçan Emoji Katmanı */}
        <div className="inset-0 pointer-events-none absolute overflow-hidden z-40" aria-hidden="true">
          {floatingEmojis.map((item) => (
            <div
              key={item.id}
              style={{ right: `${item.rightPx}px` }}
              className="floating-emoji text-2xl"
            >
              {item.emoji}
            </div>
          ))}
        </div>

        {/* a) Üst Bar: Odadan Çık + Video Link Yapıştırma + Işıkları Kapat */}
        <div className="shrink-0 px-2.5 sm:px-4 pt-2 pb-1.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={onExitRoom}
            aria-label="Odadan Çık"
            className="min-h-[38px] px-2.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] font-bold text-slate-100 flex items-center gap-1 shrink-0 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
            <span>Odadan Çık</span>
          </button>

          <form onSubmit={handleLoadVideo} className="flex-1 min-w-0 flex items-center gap-1.5">
            <label htmlFor="cinema-url-input" className="sr-only">
              YouTube veya film bağlantısı
            </label>
            <input
              id="cinema-url-input"
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="YouTube veya film linki..."
              className="flex-1 min-w-0 min-h-[38px] bg-white/6 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
            />
            <button
              type="submit"
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white shrink-0 transition"
            >
              Aç
            </button>
          </form>

          <button
            type="button"
            onClick={onToggleLightsOff}
            aria-pressed={lightsOff}
            aria-label={lightsOff ? 'Işıkları Aç' : 'Işıkları Kapat'}
            title={lightsOff ? 'Işıkları Aç' : 'Karanlık Mod / Işıkları Kapat'}
            className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 shrink-0 transition ${
              lightsOff
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                : 'bg-white/8 border-white/10 text-slate-200 hover:bg-white/14'
            }`}
          >
            {lightsOff ? (
              <Sun className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-indigo-300" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{lightsOff ? 'Işıkları Aç' : 'Işıkları Kapat'}</span>
          </button>
        </div>

        {/* b) Duvarda 16:9 Ambilight TV Ekranı */}
        <div className="shrink-0 px-2.5 sm:px-4">
          <div className="w-full max-w-[min(100%,calc(34dvh*16/9))] mx-auto">
            <div className="relative w-full aspect-video bg-black rounded-2xl border-[2.5px] border-slate-800 ambilight-glow overflow-hidden">
              {!parsedMedia ? (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-slate-900 to-black text-center p-4">
                  <Clapperboard className="w-8 h-8 text-rose-500/75 mb-1.5" aria-hidden="true" />
                  <p className="text-xs font-bold text-slate-200">Dörtlü Sinema Ekranı</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    YouTube veya doğrudan video linki yapıştırıp Aç tuşuna bas
                  </p>
                </div>
              ) : parsedMedia.type === 'video' ? (
                <video
                  ref={movieVideoRef}
                  src={parsedMedia.src}
                  controls
                  playsInline
                  onLoadedMetadata={handleVideoLoadedMetadata}
                  onPlay={handleNativeVideoPlay}
                  onPause={handleNativeVideoPause}
                  onSeeked={handleNativeVideoSeeked}
                  className="w-full h-full object-contain bg-black"
                />
              ) : (
                <iframe
                  ref={ytIframeRef}
                  title="Dörtlü Sinema Oynatıcı"
                  src={parsedMedia.src}
                  onLoad={() => {
                    if (ytListenTimerRef.current) window.clearTimeout(ytListenTimerRef.current);
                    ytListenTimerRef.current = window.setTimeout(() => {
                      ytIframeRef.current?.contentWindow?.postMessage(
                        JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
                        '*'
                      );
                    }, 700);
                  }}
                  className="w-full h-full border-0"
                  allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                />
              )}
            </div>

            {/* Senkron Oynatma Çubuğu (4 Kişide Eşzamanlı Başlat / Durdur / Sar) */}
            {parsedMedia && (
              <div
                data-testid="cinema-sync-bar"
                className={`mt-1.5 px-2.5 py-1 rounded-xl border flex items-center justify-between gap-2 text-[11px] transition-opacity ${
                  lightsOff
                    ? 'bg-black/90 border-white/10 opacity-75 hover:opacity-100'
                    : 'bg-white/5 border-white/10'
                }`}
              >
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleManualSyncToggle}
                    aria-label={cinemaSync.isPlaying ? 'Herkes için durdur' : 'Herkes için oynat'}
                    className="min-h-[30px] px-2.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white font-bold flex items-center gap-1"
                  >
                    {cinemaSync.isPlaying ? (
                      <Pause className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <Play className="w-3 h-3" aria-hidden="true" />
                    )}
                    <span>{cinemaSync.isPlaying ? 'Durdur' : 'Başlat'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleManualSeekDelta(-10)}
                    aria-label="10 saniye geri sar"
                    className="min-h-[30px] px-2 rounded-lg bg-white/8 hover:bg-white/15 text-slate-200 font-semibold flex items-center gap-0.5"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>10s</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleManualSeekDelta(10)}
                    aria-label="10 saniye ileri sar"
                    className="min-h-[30px] px-2 rounded-lg bg-white/8 hover:bg-white/15 text-slate-200 font-semibold flex items-center gap-0.5"
                  >
                    <span>10s</span>
                    <RotateCw className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5 text-slate-300 font-mono tabular-nums truncate">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      cinemaSync.isPlaying ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  <span>{formatDuration(displaySeconds)}</span>
                  {syncActor && (
                    <span className="text-[10px] font-sans text-slate-400 truncate hidden sm:inline">
                      · {syncActor.name}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* c) TV'nin Hemen Altında Kompakt 4 Kişilik Yer Yastıkları */}
        <div
          className={`shrink-0 px-2.5 sm:px-4 pt-2 transition-opacity ${
            lightsOff ? 'opacity-65 hover:opacity-100' : ''
          }`}
        >
          <div className="flex items-center justify-between mb-1 px-0.5">
            <span className="text-[10px] font-semibold text-slate-400">
              Yastıklar · Çift Dokun: Fısıltı
            </span>
            <button
              type="button"
              onClick={() => {
                setSeatSwapActive((v) => !v);
                setSelectedSeatIdx(null);
              }}
              className="min-h-[28px] px-2 text-[11px] font-semibold text-rose-400 hover:text-rose-300"
            >
              {seatSwapActive ? '2 Yastığa Dokun' : 'Yer Değiştir'}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
            {seatOrder.map((uid, idx) => {
              const u = users.find((user) => user.id === uid) || users[0];
              const isSelectedForSwap = selectedSeatIdx === idx;
              const { stream: peerStream, isLocal } = getStreamForProfile(u.id);
              const remotePeer = onlinePeers.find(
                (p) => p.clientId !== localClientId && p.profileId === u.id
              );
              const isOnline = u.id === currentUserId || Boolean(remotePeer);
              const hasLiveVideo = Boolean(
                peerStream &&
                  peerStream.getVideoTracks().some((t) => t.readyState === 'live') &&
                  (isLocal ? camEnabled : remotePeer?.camEnabled !== false)
              );

              return (
                <button
                  key={`${uid}-${idx}`}
                  type="button"
                  onClick={() => handlePillowClick(idx, u.id)}
                  onDoubleClick={() => handlePillowDoubleClick(u.id)}
                  aria-label={`${u.name} yastığı`}
                  className={`floor-pillow min-h-[54px] py-1.5 px-1.5 flex flex-col items-center justify-center text-center border transition-all relative ${
                    isSelectedForSwap
                      ? 'border-rose-500 ring-2 ring-rose-500/40'
                      : 'border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="relative">
                    {hasLiveVideo && peerStream ? (
                      <PeerVideoAvatar stream={peerStream} isLocal={isLocal} borderColor={u.color} />
                    ) : (
                      <AvatarImage
                        src={u.avatar}
                        name={u.name}
                        borderColor={u.color}
                        sizeClass="w-7 h-7"
                      />
                    )}
                    {isOnline && (
                      <span
                        title="Çevrimiçi"
                        className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 border border-[#0b0b12]"
                      />
                    )}
                  </div>
                  <span className="text-[10px] font-bold text-white mt-0.5 truncate w-full">
                    {u.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* d) Yastıkların Altında Kaydırılabilir Canlı Mesaj Akışı */}
        <div
          ref={chatListRef}
          data-testid="cinema-chat-list"
          className={`flex-1 min-h-0 overflow-y-auto px-2.5 sm:px-4 py-2 space-y-1.5 no-scrollbar transition-opacity ${
            lightsOff ? 'opacity-75 hover:opacity-100' : ''
          }`}
        >
          {visibleMessages.length === 0 ? (
            <p className="text-[11px] text-slate-500 text-center py-4">
              Sinema sohbeti burada akar. Alttan yazabilir veya bir yastığa çift dokunup gizli fısıltı gönderebilirsin.
            </p>
          ) : (
            visibleMessages.map((m) => {
              const u = users.find((user) => user.id === m.senderId) || users[0];
              const isWhisper = Boolean(m.whisperTo);
              return (
                <div
                  key={m.id}
                  className={`backdrop-blur-sm border rounded-xl px-2.5 py-1.5 text-[11px] w-fit max-w-full ${
                    isWhisper
                      ? 'bg-fuchsia-950/85 border-fuchsia-500/50'
                      : 'bg-white/8 border-white/8'
                  }`}
                >
                  {isWhisper && (
                    <span className="text-[10px] font-bold text-fuchsia-300 mr-1.5">
                      Gizli Fısıltı ·
                    </span>
                  )}
                  <span className="font-bold mr-1" style={{ color: u.color }}>
                    {u.name}:
                  </span>
                  <span className="text-slate-100">{m.text}</span>
                </div>
              );
            })
          )}
        </div>

        {/* e) En Altta Sabit Kontrol Çubuğu: Her Zaman Açık Mesaj Kutusu + Medya Butonları */}
        <div
          className={`shrink-0 px-2.5 sm:px-4 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] border-t transition-colors ${
            lightsOff
              ? 'bg-black/95 border-white/10'
              : 'bg-[#0b0b12]/95 border-white/10'
          }`}
        >
          {mediaNotice && (
            <p role="status" className="mb-1.5 text-[11px] text-amber-300">
              {mediaNotice}
            </p>
          )}

          {whisperTargetUser && (
            <div className="mb-1.5 px-3 py-1 rounded-full bg-fuchsia-600/25 border border-fuchsia-500/40 text-[11px] text-fuchsia-200 flex items-center justify-between">
              <span>Gizli Fısıltı Modu (Sadece {whisperTargetUser.name} görür)</span>
              <button
                type="button"
                onClick={() => setWhisperTargetId(null)}
                className="font-bold text-white ml-2"
              >
                İptal
              </button>
            </div>
          )}

          {emojiPickerOpen && (
            <div className="mb-2 flex items-center justify-around bg-white/5 border border-white/10 rounded-full py-1 px-2">
              {EMOJI_OPTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onSendEmoji(emoji);
                    setEmojiPickerOpen(false);
                  }}
                  aria-label={`${emoji} tepkisi gönder`}
                  className="min-h-[36px] min-w-[36px] text-base hover:scale-125 transition-transform"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {/* Üst Satır: Her Zaman Görünür Mesaj Inputu + Gönder */}
          <form onSubmit={handleSendChat} className="flex items-center gap-1.5 mb-2">
            <label htmlFor="cinema-chat-input" className="sr-only">
              Mesaj yaz
            </label>
            <input
              ref={chatInputRef}
              id="cinema-chat-input"
              type="text"
              autoComplete="off"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={
                whisperTargetUser
                  ? `${whisperTargetUser.name} kişisine fısılda...`
                  : 'Mesaj yaz...'
              }
              className="flex-1 min-w-0 min-h-[42px] bg-white/10 border border-white/15 rounded-full px-4 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-rose-500"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white shrink-0 transition"
            >
              Gönder
            </button>
          </form>

          {/* Alt Satır: Mikrofon | Kamera | Hoparlör | Tepki */}
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={toggleMic}
              aria-pressed={micEnabled}
              aria-label={micEnabled ? 'Mikrofonu kapat' : 'Mikrofonu aç'}
              className={`min-h-[40px] rounded-full border flex items-center justify-center gap-1.5 text-[11px] font-semibold transition ${
                micEnabled
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-500/20 border-rose-500/40 text-rose-300'
              }`}
            >
              {micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              <span>Mikrofon</span>
            </button>

            <button
              type="button"
              onClick={toggleCamera}
              aria-pressed={camEnabled}
              aria-label={camEnabled ? 'Kamerayı kapat' : 'Kamerayı aç'}
              className={`min-h-[40px] rounded-full border flex items-center justify-center gap-1.5 text-[11px] font-semibold transition ${
                camEnabled
                  ? 'bg-rose-600 border-rose-400 text-white shadow-lg'
                  : 'bg-white/10 border-white/15 text-slate-300'
              }`}
            >
              {camEnabled ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
              <span>Kamera</span>
            </button>

            <button
              type="button"
              onClick={toggleSpeaker}
              aria-pressed={speakerEnabled}
              aria-label={speakerEnabled ? 'Hoparlörü kapat' : 'Hoparlörü aç'}
              className={`min-h-[40px] rounded-full border flex items-center justify-center gap-1.5 text-[11px] font-semibold transition ${
                speakerEnabled
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-500/20 border-rose-500/40 text-rose-300'
              }`}
            >
              {speakerEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>Hoparlör</span>
            </button>

            <button
              type="button"
              onClick={() => setEmojiPickerOpen((v) => !v)}
              aria-label="Tepki seç"
              className="min-h-[40px] rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 flex items-center justify-center gap-1.5 text-[11px] font-semibold hover:bg-rose-500/30 transition"
            >
              <SmilePlus className="w-3.5 h-3.5" />
              <span>Tepki</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
