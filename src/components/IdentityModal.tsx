import { X } from 'lucide-react';
import type { ProfileId, UserProfile } from '../types/app';
import { AvatarImage } from './AvatarImage';

interface IdentityModalProps {
  users: UserProfile[];
  currentUserId: ProfileId | null;
  onSelect: (id: ProfileId) => void;
  onClose?: () => void;
}

export function IdentityModal({ users, currentUserId, onSelect, onClose }: IdentityModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="identity-modal-title"
      className="fixed inset-0 z-50 bg-[#08080d]/95 backdrop-blur-xl overflow-y-auto flex flex-col items-center p-6"
    >
      <div className="w-full max-w-md my-auto relative">
        {currentUserId && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Profil seçimini kapat"
            className="absolute -top-2 right-0 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="text-center mb-6">
          <h2 id="identity-modal-title" className="text-xl font-extrabold text-white">
            Kim Olarak Bağlanıyorsun?
          </h2>
          <p className="text-xs text-slate-400 mt-1.5">
            Kendi profilini seç, diğer 3 kişi kendi telefonundan seçsin
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {users.map((u) => {
            const isSelected = u.id === currentUserId;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => onSelect(u.id)}
                className={`min-h-[120px] p-4 rounded-2xl border flex flex-col items-center text-center transition-all active:scale-[0.98] ${
                  isSelected
                    ? 'bg-rose-500/15 border-rose-500/60'
                    : 'bg-white/5 hover:bg-white/10 border-white/10'
                }`}
              >
                <AvatarImage
                  src={u.avatar}
                  name={u.name}
                  borderColor={u.color}
                  sizeClass="w-14 h-14 mb-2.5"
                />
                <span className="font-bold text-sm text-white">{u.name}</span>
                <span className="text-[11px] text-slate-400 mt-0.5">{u.role}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
