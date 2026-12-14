import { Heart, Trophy, Users } from 'lucide-react';
import type { ProfileId, UserProfile } from '../types/app';
import { computeJealousyStatus } from '../utils/roomLogic';
import { AvatarImage } from './AvatarImage';

interface HomeTabProps {
  users: UserProfile[];
  currentUserId: ProfileId | null;
  scores: { couple1: number; couple2: number };
  onNudge: (targetId: ProfileId) => void;
}

export function HomeTab({ users, currentUserId, scores, onNudge }: HomeTabProps) {
  const couple1Users = users.filter((u) => u.couple === 1);
  const couple2Users = users.filter((u) => u.couple === 2);
  const jealousyLabel = computeJealousyStatus(scores.couple1, scores.couple2);

  const renderProfileCard = (u: UserProfile) => {
    const isMe = u.id === currentUserId;
    return (
      <button
        key={u.id}
        type="button"
        onClick={() => onNudge(u.id)}
        disabled={isMe}
        aria-label={isMe ? `${u.name} (Sen)` : `${u.name} kişisini dürt`}
        className={`w-full min-h-[116px] bg-black/45 border border-white/10 rounded-2xl p-3 flex flex-col items-center justify-center text-center transition-all ${
          isMe
            ? 'opacity-90 cursor-default'
            : 'hover:bg-white/5 hover:border-white/20 active:scale-[0.97] cursor-pointer'
        }`}
      >
        <AvatarImage src={u.avatar} name={u.name} borderColor={u.color} sizeClass="w-14 h-14 mb-2" />
        <div className="font-bold text-xs text-white truncate w-full">
          {u.name} {isMe ? '· Sen' : ''}
        </div>
        <div className="text-[11px] text-slate-400 truncate w-full mt-0.5">{u.status}</div>
      </button>
    );
  };

  return (
    <section
      aria-label="Ana Sayfa ve Çiftler"
      className="h-full overflow-y-auto no-scrollbar p-4 lg:p-8"
    >
      <div className="max-w-5xl mx-auto h-full flex flex-col justify-between gap-3 lg:justify-center lg:gap-8">
        <div className="hidden lg:flex items-end justify-between border-b border-white/8 pb-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              Dörtlü Oda · Anlık Durum
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Partnerini veya dostlarını dürtmek için profil kartına dokun, oyunlardan puan topla.
            </p>
          </div>
          <span className="text-xs font-semibold text-rose-300">{jealousyLabel}</span>
        </div>

        <div className="flex-1 lg:flex-none flex flex-col justify-between gap-3 lg:grid lg:grid-cols-3 lg:items-stretch lg:gap-5">
          {/* 1. Çift */}
          <div className="bg-gradient-to-b from-rose-500/12 to-transparent border border-rose-500/25 rounded-3xl p-4 lg:p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-bold tracking-wide text-rose-400 flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 fill-rose-500" aria-hidden="true" />
                <span>1. Çift · Biz</span>
              </h2>
              <span className="text-[11px] text-slate-400">Dürtmek için dokun</span>
            </div>
            <div className="grid grid-cols-2 gap-3">{couple1Users.map(renderProfileCard)}</div>
          </div>

          {/* Canlı Çift Kapışması Skor Tablosu */}
          <div className="bg-[#12121b] border border-white/10 rounded-3xl p-4 lg:p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-extrabold text-amber-400 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Canlı Çift Kapışması</span>
              </h2>
              <span className="text-[11px] font-semibold text-rose-300 lg:hidden">
                {jealousyLabel}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-center my-auto">
              <div className="bg-white/5 rounded-2xl p-3 lg:p-4 border border-rose-500/20">
                <div className="text-[11px] text-slate-400">1. Çift Puanı</div>
                <div
                  data-testid="couple1-score"
                  className="text-lg font-extrabold text-rose-400 tabular-nums mt-1"
                >
                  <span className="font-mono">{scores.couple1}</span> Puan
                </div>
              </div>
              <div className="bg-white/5 rounded-2xl p-3 lg:p-4 border border-indigo-500/20">
                <div className="text-[11px] text-slate-400">2. Çift Puanı</div>
                <div
                  data-testid="couple2-score"
                  className="text-lg font-extrabold text-indigo-400 tabular-nums mt-1"
                >
                  <span className="font-mono">{scores.couple2}</span> Puan
                </div>
              </div>
            </div>
          </div>

          {/* 2. Çift */}
          <div className="bg-gradient-to-t from-indigo-500/12 to-transparent border border-indigo-500/25 rounded-3xl p-4 lg:p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-bold tracking-wide text-indigo-400 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>2. Çift · Dostlar</span>
              </h2>
              <span className="text-[11px] text-slate-400">Dürtmek için dokun</span>
            </div>
            <div className="grid grid-cols-2 gap-3">{couple2Users.map(renderProfileCard)}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
