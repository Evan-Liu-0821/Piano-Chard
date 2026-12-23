import assert from 'node:assert/strict';
import test from 'node:test';
import { allChords, buildChord, chordId } from '../../src/domain/chordEngine.ts';
import { chordDefinitions, type ChordType } from '../../src/domain/chordDefinitions.ts';
import { parseChord } from '../../src/domain/chordParser.ts';

function requireChord(input: string) {
  const result = parseChord(input);
  if (!result.ok) assert.fail(`解析失敗：${input}`);
  return result.chord;
}

// Independent expectations transcribed from PRODUCTSPEC §2.1.
const expectedTypes = [
  ['major', '', ['1', '3', '5'], [0, 4, 7]],
  ['minor', 'm', ['1', '♭3', '5'], [0, 3, 7]],
  ['augmented', 'aug', ['1', '3', '♯5'], [0, 4, 8]],
  ['diminished', 'dim', ['1', '♭3', '♭5'], [0, 3, 6]],
  ['major7', 'maj7', ['1', '3', '5', '7'], [0, 4, 7, 11]],
  ['minor7', 'm7', ['1', '♭3', '5', '♭7'], [0, 3, 7, 10]],
  ['dominant7', '7', ['1', '3', '5', '♭7'], [0, 4, 7, 10]],
  ['halfDiminished7', 'm7b5', ['1', '♭3', '♭5', '♭7'], [0, 3, 6, 10]],
] as const;

const roots = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

function independentlyReadPitch(note: string): number {
  const natural = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const accidentals = { '': 0, '♯': 1, '♭': -1, '𝄪': 2, '𝄫': -2, '𝄪♯': 3, '𝄫♭': -3 };
  const letter = note[0] as keyof typeof natural;
  const accidental = note.slice(1) as keyof typeof accidentals;
  return (natural[letter] + accidentals[accidental] + 12) % 12;
}

for (const [pitch, root] of roots.entries()) {
  for (const [type, suffix, degrees, offsets] of expectedTypes) {
    test(`T01/T02/T07 ${root + suffix}`, () => {
      const chord = requireChord(root + suffix);
      assert.deepEqual(chord, { rootPitchClass: pitch, rootSpelling: root, type });
      const built = buildChord(chord);
      assert.deepEqual(built.definition.degrees, degrees);
      assert.deepEqual(built.definition.semitones, offsets);
      assert.deepEqual(built.tones.map(tone => tone.midi), offsets.map(offset => 60 + pitch + offset));
      assert.deepEqual(built.tones.map(tone => tone.pitchClass), offsets.map(offset => (pitch + offset) % 12));
      assert.deepEqual(built.tones.map(tone => independentlyReadPitch(tone.spelling)), offsets.map(offset => (pitch + offset) % 12));
      assert.ok(built.tones.every((tone, index) => tone.midi >= 60 && tone.midi <= 83 &&
        (index === 0 || tone.midi > built.tones[index - 1].midi)));
    });
  }
}

test('T01/T05 題庫完整且依音級及類型去重', () => {
  const chords = allChords();
  assert.equal(chords.length, 96);
  assert.equal(new Set(chords.map(chordId)).size, 96);
  assert.equal(chords.filter(chord => buildChord(chord).tones.length === 3).length, 48);
  assert.equal(Object.keys(chordDefinitions).length, 8);
  assert.equal(chordId(requireChord('F#')), chordId(requireChord('Gb')));
});

test('T03 正確樂理拼寫，包括重升、重降、E♯、B♯、C♭', () => {
  const examples = {
    'Dbmaj7': ['D♭', 'F', 'A♭', 'C'],
    'C#aug': ['C♯', 'E♯', 'G𝄪'],
    'Cdim': ['C', 'E♭', 'G♭'],
    'Cm7b5': ['C', 'E♭', 'G♭', 'B♭'],
    'F#dim': ['F♯', 'A', 'C'],
    'Bdim': ['B', 'D', 'F'],
    'Cbdim': ['C♭', 'E𝄫', 'G𝄫'],
    'E#': ['E♯', 'G𝄪', 'B♯'],
    'B#aug': ['B♯', 'D𝄪', 'F𝄪♯'],
  };
  for (const [symbol, expected] of Object.entries(examples)) {
    assert.deepEqual(buildChord(requireChord(symbol)).tones.map(tone => tone.spelling), expected, symbol);
  }
});

test('T03 所有自然音、單升與單降根音均保留音程字母及音級', () => {
  const letters = 'CDEFGAB';
  for (const [index, letter] of [...letters].entries()) {
    for (const accidental of ['', '#', 'b']) {
      for (const [type, suffix, , offsets] of expectedTypes) {
        const chord = requireChord(letter + accidental + suffix);
        assert.equal(chord.type, type);
        const tones = buildChord(chord).tones;
        assert.equal(tones[0].spelling[0], letter);
        tones.forEach((tone, toneIndex) => {
          assert.equal(tone.spelling[0], letters[(index + 2 * toneIndex) % 7]);
          assert.equal(independentlyReadPitch(tone.spelling), (chord.rootPitchClass + offsets[toneIndex]) % 12);
        });
      }
    }
  }
});

test('T04 所有別名、Unicode、空白、小寫根音及大小寫語義', () => {
  const aliases: Record<ChordType, readonly string[]> = {
    major: ['Cmaj', 'CM'],
    minor: ['Cm', 'Cmin', 'C-'],
    augmented: ['C+'],
    diminished: ['C°', 'Co'],
    major7: ['CM7', 'CΔ7'],
    minor7: ['Cm7', 'Cmin7', 'C-7'],
    dominant7: ['Cdom7'],
    halfDiminished7: ['Cm7♭5', 'Cø', 'Cø7'],
  };
  for (const [type, symbols] of Object.entries(aliases)) {
    for (const symbol of symbols) assert.equal(requireChord(symbol).type, type, symbol);
  }
  assert.deepEqual(requireChord(' g ♯ m7 '), { rootPitchClass: 8, rootSpelling: 'G#', type: 'minor7' });
  assert.equal(buildChord(requireChord('D♭M7')).symbol, 'D♭maj7');
  assert.notEqual(requireChord('CM').type, requireChord('Cm').type);
  assert.notEqual(requireChord('CM7').type, requireChord('Cm7').type);
});

test('T05 等音根音 MIDI 相同且拼寫保留', () => {
  for (const [a, b] of [['F♯', 'G♭'], ['E♯', 'F'], ['B♯', 'C'], ['C♭', 'B'], ['G♯', 'A♭']]) {
    const first = buildChord(requireChord(a + 'm7'));
    const second = buildChord(requireChord(b + 'm7'));
    assert.equal(chordId(first.chord), chordId(second.chord));
    assert.deepEqual(first.tones.map(tone => tone.midi), second.tones.map(tone => tone.midi));
    assert.notEqual(first.tones[0].spelling, second.tones[0].spelling);
  }
});

test('T06 未支援的完整後綴不會誤解析成其他和弦', () => {
  for (const input of ['Cdim7', 'C°7', 'Co7', 'Cmaj9', 'C/E', 'Cm7/G', 'C+/E', 'CM7/E', 'Csus2', 'Cadd9', 'C𝄪', 'C𝄫', 'C##aug']) {
    const result = parseChord(input);
    assert.equal(result.ok, false, input);
    if (!result.ok) assert.equal(result.code, 'unsupported', input);
  }
  for (const input of ['', 'H7', 'Cxyz', 'Cmaj7junk', 'Cm7b55']) {
    const result = parseChord(input);
    assert.equal(result.ok, false, input);
    if (!result.ok) assert.equal(result.code, 'invalid-format', input);
  }
  assert.equal(requireChord('Cdim').type, 'diminished');
  assert.equal(requireChord('Cm7b5').type, 'halfDiminished7');
  assert.equal(requireChord('Cmaj7').type, 'major7');
  assert.throws(() => buildChord({ rootPitchClass: 2, rootSpelling: 'C', type: 'major' }), RangeError);
});
