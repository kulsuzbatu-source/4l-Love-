import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_USERS } from '../types/app';
import {
  applyVoteToScores,
  computeJealousyStatus,
  computeSyncedVideoTime,
  filterVisibleCinemaMessages,
  formatDuration,
  isSafeImageSource,
  isValidPin,
  pickNextCuratedQuestion,
  swapSeats,
} from './roomLogic';

test('isValidPin validates 4 numeric digits only', () => {
  assert.equal(isValidPin('1453'), true);
  assert.equal(isValidPin(' 0042 '), true);
  assert.equal(isValidPin('123'), false);
  assert.equal(isValidPin('abcd'), false);
  assert.equal(isValidPin('12345'), false);
});

test('swapSeats swaps two distinct valid indices without mutating input', () => {
  const initial: ('u1' | 'u2' | 'u3' | 'u4')[] = ['u1', 'u2', 'u3', 'u4'];
  const swapped = swapSeats(initial, 0, 2);
  assert.deepEqual(swapped, ['u3', 'u2', 'u1', 'u4']);
  assert.deepEqual(initial, ['u1', 'u2', 'u3', 'u4']);
  assert.deepEqual(swapSeats(initial, 1, 1), ['u1', 'u2', 'u3', 'u4']);
});

test('applyVoteToScores awards 10 points to the voted user couple', () => {
  const base = { couple1: 10, couple2: 20 };
  assert.deepEqual(applyVoteToScores(base, DEFAULT_USERS, 'u1'), { couple1: 20, couple2: 20 });
  assert.deepEqual(applyVoteToScores(base, DEFAULT_USERS, 'u4'), { couple1: 10, couple2: 30 });
});

test('computeJealousyStatus reflects score gap accurately', () => {
  assert.equal(computeJealousyStatus(0, 0), 'Kıskançlık: Başlangıç');
  assert.equal(computeJealousyStatus(20, 10), 'Kıskançlık: Kıran Kırana');
  assert.equal(computeJealousyStatus(40, 20), 'Kıskançlık: Yüksek');
  assert.equal(computeJealousyStatus(60, 10), 'Kıskançlık: Zirvede');
});

test('filterVisibleCinemaMessages hides private whispers from non-participants', () => {
  const msgs = [
    { id: '1', senderId: 'u1' as const, whisperTo: null, text: 'Herkese selam' },
    { id: '2', senderId: 'u1' as const, whisperTo: 'u2' as const, text: 'Sadece Ceren görsün' },
  ];
  assert.equal(filterVisibleCinemaMessages(msgs, 'u1').length, 2);
  assert.equal(filterVisibleCinemaMessages(msgs, 'u2').length, 2);
  assert.equal(filterVisibleCinemaMessages(msgs, 'u3').length, 1);
  assert.equal(filterVisibleCinemaMessages(msgs, null).length, 1);
});

test('pickNextCuratedQuestion avoids repeating the active question when alternatives exist', () => {
  const first = 'Sevgilinin yakın bir karşı cins arkadaşı gece 02:30’da "Uyudun mu?" diye mesaj atsa tepkin ne olur?';
  const next = pickNextCuratedQuestion('jealousy', first);
  assert.notEqual(next, first);
});

test('computeSyncedVideoTime projects elapsed playback only while playing', () => {
  const paused = {
    isPlaying: false,
    currentTime: 42.5,
    updatedAt: 1000,
    updatedBy: 'u1' as const,
    eventId: 'e1',
  };
  assert.equal(computeSyncedVideoTime(paused, 11000), 42.5);

  const playing = {
    isPlaying: true,
    currentTime: 42.5,
    updatedAt: 1000,
    updatedBy: 'u1' as const,
    eventId: 'e2',
  };
  assert.equal(computeSyncedVideoTime(playing, 6000), 47.5);
});

test('formatDuration formats mm:ss and hh:mm:ss cleanly', () => {
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(75), '01:15');
  assert.equal(formatDuration(3665), '1:01:05');
});

test('isSafeImageSource accepts compressed base64 images, local assets, and https URLs while rejecting scripts', () => {
  assert.equal(isSafeImageSource('/src/assets/images/avatar_batu_1797234754690.jpg'), true);
  assert.equal(isSafeImageSource('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isSafeImageSource('https://example.com/photo.jpg'), true);
  assert.equal(isSafeImageSource('javascript:alert(1)'), false);
  assert.equal(isSafeImageSource(''), false);
});
