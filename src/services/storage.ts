import { chordDefinitions, type ChordType } from '../domain/chordDefinitions.ts';
import { parseRoot } from '../domain/notes.ts';
import type { Attempt } from '../domain/practiceSession.ts';
import { defaultPracticeSettings, questionCounts, type PracticeSettings } from '../domain/practiceSettings.ts';
import { mergeAttempts } from '../domain/practiceRecords.ts';

export const STORAGE_KEY = 'piano-chord-trainer:v1';

export interface LookupPreferences {
  showNoteNames: boolean;
  soundEnabled: boolean;
  volume: number;
}

export interface PracticeData {
  schemaVersion: 1;
  settings: PracticeSettings;
  lookup: LookupPreferences;
  attempts: Attempt[];
}

export interface StorageResult {
  data: PracticeData;
  warning: string | null;
  unsupportedVersion?: boolean;
}

type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>;

export function defaultPracticeData(): PracticeData {
  return {
    schemaVersion: 1,
    settings: defaultPracticeSettings(),
    lookup: { showNoteNames: true, soundEnabled: true, volume: 0.65 },
    attempts: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isChordType(value: unknown): value is ChordType {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(chordDefinitions, value);
}

function isPitch(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 12;
}

function volume(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1 ? value : fallback;
}

function preferences(value: unknown, defaults: LookupPreferences): LookupPreferences {
  if (!isRecord(value)) return defaults;
  return {
    showNoteNames: typeof value.showNoteNames === 'boolean' ? value.showNoteNames : defaults.showNoteNames,
    soundEnabled: typeof value.soundEnabled === 'boolean' ? value.soundEnabled : defaults.soundEnabled,
    volume: volume(value.volume, defaults.volume),
  };
}

function readSettings(value: unknown): PracticeSettings {
  const defaults = defaultPracticeSettings();
  if (!isRecord(value)) return defaults;
  return {
    ...preferences(value, defaults),
    mode: value.mode === 'A' || value.mode === 'B' || value.mode === 'mixed' ? value.mode : defaults.mode,
    rootPitchClasses: Array.isArray(value.rootPitchClasses)
      ? [...new Set(value.rootPitchClasses.filter(isPitch))] : defaults.rootPitchClasses,
    chordTypes: Array.isArray(value.chordTypes)
      ? [...new Set(value.chordTypes.filter(isChordType))] : defaults.chordTypes,
    questionCount: questionCounts.some(count => count === value.questionCount)
      ? value.questionCount as PracticeSettings['questionCount'] : defaults.questionCount,
    source: value.source === 'review' ? 'review' : 'general',
  };
}

function attemptFrom(value: unknown): Attempt | null {
  if (!isRecord(value)) return null;
  const { id, questionId, sessionId, rootPitchClass, rootSpelling, mode, type, correct, answeredAt, elapsedMs } = value;
  if (typeof id !== 'string' || !id || typeof questionId !== 'string' || !questionId ||
      typeof sessionId !== 'string' || !sessionId || !isPitch(rootPitchClass) ||
      typeof rootSpelling !== 'string' || parseRoot(rootSpelling)?.pitchClass !== rootPitchClass ||
      !isChordType(type) || (mode !== 'A' && mode !== 'B') || typeof correct !== 'boolean' ||
      typeof answeredAt !== 'string' || !Number.isFinite(Date.parse(answeredAt)) ||
      typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  return { id, questionId, sessionId, rootPitchClass, rootSpelling, mode, type, correct, answeredAt, elapsedMs };
}

export function decodePracticeData(raw: string | null): StorageResult {
  const defaults = defaultPracticeData();
  if (raw === null) return { data: defaults, warning: null };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) throw new Error('Invalid stored data');
    if (parsed.schemaVersion !== 1) {
      const unsupportedVersion = typeof parsed.schemaVersion === 'number' && parsed.schemaVersion !== 1;
      return { data: defaults, warning: '本機紀錄格式無法讀取，已載入預設設定。', unsupportedVersion };
    }
    const attempts = Array.isArray(parsed.attempts)
      ? parsed.attempts.map(attemptFrom).filter((attempt): attempt is Attempt => attempt !== null)
      : [];
    const warning = !Array.isArray(parsed.attempts) || attempts.length !== parsed.attempts.length
      ? '部分本機紀錄無法讀取，已保留可用資料。' : null;
    return {
      data: {
        schemaVersion: 1,
        settings: readSettings(parsed.settings),
        lookup: preferences(parsed.lookup, defaults.lookup),
        attempts: mergeAttempts(attempts),
      }, warning,
    };
  } catch {
    return { data: defaults, warning: '本機紀錄已毀損，已載入預設設定。' };
  }
}

export function loadPracticeData(storage?: StorageAccess): StorageResult {
  try {
    return decodePracticeData((storage ?? globalThis.localStorage).getItem(STORAGE_KEY));
  } catch {
    return { data: defaultPracticeData(), warning: '無法讀取本機儲存，目前仍可查詢與練習。' };
  }
}

export function savePracticeData(data: PracticeData, storage?: StorageAccess): string | null {
  try {
    (storage ?? globalThis.localStorage).setItem(STORAGE_KEY, JSON.stringify(data));
    return null;
  } catch {
    return '無法寫入本機儲存，本次變更暫留於頁面，重新載入可能遺失。';
  }
}
