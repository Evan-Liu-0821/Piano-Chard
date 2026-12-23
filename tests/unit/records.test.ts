import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReviewRecords, filterAttempts, mergeAttempts, pendingReviewIds } from '../../src/domain/practiceRecords.ts';
import { createPracticeSession, summarizeAttempts, type Attempt } from '../../src/domain/practiceSession.ts';
import { defaultPracticeSettings } from '../../src/domain/practiceSettings.ts';
import { buildChordPool, drawQuestion, restrictReviewDeck } from '../../src/domain/quizGenerator.ts';
import { decodePracticeData, defaultPracticeData, loadPracticeData, savePracticeData, STORAGE_KEY } from '../../src/services/storage.ts';

const attempt = (index: number, correct: boolean, changes: Partial<Attempt> = {}): Attempt => ({
  id: 'a' + index, questionId: 'q' + index, sessionId: 's', mode: 'A',
  rootPitchClass: 1, rootSpelling: 'C#', type: 'major', correct,
  answeredAt: new Date(index * 1000).toISOString(), elapsedMs: 1500, ...changes,
});

test('T11 依唯一 attempt ID 去重，錯題等音聚合，連續兩次正確掌握並復發', () => {
  const first = attempt(1, true);
  const wrong = attempt(2, false);
  const correct1 = attempt(3, true, { rootSpelling: 'Db', mode: 'B' });
  const correct2 = attempt(4, true);
  assert.equal(buildReviewRecords([first]).length, 0);
  const one = buildReviewRecords([wrong, correct1, correct1])[0];
  assert.equal(one.errorCount, 1);
  assert.equal(one.correctStreak, 1);
  assert.equal(one.mastered, false);
  const two = buildReviewRecords([correct2, correct1, wrong])[0];
  assert.equal(two.id, '1:major');
  assert.equal(two.mastered, true);
  assert.equal(pendingReviewIds([two]).size, 0);
  const relapse = buildReviewRecords([wrong, correct1, correct2, attempt(5, false)])[0];
  assert.equal(relapse.errorCount, 2);
  assert.equal(relapse.correctStreak, 0);
  assert.equal(relapse.mastered, false);
  assert.equal(mergeAttempts([wrong], [wrong, correct1]).length, 2);
});

test('T11 統計按根音、類型與題型交集篩選，零作答正確率安全', () => {
  const rows = [attempt(1, false), attempt(2, true, { mode: 'B' }), attempt(3, true, { type: 'minor' }),
    attempt(4, false, { rootPitchClass: 0, rootSpelling: 'C' })];
  assert.equal(summarizeAttempts(filterAttempts(rows, { rootPitchClass: 1, type: 'major', mode: 'B' })).accuracy, 100);
  assert.equal(summarizeAttempts(filterAttempts(rows, { rootPitchClass: 'all', type: 'major', mode: 'all' })).completed, 3);
  assert.equal(summarizeAttempts(filterAttempts(rows, { rootPitchClass: 11, type: 'all', mode: 'all' })).accuracy, null);
});

test('T10 錯題來源限制題庫，已掌握項目離開下一輪且一般題庫保持完整', () => {
  const general = { ...defaultPracticeSettings(), rootPitchClasses: [0, 1], chordTypes: ['major', 'minor'] as const };
  const review = { ...general, source: 'review' as const };
  const pending = new Set(['1:major', '0:minor']);
  assert.equal(buildChordPool(general, pending).length, 4);
  assert.equal(buildChordPool(review, pending).length, 2);
  assert.equal(createPracticeSession(review, 0, () => 0, new Set()), null);
  const session = createPracticeSession(review, 0, () => 0, pending);
  assert.ok(session && session.question);
  const deck = restrictReviewDeck(session.deck, new Set(['1:major']));
  assert.equal(drawQuestion(deck, () => 0)?.question.chord.rootPitchClass, 1);
  assert.equal(drawQuestion(restrictReviewDeck(deck, new Set())), null);
});

test('T12 LocalStorage 版本化資料重載保留設定、作答與衍生錯題狀態', () => {
  const memory = new Map<string, string>();
  const storage = { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => { memory.set(key, value); } };
  const data = defaultPracticeData();
  data.settings = { ...data.settings, source: 'review', mode: 'B', soundEnabled: false, volume: 0.3 };
  data.lookup.showNoteNames = false;
  data.attempts = [attempt(1, false), attempt(2, true), attempt(3, true)];
  assert.equal(savePracticeData(data, storage), null);
  assert.ok(memory.has(STORAGE_KEY));
  const result = loadPracticeData(storage);
  assert.equal(result.warning, null);
  assert.deepEqual(result.data, data);
  assert.equal(buildReviewRecords(result.data.attempts)[0].mastered, true);
  assert.equal(savePracticeData({ ...result.data, attempts: [] }, storage), null);
  assert.deepEqual(loadPracticeData(storage).data.attempts, []);
  assert.equal(loadPracticeData(storage).data.settings.mode, 'B');
});

test('T12 毀損 JSON、無效紀錄、未知版本與讀寫失敗均可降級', () => {
  assert.ok(decodePracticeData('{bad').warning);
  assert.equal(decodePracticeData('{bad').data.settings.mode, 'mixed');
  const malformed = decodePracticeData(JSON.stringify({
    schemaVersion: 1, attempts: [attempt(1, false), { ...attempt(2, true), rootSpelling: 'C' }, attempt(1, false)],
    settings: { mode: 'bad', rootPitchClasses: [0, 0, 13], chordTypes: ['major', 'bogus'], volume: 2 },
  }));
  assert.ok(malformed.warning);
  assert.equal(malformed.data.attempts.length, 1);
  assert.deepEqual(malformed.data.settings.rootPitchClasses, [0]);
  assert.deepEqual(malformed.data.settings.chordTypes, ['major']);
  assert.equal(malformed.data.settings.volume, 0.65);
  assert.equal(decodePracticeData('{"schemaVersion":2}').unsupportedVersion, true);
  const failing = { getItem() { throw Error('denied'); }, setItem() { throw Error('quota'); } };
  assert.ok(loadPracticeData(failing).warning);
  assert.ok(savePracticeData(defaultPracticeData(), failing));
});
