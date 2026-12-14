import { useState, type FormEvent } from 'react';
import { Lock } from 'lucide-react';

interface PinLockModalProps {
  onVerify: (pin: string) => boolean;
}

export function PinLockModal({ onVerify }: PinLockModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!onVerify(pin)) {
      setError(true);
    } else {
      setError(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-modal-title"
      className="fixed inset-0 z-[60] bg-[#08080d]/98 backdrop-blur-2xl overflow-y-auto flex flex-col items-center p-6"
    >
      <div className="w-full max-w-xs my-auto flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-full center-orb-btn flex items-center justify-center mb-5">
          <Lock className="w-7 h-7 text-rose-500" aria-hidden="true" />
        </div>

        <h1 id="pin-modal-title" className="text-xl font-extrabold text-white tracking-tight">
          Dörtlü Love · Özel Oda
        </h1>
        <p className="text-xs text-slate-400 mt-1.5 mb-6">
          4 haneli oda şifresini girin (Varsayılan:{' '}
          <span className="text-rose-400 font-mono font-bold tabular-nums">1453</span>)
        </p>

        <form onSubmit={handleSubmit} className="w-full flex flex-col items-center gap-3">
          <label htmlFor="pin-input-field" className="sr-only">
            4 haneli oda şifresi
          </label>
          <input
            id="pin-input-field"
            type="password"
            maxLength={4}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="••••"
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 4));
              if (error) setError(false);
            }}
            className="w-48 text-center tracking-[0.55em] text-2xl font-extrabold font-mono tabular-nums bg-white/5 border border-white/15 rounded-2xl py-3 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus:border-rose-500"
          />

          <button
            type="submit"
            className="w-48 min-h-[44px] py-3 px-6 rounded-2xl bg-gradient-to-r from-rose-600 to-pink-600 font-bold text-xs text-white shadow-lg shadow-rose-500/25 hover:from-rose-500 hover:to-pink-500 active:scale-[0.98] transition-all"
          >
            Odaya Gir
          </button>
        </form>

        {error && (
          <p role="alert" className="text-xs text-rose-400 mt-3 font-medium">
            Hatalı şifre kanka, tekrar dene!
          </p>
        )}
      </div>
    </div>
  );
}
