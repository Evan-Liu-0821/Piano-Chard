import { chordId } from './chordEngine.ts';
import type { ChordRef } from './chordParser.ts';
import type { ChordType } from './chordDefinitions.ts';
import type { Attempt } from './practiceSession.ts';
import type { PracticeMode } from './practiceSettings.ts';

export interface ReviewRecord extends ChordRef {
  id: string;
  errorCount: number;
  correctStreak: number;
  mastered: boolean;
  lastWrongAt: string;
  lastAnsweredAt: string;
}

export function mergeAttempts(...groups: readonly (readonly Attempt[])[]): Attempt[] {
  const unique = new Map<string, Attempt>();
  for (const group of groups) {
    for (const attempt of group) {
      if (!unique.has(attempt.id)) unique.set(attempt.id, attempt);
    }
  }
  return [...unique.values()].sort((a, b) => Date.parse(a.answeredAt) - Date.parse(b.answeredAt));
}

export function buildReviewRecords(attempts: readonly Attempt[]): ReviewRecord[] {
  const records = new Map<string, ReviewRecord>();
  for (const attempt of mergeAttempts(attempts)) {
    const id = chordId(attempt);
    const previous = records.get(id);
    if (!attempt.correct) {
      records.set(id, {
        id, rootPitchClass: attempt.rootPitchClass, rootSpelling: attempt.rootSpelling, type: attempt.type,
        errorCount: (previous?.errorCount ?? 0) + 1, correctStreak: 0, mastered: false,
        lastWrongAt: attempt.answeredAt, lastAnsweredAt: attempt.answeredAt,
      });
    } else if (previous) {
      const correctStreak = Math.min(2, previous.correctStreak + 1);
      records.set(id, { ...previous, correctStreak, mastered: correctStreak === 2, lastAnsweredAt: attempt.answeredAt });
    }
  }
  return [...records.values()].sort((a, b) =>
    Number(a.mastered) - Number(b.mastered) || Date.parse(b.lastWrongAt) - Date.parse(a.lastWrongAt));
}

export function pendingReviewIds(records: readonly ReviewRecord[]): ReadonlySet<string> {
  return new Set(records.filter(record => !record.mastered).map(record => record.id));
}

export interface AttemptFilters {
  rootPitchClass: number | 'all';
  type: ChordType | 'all';
  mode: PracticeMode | 'all';
}

export function filterAttempts(attempts: readonly Attempt[], filters: AttemptFilters): Attempt[] {
  return attempts.filter(attempt =>
    (filters.rootPitchClass === 'all' || attempt.rootPitchClass === filters.rootPitchClass) &&
    (filters.type === 'all' || attempt.type === filters.type) &&
    (filters.mode === 'all' || attempt.mode === filters.mode));
}
