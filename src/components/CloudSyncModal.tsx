import { useState, type FormEvent } from 'react';
import { Cloud, CloudOff, LogIn, LogOut, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ProfileId, UserProfile } from '../types/app';

interface CloudSyncModalProps {
  firebaseUser: User | null;
  cloudRoomId: string | null;
  isCloudConnected: boolean;
  cloudError: string | null;
  cloudBusy: boolean;
  users: UserProfile[];
  currentUserId: ProfileId | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onConnectRoom: (roomCode: string, pin: string, profileId: ProfileId) => Promise<boolean>;
  onDisconnectRoom: () => void;
  onClose: () => void;
}

export function CloudSyncModal({
  firebaseUser,
  cloudRoomId,
  isCloudConnected,
  cloudError,
  cloudBusy,
  users,
  currentUserId,
  onSignIn,
  onSignOut,
  onConnectRoom,
  onDisconnectRoom,
  onClose,
}: CloudSyncModalProps) {
  const [roomCode, setRoomCode] = useState(cloudRoomId || 'dortlu-main');
  const [pin, setPin] = useState('1453');
  const [profileId, setProfileId] = useState<ProfileId>(currentUserId || 'u1');

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await onConnectRoom(roomCode, pin, profileId);
    if (ok) onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md overflow-y-auto flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md my-auto max-h-[92dvh] overflow-y-auto no-scrollbar bg-[#12121b] border border-white/10 rounded-3xl p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <Cloud className="w-4 h-4" />
            </div>
            <div>
              <h2 id="cloud-modal-title" className="text-sm font-extrabold text-white">
                4 Telefon Canlı Bulut Odası
              </h2>
              <p className="text-[11px] text-slate-400">
                Farklı cihazlardan anlık senkronizasyon
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Bulut ayarlarını kapat"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!firebaseUser ? (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-3 text-center">
            <p className="text-xs text-slate-300 leading-relaxed">
              Dördünüz farklı telefonlardan bağlanmak için Google hesabınızla giriş yapıp ortak oda koduna katılabilirsiniz.
            </p>
            <button
              type="button"
              disabled={cloudBusy}
              onClick={onSignIn}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 text-xs font-bold text-white flex items-center justify-center gap-2 hover:from-rose-500 hover:to-pink-500 disabled:opacity-50"
            >
              <LogIn className="w-4 h-4" />
              <span>{cloudBusy ? 'Bağlanıyor...' : 'Google ile Giriş Yap'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between bg-white/5 border border-white/10 rounded-2xl px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {firebaseUser.displayName || 'Google Kullanıcısı'}
                </div>
                <div className="text-[11px] text-slate-400 truncate">{firebaseUser.email}</div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-[11px] font-semibold text-slate-300 flex items-center gap-1.5 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Çıkış</span>
              </button>
            </div>

            {isCloudConnected ? (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-emerald-300">
                  Aktif Oda: <span className="font-mono">{cloudRoomId}</span>
                </div>
                <p className="text-[11px] text-slate-300">
                  Diğer arkadaşların da aynı oda kodu ve PIN ile katıldığında mesajlar, skorlar, sinema ve DJ anında eşitlenir.
                </p>
                <button
                  type="button"
                  onClick={onDisconnectRoom}
                  className="w-full min-h-[44px] py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center justify-center gap-2"
                >
                  <CloudOff className="w-4 h-4" />
                  <span>Yerel Moda Dön</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleJoin} className="space-y-3">
                <div>
                  <label htmlFor="cloud-room-code" className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Ortak Oda Kodu
                  </label>
                  <input
                    id="cloud-room-code"
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value)}
                    placeholder="Örn: dortlu-main"
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="cloud-room-pin" className="block text-[11px] font-semibold text-slate-300 mb-1">
                      4 Haneli Oda PIN
                    </label>
                    <input
                      id="cloud-room-pin"
                      type="text"
                      maxLength={4}
                      inputMode="numeric"
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                      className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="cloud-profile-select" className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Profilin
                    </label>
                    <select
                      id="cloud-profile-select"
                      value={profileId}
                      onChange={(e) => setProfileId(e.target.value as ProfileId)}
                      className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-rose-500"
                    >
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.role})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={cloudBusy}
                  className="w-full min-h-[44px] py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 text-xs font-bold text-white hover:from-rose-500 hover:to-pink-500 disabled:opacity-50"
                >
                  {cloudBusy ? 'Bağlanıyor...' : 'Odaya Bağlan / Oluştur'}
                </button>
              </form>
            )}
          </div>
        )}

        {cloudError && (
          <p role="alert" className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
            {cloudError}
          </p>
        )}
      </div>
    </div>
  );
}
