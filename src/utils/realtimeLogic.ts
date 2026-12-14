export function computeReconnectDelay(attempt: number): number {
  const safeAttempt = Number.isFinite(attempt) ? Math.max(0, Math.floor(attempt)) : 0;
  return Math.min(8000, 1000 * Math.pow(2, safeAttempt));
}

export function shouldInitiateRtcOffer(localClientId: string, remoteClientId: string): boolean {
  if (!localClientId || !remoteClientId || localClientId === remoteClientId) {
    return false;
  }
  return localClientId < remoteClientId;
}

export function sanitizeWsRoomId(roomId: string | null | undefined): string {
  const cleaned = (roomId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .slice(0, 64);
  return cleaned || 'dortlu-default';
}

export function buildRoomWsUrl(
  origin: string,
  roomId: string | null | undefined,
  clientId: string,
  profileId: string | null
): string {
  const parsed = new URL(origin);
  parsed.protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
  parsed.pathname = '/ws/room';
  parsed.searchParams.set('roomId', sanitizeWsRoomId(roomId));
  parsed.searchParams.set('clientId', clientId);
  if (profileId) {
    parsed.searchParams.set('profileId', profileId);
  }
  return parsed.toString();
}
