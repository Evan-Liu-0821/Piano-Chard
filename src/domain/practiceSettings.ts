import type { ChordType } from './chordDefinitions.ts';
import { naturalPitchClasses } from './notes.ts';

export type PracticeMode = 'A' | 'B';
export type ModeSelection = PracticeMode | 'mixed';
export type QuestionCount = 10 | 20 | 50 | 'unlimited';
export type PracticeSource = 'general' | 'review';
export type RootPreset = 'C' | 'white' | 'all' | 'custom';

export interface PracticeSettings {
  mode: ModeSelection;
  rootPitchClasses: readonly number[];
  chordTypes: readonly ChordType[];
  questionCount: QuestionCount;
  showNoteNames: boolean;
  soundEnabled: boolean;
  volume: number;
  source: PracticeSource;
}

export const rootPresets: Readonly<Record<Exclude<RootPreset, 'custom'>, readonly number[]>> = {
  C: [0],
  white: naturalPitchClasses,
  all: Array.from({ length: 12 }, (_, pitch) => pitch),
};

export const questionCounts: readonly QuestionCount[] = [10, 20, 50, 'unlimited'];

export const modeNames: Readonly<Record<ModeSelection, string>> = {
  A: '練習 A',
  B: '練習 B',
  mixed: 'A/B 混合',
};

export function defaultPracticeSettings(): PracticeSettings {
  return {
    mode: 'mixed',
    rootPitchClasses: [...rootPresets.white],
    chordTypes: ['major', 'minor'],
    questionCount: 20,
    showNoteNames: false,
    soundEnabled: true,
    volume: 0.65,
    source: 'general',
  };
}

export function rootPresetFor(roots: readonly number[]): RootPreset {
  for (const preset of ['C', 'white', 'all'] as const) {
    const pitches = rootPresets[preset];
    if (pitches.length === roots.length && pitches.every(pitch => roots.includes(pitch))) return preset;
  }
  return 'custom';
}
