import assert from 'node:assert/strict';
import test from 'node:test';
import { allChords, buildChord } from '../../src/domain/chordEngine.ts';
import { parseChord } from '../../src/domain/chordParser.ts';
import { evaluateKeyAnswer, evaluateNameAnswer } from '../../src/domain/answerEvaluator.ts';
import { drawQuestion, type Question } from '../../src/domain/quizGenerator.ts';
import { defaultPracticeSettings } from '../../src/domain/practiceSettings.ts';
import { createPracticeSession, practiceReducer, type PracticeSession } from '../../src/domain/practiceSession.ts';

function question(symbol: string, mode: Question['mode']): Question {
  const parsed = parseChord(symbol);
  if (!parsed.ok) assert.fail(symbol);
  return {
    id: 'question-' + symbol + '-' + mode,
    mode,
    chord: parsed.chord,
    midiNotes: buildChord(parsed.chord).tones.map(tone => tone.midi),
  };
}

test('T08 其他八度、選取順序與轉位均接受相同音級集合', () => {
  const c = question('C', 'A');
  for (const notes of [[60, 64, 67], [79, 72, 76], [67, 72, 76]]) {
    const answer = evaluateKeyAnswer(c, notes);
    assert.equal(answer.correct, true);
    assert.equal(answer.correctMidi.length, 3);
    assert.equal(answer.missingTones.length, 0);
  }
});

test('T08 三和弦選錯、少選、多選及完全沒選均判錯', () => {
  const c = question('C', 'A');
  const wrong = evaluateKeyAnswer(c, [60, 63, 67]);
  assert.equal(wrong.correct, false);
  assert.deepEqual(wrong.correctMidi, [60, 67]);
  assert.deepEqual(wrong.wrongMidi, [63]);
  assert.deepEqual(wrong.missingTones.map(tone => tone.spelling), ['E']);
  assert.deepEqual(evaluateKeyAnswer(c, [60, 64]).missingTones.map(tone => tone.spelling), ['G']);
  assert.equal(evaluateKeyAnswer(c, [60, 64, 67, 71]).correct, false);
  assert.equal(evaluateKeyAnswer(c, []).missingTones.length, 3);
});

test('T08 不接受重複音級，即使按鍵數正確或所有答案音皆有選取', () => {
  const c = question('C', 'A');
  const duplicate = evaluateKeyAnswer(c, [72, 60, 67]);
  assert.equal(duplicate.correct, false);
  assert.deepEqual(duplicate.duplicateMidi, [72]);
  assert.deepEqual(duplicate.missingTones.map(tone => tone.spelling), ['E']);
  assert.equal(evaluateKeyAnswer(c, [60, 64, 67, 72]).correct, false);
});

test('T08 七和弦及半減七和弦需要四個不同音級', () => {
  const c = question('Cm7b5', 'A');
  assert.equal(evaluateKeyAnswer(c, [82, 66, 75, 72]).correct, true);
  assert.equal(evaluateKeyAnswer(c, [60, 63, 67, 70]).correct, false);
  assert.equal(evaluateKeyAnswer(c, [60, 63, 66]).correct, false);
});

test('T09 別名、等音、保留 M/m、錯根音與錯類型', () => {
  const q = question('F#maj7', 'B');
  assert.equal(evaluateNameAnswer(q, ' g♭ M7 ').status, 'correct');
  assert.equal(evaluateNameAnswer(q, 'GbΔ7').status, 'correct');
  const minor = evaluateNameAnswer(q, 'F#m7');
  assert.equal(minor.status, 'incorrect');
  if (minor.status === 'incorrect') {
    assert.equal(minor.rootCorrect, true);
    assert.equal(minor.typeCorrect, false);
  }
  assert.equal(evaluateNameAnswer(q, 'Fmaj7').status, 'incorrect');
  assert.equal(evaluateNameAnswer(question('Cm7b5', 'B'), 'Cø7').status, 'correct');
});

test('T09 增三和弦依最低音判定根音，接受等音但拒絕對稱的另一個根音', () => {
  const c = question('Caug', 'B');
  for (const input of ['C+', 'B#aug', 'B♯+']) {
    assert.equal(evaluateNameAnswer(c, input).status, 'correct');
  }
  for (const input of ['Eaug', 'Abaug']) {
    const answer = evaluateNameAnswer(c, input);
    assert.equal(answer.status, 'incorrect');
    if (answer.status === 'incorrect') {
      assert.equal(answer.rootCorrect, false);
      assert.equal(answer.typeCorrect, true);
    }
  }
});

test('T09 無效輸入與未支援和弦不視為錯答', () => {
  const q = question('Cdim', 'B');
  for (const input of ['', '  ', 'H7', 'Cdim7', 'C/E']) {
    assert.equal(evaluateNameAnswer(q, input).status, 'invalid', input);
  }
  assert.equal(evaluateNameAnswer(q, 'Co').status, 'correct');
});

test('T08/T09 全部 96 組和弦在兩種題型皆可正確判定', () => {
  for (const chord of allChords()) {
    const built = buildChord(chord);
    const notes = built.tones.map(tone => tone.midi);
    const q = question(built.symbol, 'A');
    assert.equal(evaluateKeyAnswer(q, notes).correct, true, built.symbol);
    assert.equal(evaluateNameAnswer(question(built.symbol, 'B'), built.symbol).status, 'correct', built.symbol);
  }
});

function requireSession(session: PracticeSession | null): PracticeSession {
  assert.ok(session);
  return session;
}

test('練習狀態：重置、離開未確認不計數，首次確認鎖定，下一題保留紀錄', () => {
  const q = question('C', 'A');
  let state = requireSession(createPracticeSession({
    ...defaultPracticeSettings(), mode: q.mode, rootPitchClasses: [0], chordTypes: [q.chord.type],
  }, 100, () => 0));
  assert.ok(state.question);
  q.id = state.question.id;
  const toggle = (midi: number) => ({ type: 'toggle' as const, questionId: q.id, midi });
  state = requireSession(practiceReducer(state, toggle(60)));
  state = requireSession(practiceReducer(state, toggle(60)));
  assert.deepEqual(state.selected, []);
  state = requireSession(practiceReducer(state, toggle(63)));
  state = requireSession(practiceReducer(state, { type: 'reset', questionId: q.id }));
  assert.deepEqual(state.selected, []);
  assert.equal(state.attempts.length, 0);
  state = requireSession(practiceReducer(state, toggle(60)));
  state = requireSession(practiceReducer(state, { type: 'confirm', questionId: q.id, now: 400 }));
  assert.equal(state.feedback?.correct, false);
  assert.equal(state.attempts.length, 1);
  assert.equal(state.attempts[0].elapsedMs, 300);
  assert.equal(practiceReducer(state, { type: 'confirm', questionId: q.id, now: 500 }), state);
  assert.equal(practiceReducer(state, toggle(64)), state);
  assert.equal(practiceReducer(state, { type: 'reset', questionId: q.id }), state);
  const draw = drawQuestion(state.deck, () => 0);
  assert.ok(draw);
  state = requireSession(practiceReducer(state, { type: 'next', questionId: q.id, draw, now: 600 }));
  assert.equal(state.question?.id, draw.question.id);
  assert.equal(state.feedback, null);
  assert.equal(state.attempts.length, 1);
  assert.equal(practiceReducer(state, { type: 'confirm', questionId: q.id, now: 700 }), state);
  state = requireSession(practiceReducer(state, { type: 'finish', sessionId: state.sessionId }));
  assert.equal(state.question, null);
  assert.equal(state.attempts.length, 1);
});

test('練習 B 無效名稱不計數、不鎖定，修正後首次確認正確', () => {
  const q = question('Caug', 'B');
  let state = requireSession(createPracticeSession({
    ...defaultPracticeSettings(), mode: q.mode, rootPitchClasses: [0], chordTypes: [q.chord.type],
  }, 100, () => 0));
  assert.ok(state.question);
  q.id = state.question.id;
  const input = (value: string) => ({ type: 'input' as const, value, questionId: q.id });
  state = requireSession(practiceReducer(state, input('Cdim7')));
  state = requireSession(practiceReducer(state, { type: 'confirm', questionId: q.id, now: 200 }));
  assert.ok(state.error);
  assert.equal(state.feedback, null);
  assert.equal(state.attempts.length, 0);
  state = requireSession(practiceReducer(state, input('B#aug')));
  assert.equal(state.error, null);
  state = requireSession(practiceReducer(state, { type: 'confirm', questionId: q.id, now: 300 }));
  assert.equal(state.feedback?.correct, true);
  assert.equal(state.attempts.length, 1);
  assert.equal(practiceReducer(state, input('Eaug')), state);
});
