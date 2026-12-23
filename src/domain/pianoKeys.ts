import { naturalPitchClasses, noteLetters, toPitchClass } from './notes.ts';

export interface PianoKey {
  midi: number;
  octave: number;
  kind: 'white' | 'black';
  names: readonly string[];
  /** Horizontal position and width in white-key units. */
  left: number;
  width: number;
}

export const WHITE_KEY_COUNT = 14;
const BLACK_KEY_WIDTH = 0.62;

function buildPianoKeys(): PianoKey[] {
  let whiteIndex = 0;
  return Array.from({ length: 24 }, (_, index) => {
    const midi = 60 + index;
    const octave = Math.floor(midi / 12) - 1;
    const pitch = toPitchClass(midi);
    const naturalIndex = naturalPitchClasses.findIndex(value => value === pitch);

    if (naturalIndex >= 0) {
      return {
        midi, octave, kind: 'white', names: [noteLetters[naturalIndex]],
        left: whiteIndex++, width: 1,
      };
    }

    const nextNatural = naturalPitchClasses.findIndex(value => value > pitch);
    return {
      midi, octave, kind: 'black',
      names: [noteLetters[nextNatural - 1] + '♯', noteLetters[nextNatural] + '♭'],
      left: whiteIndex - BLACK_KEY_WIDTH / 2,
      width: BLACK_KEY_WIDTH,
    };
  });
}

export const pianoKeys: readonly PianoKey[] = buildPianoKeys();
