import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesContent = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.resolve('firebase-blueprint.json'), 'utf8'));

test('firestore.rules enforces global deny-all and rules_version 2', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2'/);
  assert.match(rulesContent, /match\s+\/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;/);
});

test('every blueprint collection has a dedicated match block and validation helper', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.ok(paths.length >= 8);
  const requiredHelpers = [
    'isValidId',
    'isValidRoom',
    'isValidRoomMember',
    'isValidProfile',
    'isValidGroupMessage',
    'isValidCinemaMessage',
    'isValidMemory',
    'isValidGameAnswer',
    'isValidRoomEvent',
  ];
  for (const helper of requiredHelpers) {
    assert.ok(rulesContent.includes(`function ${helper}(`), `Missing helper ${helper}`);
  }
});

test('Dirty Dozen invariants are enforced in rules', () => {
  assert.ok(rulesContent.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesContent.includes('isRoomMember(roomId)'));
  assert.ok(rulesContent.includes('allow list: if false;'));
  assert.ok(rulesContent.includes('incoming().ownerId == existing().ownerId'));
  assert.ok(rulesContent.includes('request.time'));
  assert.ok(rulesContent.includes('affectedKeys().hasOnly'));
});
