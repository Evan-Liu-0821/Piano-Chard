import { buildChord, type ChordTone } from './chordEngine.ts';
import { parseChord, type ChordRef } from './chordParser.ts';
import { toPitchClass } from './notes.ts';
import type { Question } from './quizGenerator.ts';

export interface KeyAnswer {
  correct: boolean;
  correctMidi: number[];
  wrongMidi: number[];
  duplicateMidi: number[];
  missingTones: ChordTone[];
}

export function evaluateKeyAnswer(question: Question, selected: readonly number[]): KeyAnswer {
  const tones = buildChord(question.chord).tones;
  const expected = new Set(tones.map(tone => tone.pitchClass));
  const seen = new Set<number>();
  const correctMidi: number[] = [];
  const wrongMidi: number[] = [];
  const duplicateMidi: number[] = [];

  for (const midi of [...selected].sort((a, b) => a - b)) {
    const pitch = toPitchClass(midi);
    if (!expected.has(pitch)) wrongMidi.push(midi);
    if (seen.has(pitch)) {
      duplicateMidi.push(midi);
    } else if (expected.has(pitch)) {
      correctMidi.push(midi);
    }
    seen.add(pitch);
  }

  const missingTones = tones.filter(tone => !seen.has(tone.pitchClass));
  return {
    correct: selected.length === tones.length && wrongMidi.length === 0 &&
      duplicateMidi.length === 0 && missingTones.length === 0,
    correctMidi,
    wrongMidi,
    duplicateMidi,
    missingTones,
  };
}

export type NameAnswer =
  | { status: 'invalid'; message: string }
  | {
      status: 'correct' | 'incorrect';
      answer: ChordRef;
      rootCorrect: boolean;
      typeCorrect: boolean;
    };

export function evaluateNameAnswer(question: Question, input: string): NameAnswer {
  if (!input.trim()) return { status: 'invalid', message: '請先輸入和弦名稱。' };
  const parsed = parseChord(input);
  if (!parsed.ok) return { status: 'invalid', message: parsed.message };

  const rootCorrect = parsed.chord.rootPitchClass === toPitchClass(Math.min(...question.midiNotes));
  const typeCorrect = parsed.chord.type === question.chord.type;
  return {
    status: rootCorrect && typeCorrect ? 'correct' : 'incorrect',
    answer: parsed.chord,
    rootCorrect,
    typeCorrect,
  };
}
