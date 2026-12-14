import { Cloud, Music, User } from 'lucide-react';
import type { DjState, UserProfile } from '../types/app';

interface HeaderBarProps {
  activeUser: UserProfile | null;
  dj: DjState;
  isCloudConnected: boolean;
  onOpenDj: () => void;
  onOpenCloud: () => void;
  onOpenIdentity: () => void;
}

export function HeaderBar({
  activeUser,
  dj,
  isCloudConnected,
  onOpenDj,
  onOpenCloud,
  onOpenIdentity,
}: HeaderBarProps) {
  return (
    <header className="shrink-0 h-14 px-4 lg:px-6 flex items-center justify-between gap-4 border-b border-white/8 bg-[#0c0c13]/90 backdrop-blur-md z-20">
      <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="10.5" stroke="#f43f5e" strokeWidth="1.8" />
          <path
            d="M12 16.5C12 16.5 7.2 13.4 7.2 9.9C7.2 8.2 8.5 7 10.1 7C11 7 11.7 7.5 12 8.1C12.3 7.5 13 7 13.9 7C15.5 7 16.8 8.2 16.8 9.9C16.8 13.4 12 16.5 12 16.5Z"
            fill="#f43f5e"
          />
        </svg>
        <span className="font-extrabold text-sm tracking-tight text-white">DÖRTLÜ LOVE</span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {dj.active && (
          <button
            type="button"
            onClick={onOpenDj}
            aria-label={`Çalan şarkı: ${dj.title}`}
            className="min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-violet-500/15 border border-violet-500/35 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/25 transition-colors whitespace-nowrap shrink-0"
          >
            <Music className="w-3.5 h-3.5 text-violet-400" aria-hidden="true" />
            <span className="max-w-[90px] truncate">{dj.title || 'DJ Aktif'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenCloud}
          aria-label={isCloudConnected ? 'Bulut odası bağlı' : 'Bulut odasına bağlan'}
          className={`min-h-[44px] min-w-[44px] flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
            isCloudConnected
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
          }`}
        >
          <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{isCloudConnected ? 'Bulut Aktif' : 'Bulut'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenIdentity}
          aria-label="Aktif profili değiştir"
          className="min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0"
        >
          <User className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
          <span>{activeUser ? activeUser.name : 'Profil Seç'}</span>
        </button>
      </div>
    </header>
  );
}
