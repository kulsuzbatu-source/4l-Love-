import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCoverCropRect, computeMaxWidthSize } from './imageCompressor';

test('computeCoverCropRect center-crops landscape and portrait images into 300x300 square', () => {
  const landscape = computeCoverCropRect(1200, 800, 300);
  assert.deepEqual(landscape, {
    sx: 200,
    sy: 0,
    sWidth: 800,
    sHeight: 800,
    dx: 0,
    dy: 0,
    dWidth: 300,
    dHeight: 300,
  });

  const portrait = computeCoverCropRect(600, 1000, 300);
  assert.deepEqual(portrait, {
    sx: 0,
    sy: 200,
    sWidth: 600,
    sHeight: 600,
    dx: 0,
    dy: 0,
    dWidth: 300,
    dHeight: 300,
  });
});

test('computeMaxWidthSize scales wide images to 800px width preserving ratio without upscaling smaller ones', () => {
  assert.deepEqual(computeMaxWidthSize(1600, 1200, 800), { width: 800, height: 600 });
  assert.deepEqual(computeMaxWidthSize(640, 480, 800), { width: 640, height: 480 });
});
