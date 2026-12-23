import { chordDefinitions } from './chordDefinitions.ts';
import type { ChordRef } from './chordParser.ts';
import { defaultRootSpellings, displayNote, naturalPitchClasses, noteLetters, parseRoot, toPitchClass } from './notes.ts';

export interface ChordTone {
  degree: string;
  spelling: string;
  pitchClass: number;
  midi: number;
}

export function buildChord(chord: ChordRef) {
  const root = parseRoot(chord.rootSpelling);
  if (!root || root.pitchClass !== chord.rootPitchClass) {
    throw new RangeError('根音音級與拼寫不一致');
  }

  const definition = chordDefinitions[chord.type];
  const tones: ChordTone[] = definition.semitones.map((semitone, index) => {
    const diatonicIndex = root.letterIndex + index * 2;
    const letterIndex = diatonicIndex % noteLetters.length;
    const naturalPitch = naturalPitchClasses[letterIndex] + 12 * Math.floor(diatonicIndex / noteLetters.length);
    const accidental = root.absolutePitch + semitone - naturalPitch;
    const spelling = noteLetters[letterIndex] + (accidental >= 0 ? '#'.repeat(accidental) : 'b'.repeat(-accidental));
    return {
      degree: definition.degrees[index],
      spelling: displayNote(spelling),
      pitchClass: toPitchClass(chord.rootPitchClass + semitone),
      midi: 60 + chord.rootPitchClass + semitone,
    };
  });

  return {
    chord,
    symbol: displayNote(root.spelling) + definition.suffix.replaceAll('b5', '♭5'),
    definition,
    tones,
  };
}

export function chordId(chord: ChordRef): string {
  return `${chord.rootPitchClass}:${chord.type}`;
}

export function allChords(): ChordRef[] {
  return defaultRootSpellings.flatMap((rootSpelling, rootPitchClass) =>
    Object.values(chordDefinitions).map(({ id }) => ({ rootPitchClass, rootSpelling, type: id })),
  );
}
