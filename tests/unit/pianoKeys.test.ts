import assert from 'node:assert/strict';
import test from 'node:test';
import { allChords, buildChord } from '../../src/domain/chordEngine.ts';
import { pianoKeys, WHITE_KEY_COUNT } from '../../src/domain/pianoKeys.ts';

test('T07 兩個完整八度包含 24 個半音、14 白鍵與 10 黑鍵', () => {
  assert.deepEqual(pianoKeys.map(key => key.midi), Array.from({ length: 24 }, (_, index) => 60 + index));
  assert.equal(pianoKeys.filter(key => key.kind === 'white').length, 14);
  assert.equal(pianoKeys.filter(key => key.kind === 'black').length, 10);
  assert.equal(WHITE_KEY_COUNT, 14);
  assert.equal(pianoKeys[0].names[0] + pianoKeys[0].octave, 'C4');
  assert.equal(pianoKeys[23].names[0] + pianoKeys[23].octave, 'B5');
});

test('T07 黑鍵在兩黑鍵／三黑鍵分組的正確位置與音級', () => {
  const blackKeys = pianoKeys.filter(key => key.kind === 'black');
  assert.deepEqual(blackKeys.map(key => key.midi), [61, 63, 66, 68, 70, 73, 75, 78, 80, 82]);
  assert.deepEqual(blackKeys.map(key => key.left + key.width / 2), [1, 2, 4, 5, 6, 8, 9, 11, 12, 13]);
  assert.deepEqual(blackKeys[0].names, ['C♯', 'D♭']);
  assert.deepEqual(blackKeys[9].names, ['A♯', 'B♭']);
  assert.deepEqual(pianoKeys.filter(key => key.kind === 'white').map(key => key.left), Array.from({ length: 14 }, (_, index) => index));
});

test('T07 所有 96 組原位和弦的每個組成音都對應唯一琴鍵', () => {
  for (const chord of allChords()) {
    const result = buildChord(chord);
    for (const tone of result.tones) {
      assert.equal(pianoKeys.filter(key => key.midi === tone.midi).length, 1, result.symbol);
    }
  }
});
