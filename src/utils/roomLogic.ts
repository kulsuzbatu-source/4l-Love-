import type { CinemaMessage, CinemaSyncState, GameCategory, ProfileId, UserProfile } from '../types/app';

export const CURATED_QUESTIONS: Record<GameCategory, string[]> = {
  jealousy: [
    'Sevgilinin yakın bir karşı cins arkadaşı gece 02:30’da "Uyudun mu?" diye mesaj atsa tepkin ne olur?',
    'Dördümüz dışarıdayken garson sevgiline aşırı ilgili davransa ve numarasını peçeteye yazsa ne yaparsın?',
    'Sevgilin eski sevgilisinin fotoğrafını yanlışlıkla beğendiğini söylese buna gerçekten inanır mısın?',
    'Sevgilin "Eski sevgilimle sadece kahve içip helalleşeceğiz" dese tepkin ne olur?',
  ],
  embarrass: [
    'Sevgilinin yanında bugüne kadar yaşadığın ve yerin dibine girdiğin en utanç verici an neydi?',
    'İlk buluşmamızda içinden geçirip de asla söyleyemediğin en komik düşünce neydi?',
    'Telefon galerinde şu an açsak yüzünü kızartacak en son fotoğraf ne?',
  ],
  deep: [
    'İlişkimizde beni en çok kıskandığın ama belli etmemeye çalıştığın konu hangisi?',
    'Diğer çifte bakıp "Keşke biz de onlar gibi şunu yapsak" dediğin bir şey var mı?',
    'İlişkide en çok hangi anımızda "İyi ki hayatımdasın" diye içinden geçirdin?',
  ],
};

export function isValidPin(pin: string): boolean {
  return /^[0-9]{4}$/.test(pin.trim());
}

export function swapSeats(order: ProfileId[], firstIndex: number, secondIndex: number): ProfileId[] {
  if (
    firstIndex < 0 ||
    secondIndex < 0 ||
    firstIndex >= order.length ||
    secondIndex >= order.length ||
    firstIndex === secondIndex
  ) {
    return [...order];
  }
  const next = [...order];
  const temp = next[firstIndex];
  next[firstIndex] = next[secondIndex];
  next[secondIndex] = temp;
  return next;
}

export function computeJealousyStatus(couple1Score: number, couple2Score: number): string {
  const diff = Math.abs(couple1Score - couple2Score);
  const total = couple1Score + couple2Score;
  if (total === 0) return 'Kıskançlık: Başlangıç';
  if (diff <= 10) return 'Kıskançlık: Kıran Kırana';
  if (diff >= 30) return 'Kıskançlık: Zirvede';
  return 'Kıskançlık: Yüksek';
}

export function applyVoteToScores(
  scores: { couple1: number; couple2: number },
  users: UserProfile[],
  targetProfileId: ProfileId
): { couple1: number; couple2: number } {
  const target = users.find((u) => u.id === targetProfileId);
  if (!target) return { ...scores };
  return target.couple === 1
    ? { couple1: scores.couple1 + 10, couple2: scores.couple2 }
    : { couple1: scores.couple1, couple2: scores.couple2 + 10 };
}

export function filterVisibleCinemaMessages(
  messages: CinemaMessage[],
  currentUserId: ProfileId | null
): CinemaMessage[] {
  return messages.filter(
    (msg) =>
      !msg.whisperTo ||
      (currentUserId !== null && (msg.senderId === currentUserId || msg.whisperTo === currentUserId))
  );
}

export function pickNextCuratedQuestion(category: GameCategory, currentQuestion: string): string {
  const pool = CURATED_QUESTIONS[category] || CURATED_QUESTIONS.jealousy;
  const candidates = pool.filter((q) => q !== currentQuestion);
  const source = candidates.length > 0 ? candidates : pool;
  return source[Math.floor(Math.random() * source.length)];
}

export function computeSyncedVideoTime(sync: CinemaSyncState, nowMs: number = Date.now()): number {
  const baseTime = Number.isFinite(sync.currentTime) ? Math.max(0, sync.currentTime) : 0;
  if (!sync.isPlaying || sync.updatedAt <= 0) {
    return baseTime;
  }
  const elapsedSec = Math.max(0, (nowMs - sync.updatedAt) / 1000);
  // Clamp unreasonable clock skew (>12 hours)
  const safeElapsed = Math.min(elapsedSec, 43200);
  return Math.max(0, baseTime + safeElapsed);
}

export function formatDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function isSafeImageSource(raw: string): boolean {
  const value = raw.trim();
  if (!value) return false;
  if (value.startsWith('/src/assets/')) return true;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value)) {
    return true;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
