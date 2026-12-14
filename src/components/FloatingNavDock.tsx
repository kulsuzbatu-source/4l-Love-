import {
  Disc3,
  Flame,
  Home,
  Images,
  MessageCircle,
  ShieldCheck,
  Tv,
  UserCog,
  X,
} from 'lucide-react';
import type { ActiveTab } from '../types/app';

interface FloatingNavDockProps {
  activeTab: ActiveTab;
  orbMenuOpen: boolean;
  onSelectTab: (tab: ActiveTab) => void;
  onToggleOrbMenu: () => void;
  onCloseOrbMenu: () => void;
}

function WaveIndicator() {
  return (
    <svg width="26" height="6" viewBox="0 0 28 6" fill="none" aria-hidden="true" className="mt-0.5">
      <circle cx="14" cy="1.5" r="1.5" fill="#f43f5e" />
      <path
        d="M2 5C8 5 10 2.5 14 2.5C18 2.5 20 5 26 5"
        stroke="#f43f5e"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function FloatingNavDock({
  activeTab,
  orbMenuOpen,
  onSelectTab,
  onToggleOrbMenu,
  onCloseOrbMenu,
}: FloatingNavDockProps) {
  const bubbleItems: {
    id: ActiveTab;
    label: string;
    border: string;
    text: string;
    shadow: string;
    pos: string;
    delay: string;
    Icon: typeof UserCog;
  }[] = [
    {
      id: 'profile',
      label: 'Profil',
      border: 'border-rose-500',
      text: 'text-rose-400',
      shadow: 'shadow-rose-500/30',
      pos: 'left-3 bottom-0',
      delay: 'delay-[0ms]',
      Icon: UserCog,
    },
    {
      id: 'memories',
      label: 'Anılar',
      border: 'border-pink-500',
      text: 'text-pink-400',
      shadow: 'shadow-pink-500/30',
      pos: 'left-16 bottom-12',
      delay: 'delay-[45ms]',
      Icon: Images,
    },
    {
      id: 'dj',
      label: 'DJ Müzik',
      border: 'border-violet-500',
      text: 'text-violet-400',
      shadow: 'shadow-violet-500/30',
      pos: 'right-16 bottom-12',
      delay: 'delay-[90ms]',
      Icon: Disc3,
    },
    {
      id: 'settings',
      label: 'Oda PIN',
      border: 'border-amber-500',
      text: 'text-amber-400',
      shadow: 'shadow-amber-500/30',
      pos: 'right-3 bottom-0',
      delay: 'delay-[135ms]',
      Icon: ShieldCheck,
    },
  ];

  const openBubble = (tab: ActiveTab) => {
    onCloseOrbMenu();
    onSelectTab(tab);
  };

  const isCinema = activeTab === 'cinema';

  return (
    <>
      {orbMenuOpen && !isCinema && (
        <div
          onClick={onCloseOrbMenu}
          aria-hidden="true"
          className="fixed inset-0 bg-black/65 backdrop-blur-xs z-30 transition-opacity"
        />
      )}

      {/* Ortadaki Logoya Basınca Yukarı Fırlayan Baloncuklar */}
      <div
        aria-hidden={!orbMenuOpen || isCinema}
        style={isCinema ? { display: 'none' } : undefined}
        className={`fixed bottom-24 left-1/2 -translate-x-1/2 w-80 h-36 z-40 ${
          orbMenuOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        {bubbleItems.map(({ id, label, border, text, shadow, pos, delay, Icon }) => (
          <button
            key={id}
            type="button"
            tabIndex={orbMenuOpen && !isCinema ? 0 : -1}
            onClick={() => openBubble(id)}
            aria-label={label}
            className={`absolute ${pos} ${delay} flex flex-col items-center gap-1 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
              orbMenuOpen
                ? 'opacity-100 translate-y-0 scale-100'
                : 'opacity-0 translate-y-12 scale-50'
            }`}
          >
            <div
              className={`w-13 h-13 rounded-full bg-[#191924] border-2 ${border} shadow-lg ${shadow} flex items-center justify-center ${text}`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
            </div>
            <span className="text-[10px] font-bold text-white bg-black/85 px-2.5 py-0.5 rounded-full whitespace-nowrap">
              {label}
            </span>
          </button>
        ))}
      </div>

      {/* Yüzen Kapsül Alt Navigasyon */}
      <div
        style={isCinema ? { display: 'none' } : undefined}
        className="fixed bottom-3 left-1/2 -translate-x-1/2 w-[94%] max-w-[430px] z-40"
      >
        <nav
          aria-label="Ana gezinme"
          className="floating-pill-nav rounded-full h-16 px-2 grid grid-cols-5 items-center relative"
        >
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 h-full transition-colors whitespace-nowrap ${
              activeTab === 'home' ? 'text-rose-500' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Home className="w-5 h-5" aria-hidden="true" />
            <span className="text-[10px] font-bold">Ana Sayfa</span>
            {activeTab === 'home' && <WaveIndicator />}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('game')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 h-full transition-colors whitespace-nowrap ${
              activeTab === 'game' ? 'text-rose-500' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Flame className="w-5 h-5" aria-hidden="true" />
            <span className="text-[10px] font-semibold">Oyun</span>
            {activeTab === 'game' && <WaveIndicator />}
          </button>

          <div className="flex items-center justify-center relative">
            <button
              type="button"
              onClick={onToggleOrbMenu}
              aria-expanded={orbMenuOpen}
              aria-label={orbMenuOpen ? 'Ek menüyü kapat' : 'Hızlı menüyü aç'}
              className="center-orb-btn w-16 h-16 rounded-full -mt-4 flex flex-col items-center justify-center text-white transition-transform duration-200 active:scale-95"
            >
              {orbMenuOpen ? (
                <X className="w-6 h-6 text-rose-400" aria-hidden="true" />
              ) : (
                <div className="flex flex-col items-center">
                  <div className="flex items-center gap-0.5 mb-0.5" aria-hidden="true">
                    <span className="w-0.5 h-2 bg-rose-500 rounded-full" />
                    <span className="w-0.5 h-3.5 bg-rose-500 rounded-full" />
                    <span className="w-0.5 h-2.5 bg-rose-500 rounded-full" />
                    <span className="w-0.5 h-3 bg-rose-500 rounded-full" />
                  </div>
                  <span className="text-[9px] font-extrabold tracking-widest text-white leading-none">
                    LOVE
                  </span>
                </div>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('chat')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 h-full transition-colors whitespace-nowrap ${
              activeTab === 'chat' ? 'text-rose-500' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MessageCircle className="w-5 h-5" aria-hidden="true" />
            <span className="text-[10px] font-semibold">Mesajlar</span>
            {activeTab === 'chat' && <WaveIndicator />}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('cinema')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 h-full transition-colors whitespace-nowrap ${
              activeTab === 'cinema' ? 'text-rose-500' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Tv className="w-5 h-5" aria-hidden="true" />
            <span className="text-[10px] font-semibold">Sinema</span>
            {activeTab === 'cinema' && <WaveIndicator />}
          </button>
        </nav>
      </div>
    </>
  );
}
