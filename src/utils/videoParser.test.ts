import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVideoUrl } from './videoParser';

test('parses standard youtube watch, short, and youtu.be URLs into nocookie embed iframes', () => {
  assert.deepEqual(parseVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), {
    type: 'iframe',
    src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&playsinline=1&enablejsapi=1',
  });
  assert.deepEqual(parseVideoUrl('https://youtu.be/dQw4w9WgXcQ'), {
    type: 'iframe',
    src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&playsinline=1&enablejsapi=1',
  });
  assert.deepEqual(parseVideoUrl('https://youtube.com/shorts/dQw4w9WgXcQ'), {
    type: 'iframe',
    src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&playsinline=1&enablejsapi=1',
  });
});

test('parses direct mp4/webm/ogg video URLs as video type', () => {
  assert.deepEqual(parseVideoUrl('https://cdn.example.com/movie.mp4?token=1'), {
    type: 'video',
    src: 'https://cdn.example.com/movie.mp4?token=1',
  });
});

test('rejects empty and unsafe javascript: URLs', () => {
  assert.equal(parseVideoUrl(''), null);
  assert.equal(parseVideoUrl('   '), null);
  assert.equal(parseVideoUrl('javascript:alert(1)'), null);
  assert.equal(parseVideoUrl('not-a-valid-url'), null);
});
