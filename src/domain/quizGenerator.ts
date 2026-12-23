import { allChords, buildChord, chordId } from './chordEngine.ts';
import type { ChordRef } from './chordParser.ts';
import type { ModeSelection, PracticeMode, PracticeSettings } from './practiceSettings.ts';

export type { PracticeMode } from './practiceSettings.ts';

export interface Question {
  id: string;
  mode: PracticeMode;
  chord: ChordRef;
  midiNotes: number[];
}

export interface QuizDeck {
  readonly pool: readonly ChordRef[];
  readonly remaining: readonly ChordRef[];
  readonly lastChordId: string | null;
  readonly mode: ModeSelection;
  readonly nextMixedMode: PracticeMode | null;
}

export interface QuestionDraw {
  question: Question;
  deck: QuizDeck;
}

let fallbackId = 0;

export function createPracticeId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${++fallbackId}`;
}

export function buildChordPool(settings: PracticeSettings, pendingReviewIds: ReadonlySet<string> = new Set()): ChordRef[] {
  const roots = new Set(settings.rootPitchClasses);
  const types = new Set(settings.chordTypes);
  return allChords().filter(chord => roots.has(chord.rootPitchClass) && types.has(chord.type) &&
    (settings.source !== 'review' || pendingReviewIds.has(chordId(chord))));
}

export function createQuizDeck(settings: PracticeSettings, pendingReviewIds?: ReadonlySet<string>): QuizDeck {
  return {
    pool: buildChordPool(settings, pendingReviewIds),
    remaining: [],
    lastChordId: null,
    mode: settings.mode,
    nextMixedMode: null,
  };
}

/** Keep the existing shuffle order while removing mastered items from a review session. */
export function restrictReviewDeck(deck: QuizDeck, pendingReviewIds: ReadonlySet<string>): QuizDeck {
  return {
    ...deck,
    pool: deck.pool.filter(chord => pendingReviewIds.has(chordId(chord))),
    remaining: deck.remaining.filter(chord => pendingReviewIds.has(chordId(chord))),
  };
}

function randomIndex(length: number, random: () => number): number {
  const value = random();
  if (!(value >= 0 && value < 1)) throw new RangeError('亂數必須介於 0（含）與 1（不含）之間。');
  return Math.floor(value * length);
}

function shuffleRound(deck: QuizDeck, random: () => number): ChordRef[] {
  const round = [...deck.pool];
  for (let index = round.length - 1; index > 0; index--) {
    const swap = randomIndex(index + 1, random);
    [round[index], round[swap]] = [round[swap], round[index]];
  }

  if (round.length > 1 && chordId(round[0]) === deck.lastChordId) {
    const swap = 1 + randomIndex(round.length - 1, random);
    [round[0], round[swap]] = [round[swap], round[0]];
  }
  return round;
}

export function drawQuestion(deck: QuizDeck, random: () => number = Math.random): QuestionDraw | null {
  if (deck.pool.length === 0) return null;
  const [chord, ...remaining] = deck.remaining.length ? deck.remaining : shuffleRound(deck, random);

  // Each randomized pair contains one A and one B, independently of the chord order.
  const mode = deck.mode === 'mixed'
    ? deck.nextMixedMode ?? (randomIndex(2, random) === 0 ? 'A' : 'B')
    : deck.mode;
  const nextMixedMode = deck.mode === 'mixed' && deck.nextMixedMode === null
    ? mode === 'A' ? 'B' : 'A'
    : null;

  return {
    question: {
      id: createPracticeId(),
      mode,
      chord,
      midiNotes: buildChord(chord).tones.map(tone => tone.midi),
    },
    deck: { ...deck, remaining, lastChordId: chordId(chord), nextMixedMode },
  };
}
