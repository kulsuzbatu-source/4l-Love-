import { useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import type { GameCategory, GameState, ProfileId, UserProfile } from '../types/app';
import { AvatarImage } from './AvatarImage';

interface GameTabProps {
  users: UserProfile[];
  currentUserId: ProfileId | null;
  game: GameState;
  aiLoading: boolean;
  aiNotice: string | null;
  onSelectCategory: (cat: GameCategory) => void;
  onNextQuestion: (cat: GameCategory, useAi: boolean) => void;
  onSubmitAnswer: (text: string) => void;
  onRevealAnswers: () => void;
  onVote: (targetId: ProfileId) => void;
  onRequireIdentity: () => void;
}

export function GameTab({
  users,
  currentUserId,
  game,
  aiLoading,
  aiNotice,
  onSelectCategory,
  onNextQuestion,
  onSubmitAnswer,
  onRevealAnswers,
  onVote,
  onRequireIdentity,
}: GameTabProps) {
  const [answerDraft, setAnswerDraft] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const handleLock = () => {
    if (!currentUserId) {
      onRequireIdentity();
      return;
    }
    if (!answerDraft.trim()) {
      setFormError('Önce cevabını yaz kanka!');
      return;
    }
    setFormError(null);
    onSubmitAnswer(answerDraft);
    setAnswerDraft('');
  };

  const voteCounts: Partial<Record<ProfileId, number>> = {};
  Object.values(game.votes).forEach((targetId) => {
    if (targetId) {
      voteCounts[targetId] = (voteCounts[targetId] || 0) + 1;
    }
  });

  const categories: { id: GameCategory; label: string }[] = [
    { id: 'jealousy', label: 'Kıskandırma' },
    { id: 'embarrass', label: 'Utandırma' },
    { id: 'deep', label: 'Yüzleşme' },
  ];

  return (
    <section aria-label="Oyun Odası" className="h-full overflow-y-auto no-scrollbar p-4 lg:p-6">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 pb-6">
        <div className="lg:col-span-6 space-y-3">
          {/* Kategori Seçici */}
          <div
            role="tablist"
            aria-label="Soru kategorileri"
            className="flex items-center gap-1.5 bg-white/5 p-1 rounded-xl border border-white/10"
          >
            {categories.map((c) => {
              const active = game.category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    onSelectCategory(c.id);
                  }}
                  className={`flex-1 min-h-[40px] py-1.5 px-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                    active ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          {/* Aktif Soru Kartı */}
          <div className="bg-[#13131d] border border-rose-500/25 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="text-[11px] font-bold tracking-wide text-rose-400">
                Günün Sorusu
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onNextQuestion(game.category, false)}
                  className="min-h-[36px] flex items-center gap-1 text-[11px] font-semibold text-slate-200 bg-white/8 hover:bg-white/15 px-3 py-1 rounded-lg border border-white/10 active:scale-95 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Soru Değiştir</span>
                </button>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => onNextQuestion(game.category, true)}
                  className="min-h-[36px] flex items-center gap-1 text-[11px] font-semibold text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1 rounded-lg border border-amber-500/30 active:scale-95 transition disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{aiLoading ? 'Üretiliyor...' : 'AI Soru'}</span>
                </button>
              </div>
            </div>

            <p data-testid="game-question" className="text-sm font-semibold leading-relaxed text-white">
              {game.question}
            </p>

            {aiNotice && (
              <p role="status" className="mt-2.5 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
                {aiNotice}
              </p>
            )}
          </div>

          {/* 4 Kişinin Hazır Durumu */}
          <div className="grid grid-cols-4 gap-2">
            {users.map((u) => {
              const isReady = Boolean(game.answers[u.id]?.ready);
              return (
                <div
                  key={u.id}
                  className={`border rounded-xl p-2 flex flex-col items-center text-center ${
                    isReady
                      ? 'border-emerald-500/50 bg-emerald-500/10'
                      : 'border-white/10 bg-white/5'
                  }`}
                >
                  <AvatarImage src={u.avatar} name={u.name} borderColor={u.color} sizeClass="w-8 h-8 mb-1" />
                  <div className="text-[11px] font-bold truncate w-full text-white">{u.name}</div>
                  <div
                    className={`text-[10px] font-semibold ${
                      isReady ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {isReady ? 'Hazır ✓' : 'Yazıyor'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-3">
          {/* Cevap Yazma Alanı */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5">
            <label htmlFor="game-answer-input" className="sr-only">
              Oyun cevabın
            </label>
            <textarea
              id="game-answer-input"
              rows={2}
              value={answerDraft}
              onChange={(e) => {
                setAnswerDraft(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="Dürüstçe cevabını yaz..."
              className="w-full bg-black/40 border border-white/10 rounded-xl p-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 resize-none"
            />
            {formError && <p role="alert" className="text-[11px] text-rose-400 mt-1.5">{formError}</p>}

            <div className="flex gap-2 mt-2.5">
              <button
                type="button"
                onClick={handleLock}
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 font-bold text-xs text-white active:scale-[0.98] transition"
              >
                Cevabı Kilitle & Hazır Ver
              </button>
              <button
                type="button"
                onClick={onRevealAnswers}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 transition"
              >
                Aç
              </button>
            </div>
          </div>

          {/* Cevaplar Listesi */}
          {!game.revealed ? (
            <div className="text-center py-6 px-4 text-xs text-slate-400 bg-white/5 rounded-2xl border border-dashed border-white/10">
              4 kişi hazır olunca cevaplar aynı anda açılır. İstersen Aç tuşuyla erken açabilirsin.
            </div>
          ) : (
            <div className="space-y-2">
              {users.map((u) => {
                const ans = game.answers[u.id]?.text || '(Cevap yazmadı)';
                const count = voteCounts[u.id] || 0;
                const myVote = currentUserId ? game.votes[currentUserId] === u.id : false;
                const alreadyVoted = currentUserId ? Boolean(game.votes[currentUserId]) : false;

                return (
                  <div key={u.id} className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-bold" style={{ color: u.color }}>
                        {u.name}
                      </span>
                      <button
                        type="button"
                        disabled={alreadyVoted}
                        onClick={() => onVote(u.id)}
                        aria-label={`${u.name} cevabına +10 Puan ver (${count})`}
                        className={`min-h-[36px] px-3 py-1 rounded-lg text-[11px] font-bold tabular-nums transition ${
                          myVote
                            ? 'bg-rose-600 text-white'
                            : 'bg-white/10 hover:bg-white/15 text-slate-200 disabled:opacity-60'
                        }`}
                      >
                        +10 Puan (<span className="font-mono">{count}</span>)
                      </button>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">{ans}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
