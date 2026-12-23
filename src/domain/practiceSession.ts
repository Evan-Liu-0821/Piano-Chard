import { evaluateKeyAnswer, evaluateNameAnswer, type KeyAnswer, type NameAnswer } from './answerEvaluator.ts';
import type { ChordType } from './chordDefinitions.ts';
import { createPracticeId, createQuizDeck, drawQuestion, type Question, type QuestionDraw, type QuizDeck } from './quizGenerator.ts';
import type { PracticeMode, PracticeSettings } from './practiceSettings.ts';

export interface Attempt {
  id: string;
  sessionId: string;
  questionId: string;
  mode: PracticeMode;
  rootPitchClass: number;
  rootSpelling: string;
  type: ChordType;
  correct: boolean;
  answeredAt: string;
  elapsedMs: number;
}

export type PracticeFeedback =
  | (KeyAnswer & { mode: 'A' })
  | (Exclude<NameAnswer, { status: 'invalid' }> & { mode: 'B'; correct: boolean });

export interface PracticeSession {
  sessionId: string;
  settings: PracticeSettings;
  deck: QuizDeck;
  question: Question | null;
  selected: number[];
  input: string;
  error: string | null;
  feedback: PracticeFeedback | null;
  startedAt: number;
  attempts: Attempt[];
}

type QuestionAction = { questionId: string };

export type PracticeAction =
  | { type: 'start'; session: PracticeSession }
  | ({ type: 'next'; draw: QuestionDraw; now: number } & QuestionAction)
  | { type: 'finish'; sessionId: string }
  | { type: 'settings' }
  | ({ type: 'toggle'; midi: number } & QuestionAction)
  | ({ type: 'input'; value: string } & QuestionAction)
  | ({ type: 'reset' } & QuestionAction)
  | ({ type: 'confirm'; now: number } & QuestionAction);

export function createPracticeSession(settings: PracticeSettings, now: number, random: () => number = Math.random, pendingReviewIds?: ReadonlySet<string>): PracticeSession | null {
  const snapshot: PracticeSettings = {
    ...settings,
    rootPitchClasses: [...new Set(settings.rootPitchClasses)],
    chordTypes: [...new Set(settings.chordTypes)],
  };
  const draw = drawQuestion(createQuizDeck(snapshot, pendingReviewIds), random);
  if (!draw) return null;

  return {
    sessionId: createPracticeId(),
    settings: snapshot,
    deck: draw.deck,
    question: draw.question,
    selected: [],
    input: '',
    error: null,
    feedback: null,
    startedAt: now,
    attempts: [],
  };
}

export function hasReachedTarget(session: PracticeSession): boolean {
  return session.settings.questionCount !== 'unlimited' && session.attempts.length >= session.settings.questionCount;
}

export function summarizeAttempts(attempts: readonly Attempt[]) {
  const completed = attempts.length;
  const wrongAttempts = attempts.filter(attempt => !attempt.correct);
  const correct = completed - wrongAttempts.length;
  return {
    completed,
    correct,
    incorrect: wrongAttempts.length,
    accuracy: completed === 0 ? null : correct / completed * 100,
    wrongAttempts,
  };
}

function startQuestion(state: PracticeSession, draw: QuestionDraw, now: number): PracticeSession {
  return {
    ...state,
    deck: draw.deck,
    question: draw.question,
    startedAt: now,
    selected: [],
    input: '',
    error: null,
    feedback: null,
  };
}

export function practiceReducer(state: PracticeSession | null, action: PracticeAction): PracticeSession | null {
  if (action.type === 'start') return state?.question ? state : action.session;
  if (!state) return state;
  if (action.type === 'settings') return state.question ? state : null;
  if (action.type === 'finish') {
    if (!state.question || state.sessionId !== action.sessionId) return state;
    return { ...state, question: null, selected: [], input: '', error: null, feedback: null };
  }

  const question = state.question;
  if (!question || question.id !== action.questionId) return state;
  if (action.type === 'next') {
    return state.feedback && !hasReachedTarget(state) ? startQuestion(state, action.draw, action.now) : state;
  }
  if (state.feedback || hasReachedTarget(state)) return state;

  switch (action.type) {
    case 'toggle':
      if (question.mode !== 'A') return state;
      return {
        ...state,
        selected: state.selected.includes(action.midi)
          ? state.selected.filter(midi => midi !== action.midi)
          : [...state.selected, action.midi],
      };
    case 'input':
      return question.mode === 'B' ? { ...state, input: action.value, error: null } : state;
    case 'reset':
      return { ...state, selected: [], input: '', error: null };
    case 'confirm': {
      let feedback: PracticeFeedback;
      if (question.mode === 'A') {
        feedback = { mode: 'A', ...evaluateKeyAnswer(question, state.selected) };
      } else {
        const result = evaluateNameAnswer(question, state.input);
        if (result.status === 'invalid') return { ...state, error: result.message };
        feedback = { mode: 'B', ...result, correct: result.status === 'correct' };
      }

      const attempt: Attempt = {
        id: question.id + ':attempt',
        sessionId: state.sessionId,
        questionId: question.id,
        mode: question.mode,
        ...question.chord,
        correct: feedback.correct,
        answeredAt: new Date(action.now).toISOString(),
        elapsedMs: Math.max(0, action.now - state.startedAt),
      };
      return { ...state, feedback, error: null, attempts: [...state.attempts, attempt] };
    }
  }
}
