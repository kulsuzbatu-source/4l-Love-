import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRoomWsUrl,
  computeReconnectDelay,
  sanitizeWsRoomId,
  shouldInitiateRtcOffer,
} from './realtimeLogic';

test('computeReconnectDelay applies bounded exponential backoff', () => {
  assert.equal(computeReconnectDelay(0), 1000);
  assert.equal(computeReconnectDelay(1), 2000);
  assert.equal(computeReconnectDelay(2), 4000);
  assert.equal(computeReconnectDelay(3), 8000);
  assert.equal(computeReconnectDelay(6), 8000);
  assert.equal(computeReconnectDelay(-1), 1000);
});

test('shouldInitiateRtcOffer prevents glare with symmetric client pairs', () => {
  assert.equal(shouldInitiateRtcOffer('c-alpha', 'c-beta'), true);
  assert.equal(shouldInitiateRtcOffer('c-beta', 'c-alpha'), false);
  assert.equal(shouldInitiateRtcOffer('c-same', 'c-same'), false);
  assert.equal(shouldInitiateRtcOffer('', 'c-beta'), false);
});

test('buildRoomWsUrl uses wss for https origins and sanitizes roomId', () => {
  assert.equal(sanitizeWsRoomId('Dortlu Room!'), 'dortlu-room-');
  assert.equal(sanitizeWsRoomId(''), 'dortlu-default');

  const url = buildRoomWsUrl('https://dortlu.example.com', 'Oda 1', 'c-123', 'u2');
  assert.equal(url, 'wss://dortlu.example.com/ws/room?roomId=oda-1&clientId=c-123&profileId=u2');

  const localUrl = buildRoomWsUrl('http://localhost:3000', null, 'c-1', null);
  assert.equal(localUrl, 'ws://localhost:3000/ws/room?roomId=dortlu-default&clientId=c-1');
});
