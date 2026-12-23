export type ChordType =
  | 'major' | 'minor' | 'augmented' | 'diminished'
  | 'major7' | 'minor7' | 'dominant7' | 'halfDiminished7';

export interface ChordDefinition {
  id: ChordType;
  suffix: string;
  nameZh: string;
  degrees: readonly string[];
  semitones: readonly number[];
  aliases: readonly string[];
}

export const chordDefinitions: Readonly<Record<ChordType, ChordDefinition>> = {
  major: { id: 'major', suffix: '', nameZh: '大三和弦', degrees: ['1', '3', '5'], semitones: [0, 4, 7], aliases: ['maj', 'M'] },
  minor: { id: 'minor', suffix: 'm', nameZh: '小三和弦', degrees: ['1', '♭3', '5'], semitones: [0, 3, 7], aliases: ['min', '-'] },
  augmented: { id: 'augmented', suffix: 'aug', nameZh: '增三和弦', degrees: ['1', '3', '♯5'], semitones: [0, 4, 8], aliases: ['+'] },
  diminished: { id: 'diminished', suffix: 'dim', nameZh: '減三和弦', degrees: ['1', '♭3', '♭5'], semitones: [0, 3, 6], aliases: ['°', 'o'] },
  major7: { id: 'major7', suffix: 'maj7', nameZh: '大七和弦', degrees: ['1', '3', '5', '7'], semitones: [0, 4, 7, 11], aliases: ['M7', 'Δ7'] },
  minor7: { id: 'minor7', suffix: 'm7', nameZh: '小七和弦', degrees: ['1', '♭3', '5', '♭7'], semitones: [0, 3, 7, 10], aliases: ['min7', '-7'] },
  dominant7: { id: 'dominant7', suffix: '7', nameZh: '屬七和弦', degrees: ['1', '3', '5', '♭7'], semitones: [0, 4, 7, 10], aliases: ['dom7'] },
  halfDiminished7: { id: 'halfDiminished7', suffix: 'm7b5', nameZh: '半減七和弦', degrees: ['1', '♭3', '♭5', '♭7'], semitones: [0, 3, 6, 10], aliases: ['m7♭5', 'ø', 'ø7'] },
};
