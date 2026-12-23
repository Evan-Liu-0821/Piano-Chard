import assert from 'node:assert/strict';
import test from 'node:test';
import { chordDefinitions } from '../../src/domain/chordDefinitions.ts';
import { chordId } from '../../src/domain/chordEngine.ts';
import { defaultPracticeSettings, rootPresets, type PracticeSettings } from '../../src/domain/practiceSettings.ts';
import { buildChordPool, createQuizDeck, drawQuestion, type QuizDeck } from '../../src/domain/quizGenerator.ts';
import { createPracticeSession, hasReachedTarget, practiceReducer, summarizeAttempts, type PracticeSession } from '../../src/domain/practiceSession.ts';

const allTypes = Object.values(chordDefinitions).map(definition => definition.id);

function settings(overrides: Partial<PracticeSettings> = {}): PracticeSettings {
  return { ...defaultPracticeSettings(), ...overrides };
}

function take(deck: QuizDeck, random: () => number = () => 0) {
  const draw = drawQuestion(deck, random);
  assert.ok(draw);
  return draw;
}

function active(value: PracticeSession | null): PracticeSession {
  assert.ok(value);
  return value;
}

test('T10 預設設定、自然音題庫與所有 96 組題庫', () => {
  const defaults = defaultPracticeSettings();
  assert.equal(defaults.mode, 'mixed');
  assert.equal(defaults.questionCount, 20);
  assert.equal(defaults.showNoteNames, false);
  assert.deepEqual(defaults.rootPitchClasses, [0, 2, 4, 5, 7, 9, 11]);
  assert.deepEqual(defaults.chordTypes, ['major', 'minor']);
  assert.equal(buildChordPool(defaults).length, 14);
  const all = buildChordPool(settings({ rootPitchClasses: rootPresets.all, chordTypes: allTypes }));
  assert.equal(all.length, 96);
  assert.equal(new Set(all.map(chordId)).size, 96);
});

test('T10 自訂題庫與等音音級去重、空題庫不可開始', () => {
  const custom = settings({ rootPitchClasses: [1, 1, 10], chordTypes: ['augmented', 'halfDiminished7', 'augmented'] });
  assert.deepEqual(buildChordPool(custom).map(chordId), [
    '1:augmented', '1:halfDiminished7', '10:augmented', '10:halfDiminished7',
  ]);
  for (const empty of [settings({ rootPitchClasses: [] }), settings({ chordTypes: [] })]) {
    assert.equal(buildChordPool(empty).length, 0);
    assert.equal(drawQuestion(createQuizDeck(empty)), null);
    assert.equal(createPracticeSession(empty, 0), null);
  }
});

test('T10 完整洗牌輪次不遺漏、不重複，輪次交界不相鄰重複', () => {
  let deck = createQuizDeck(settings({ rootPitchClasses: [0, 2, 4], chordTypes: ['major', 'minor'], mode: 'A' }));
  const expected = deck.pool.map(chordId).sort();
  const ids = new Set<string>();
  let last = '';
  for (let round = 0; round < 5; round++) {
    const seen: string[] = [];
    for (let index = 0; index < deck.pool.length; index++) {
      const draw = take(deck, () => round % 2 === 0 ? 0.9999 : 0);
      const id = chordId(draw.question.chord);
      assert.notEqual(id, last);
      assert.equal(draw.question.mode, 'A');
      assert.ok(draw.question.midiNotes.every(midi => midi >= 60 && midi <= 83));
      ids.add(draw.question.id);
      seen.push(id);
      last = id;
      deck = draw.deck;
    }
    assert.deepEqual(seen.sort(), expected);
    assert.equal(deck.remaining.length, 0);
  }
  assert.equal(ids.size, 30);
});

test('T10 即使新輪首題等於上一題也會交換，單組題庫允許重複', () => {
  const original = createQuizDeck(settings({ rootPitchClasses: [0], chordTypes: ['major', 'minor'], mode: 'B' }));
  const deck = { ...original, lastChordId: chordId(original.pool[0]) };
  const draw = take(deck, () => 0.9999);
  assert.notEqual(chordId(draw.question.chord), deck.lastChordId);
  assert.equal(draw.question.mode, 'B');
  assert.equal(original.remaining.length, 0);

  let single = createQuizDeck(settings({ rootPitchClasses: [0], chordTypes: ['major'], mode: 'mixed' }));
  let previousId = '';
  for (let i = 0; i < 6; i++) {
    const result = take(single);
    assert.equal(chordId(result.question.chord), '0:major');
    assert.notEqual(result.question.id, previousId);
    assert.equal(result.question.mode, i % 2 === 0 ? 'A' : 'B');
    previousId = result.question.id;
    single = result.deck;
  }
});

test('T10 混合模式每輪合理分布，連續作答的 A/B 題數差至多一題', () => {
  let deck = createQuizDeck(settings({ rootPitchClasses: [0, 2, 4], chordTypes: ['major'], mode: 'mixed' }));
  let countA = 0;
  let countB = 0;
  for (let round = 0; round < 7; round++) {
    let roundA = 0;
    let roundB = 0;
    const roundIds = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const draw = take(deck, () => round % 2 === 0 ? 0.1 : 0.9);
      deck = draw.deck;
      roundIds.add(chordId(draw.question.chord));
      if (draw.question.mode === 'A') { roundA++; countA++; }
      else { roundB++; countB++; }
      assert.ok(Math.abs(countA - countB) <= 1);
    }
    assert.equal(roundIds.size, 3);
    assert.ok(Math.abs(roundA - roundB) <= 1);
  }
});

for (const questionCount of [10, 20, 50] as const) {
  test(`T10 ${questionCount} 題達上限後不可再出下一題，確認重複不計數`, () => {
    let session = active(createPracticeSession(settings({
      mode: 'B', rootPitchClasses: [0], chordTypes: ['major'], questionCount,
    }), 0));
    for (let index = 0; index < questionCount; index++) {
      assert.ok(session.question);
      const questionId = session.question.id;
      assert.equal(hasReachedTarget(session), false);
      session = active(practiceReducer(session, { type: 'input', questionId, value: 'C' }));
      session = active(practiceReducer(session, { type: 'confirm', questionId, now: index + 1 }));
      assert.equal(session.attempts.length, index + 1);
      assert.equal(practiceReducer(session, { type: 'confirm', questionId, now: index + 1 }), session);
      const draw = take(session.deck);
      const next = active(practiceReducer(session, { type: 'next', questionId, draw, now: index + 1 }));
      if (index === questionCount - 1) assert.equal(next, session);
      session = next;
    }
    assert.equal(hasReachedTarget(session), true);
    assert.equal(summarizeAttempts(session.attempts).accuracy, 100);
    session = active(practiceReducer(session, { type: 'finish', sessionId: session.sessionId }));
    assert.equal(session.question, null);
    assert.equal(session.attempts.length, questionCount);
  });
}

test('T11 不限題數手動結束、未確認不計數、結算正確並開啟新 session', () => {
  const config = settings({ mode: 'B', rootPitchClasses: [0], chordTypes: ['major'], questionCount: 'unlimited' });
  let session = active(createPracticeSession(config, 100));
  const initialSummary = summarizeAttempts(session.attempts);
  assert.equal(initialSummary.completed, 0);
  assert.equal(initialSummary.accuracy, null);
  for (const input of ['C', 'Cm', 'C']) {
    assert.ok(session.question);
    const questionId = session.question.id;
    session = active(practiceReducer(session, { type: 'input', questionId, value: 'Cdim7' }));
    const invalid = active(practiceReducer(session, { type: 'confirm', questionId, now: 200 }));
    assert.equal(invalid.attempts.length, session.attempts.length);
    session = active(practiceReducer(invalid, { type: 'reset', questionId }));
    session = active(practiceReducer(session, { type: 'input', questionId, value: input }));
    session = active(practiceReducer(session, { type: 'confirm', questionId, now: 210 }));
    assert.equal(hasReachedTarget(session), false);
    session = active(practiceReducer(session, { type: 'next', questionId, draw: take(session.deck), now: 220 }));
  }
  assert.ok(session.question);
  session = active(practiceReducer(session, { type: 'input', questionId: session.question.id, value: 'C' }));
  session = active(practiceReducer(session, { type: 'finish', sessionId: session.sessionId }));
  assert.equal(session.question, null);
  const summary = summarizeAttempts(session.attempts);
  assert.equal(summary.completed, 3);
  assert.equal(summary.correct, 2);
  assert.equal(summary.incorrect, 1);
  assert.equal(summary.accuracy, 2 / 3 * 100);
  assert.equal(summary.wrongAttempts.length, 1);

  const nextSession = active(createPracticeSession(config, 300));
  assert.notEqual(nextSession.sessionId, session.sessionId);
  assert.equal(nextSession.attempts.length, 0);
  assert.equal(practiceReducer(session, { type: 'start', session: nextSession }), nextSession);
  assert.equal(practiceReducer(nextSession, { type: 'finish', sessionId: session.sessionId }), nextSession);
});

test('T11 選定設定快照獨立於後續修改，練習開始與切換設定均防止重複與過期操作', () => {
  const roots = [0];
  const config = settings({ rootPitchClasses: roots });
  const session = active(createPracticeSession(config, 0));
  roots.push(1);
  assert.deepEqual(session.settings.rootPitchClasses, [0]);
  assert.equal(session.deck.pool.length, 2);
  const other = active(createPracticeSession(config, 1));
  assert.equal(practiceReducer(session, { type: 'start', session: other }), session);
  assert.equal(practiceReducer(session, { type: 'settings' }), session);
  const finished = active(practiceReducer(session, { type: 'finish', sessionId: session.sessionId }));
  assert.equal(summarizeAttempts(finished.attempts).accuracy, null);
  assert.equal(practiceReducer(finished, { type: 'settings' }), null);
});
