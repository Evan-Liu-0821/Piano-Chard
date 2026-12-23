export const noteLetters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
export type NoteLetter = typeof noteLetters[number];
export const naturalPitchClasses = [0, 2, 4, 5, 7, 9, 11] as const;

export const defaultRootSpellings = [
  'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
] as const;

export function toPitchClass(value: number): number {
  return ((value % 12) + 12) % 12;
}

export function normalizeAccidentals(value: string): string {
  return value.replaceAll('♯', '#').replaceAll('♭', 'b')
    .replaceAll('𝄪', '##').replaceAll('𝄫', 'bb');
}

export function displayNote(value: string): string {
  return value.replaceAll('##', '𝄪').replaceAll('bb', '𝄫')
    .replaceAll('#', '♯').replaceAll('b', '♭');
}

export function parseRoot(spelling: string) {
  const match = /^([A-Ga-g])([#b]?)$/.exec(normalizeAccidentals(spelling));
  if (!match) return null;

  const letter = match[1].toUpperCase() as NoteLetter;
  const letterIndex = noteLetters.indexOf(letter);
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
  const absolutePitch = naturalPitchClasses[letterIndex] + accidental;
  return {
    spelling: letter + match[2],
    letterIndex,
    absolutePitch,
    pitchClass: toPitchClass(absolutePitch),
  };
}
