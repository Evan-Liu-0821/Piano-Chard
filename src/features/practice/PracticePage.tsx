import { useEffect, useRef, type Dispatch, type FormEvent } from 'react';
import { AudioControls, NoteNameToggle, usePianoAudio } from '../../components/AudioControls.tsx';
import { PianoKeyboard, chordToneMarks, type PianoKeyFeedback, type PianoKeyMark } from '../../components/PianoKeyboard.tsx';
import { buildChord } from '../../domain/chordEngine.ts';
import { drawQuestion, restrictReviewDeck, type Question } from '../../domain/quizGenerator.ts';
import { modeNames, type PracticeSettings } from '../../domain/practiceSettings.ts';
import { hasReachedTarget, summarizeAttempts, type PracticeAction, type PracticeSession } from '../../domain/practiceSession.ts';
import { PracticeReview } from './PracticeReview.tsx';

interface PracticePageProps {
  session: PracticeSession;
  question: Question;
  dispatch: Dispatch<PracticeAction>;
  pendingReviewIds: ReadonlySet<string>;
  preferences: Pick<PracticeSettings, 'showNoteNames' | 'soundEnabled' | 'volume'>;
  onPreferencesChange: (changes: Partial<Pick<PracticeSettings, 'showNoteNames' | 'soundEnabled' | 'volume'>>) => void;
}

export function PracticePage({ session, question, dispatch, pendingReviewIds, preferences, onPreferencesChange }: PracticePageProps) {
  const { showNoteNames, soundEnabled, volume } = preferences;
  const audio = usePianoAudio(soundEnabled, volume);
  const promptRef = useRef<HTMLHeadingElement>(null);
  const previousQuestionId = useRef(question.id);

  useEffect(() => {
    if (previousQuestionId.current === question.id) return;
    previousQuestionId.current = question.id;
    promptRef.current?.focus({ preventScroll: true });
    promptRef.current?.scrollIntoView({ block: 'nearest' });
  }, [question.id]);
  const { feedback, selected, input, error, attempts } = session;
  const result = buildChord(question.chord);
  const { completed, correct: correctCount, wrongAttempts } = summarizeAttempts(attempts);
  const target = session.settings.questionCount;
  const currentNumber = feedback ? completed : completed + 1;
  const reviewDeck = session.settings.source === 'review' ? restrictReviewDeck(session.deck, pendingReviewIds) : session.deck;
  const reviewComplete = session.settings.source === 'review' && reviewDeck.pool.length === 0;
  const targetReached = hasReachedTarget(session) || reviewComplete;
  const isKeyMode = question.mode === 'A';
  const isConfirmed = feedback !== null;

  const marks: PianoKeyMark[] = feedback
    ? chordToneMarks(result.tones)
    : isKeyMode
      ? []
      : question.midiNotes.map(midi => ({ midi, kind: 'question', label: '●' }));

  const keyFeedback: Record<number, PianoKeyFeedback> = {};
  if (feedback?.mode === 'A') {
    for (const midi of feedback.correctMidi) keyFeedback[midi] = 'correct';
    for (const midi of feedback.wrongMidi) keyFeedback[midi] = 'incorrect';
    for (const midi of feedback.duplicateMidi) keyFeedback[midi] = 'duplicate';
    for (const tone of feedback.missingTones) keyFeedback[tone.midi] = 'missing';
  }

  function finish() {
    audio.stop();
    dispatch({ type: 'finish', sessionId: session.sessionId });
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    audio.stop();
    event.preventDefault();
    dispatch({ type: 'confirm', questionId: question.id, now: Date.now() });
  }

  function next() {
    audio.stop();
    if (targetReached) {
      finish();
      return;
    }
    const draw = drawQuestion(reviewDeck);
    if (draw) dispatch({ type: 'next', questionId: question.id, draw, now: Date.now() });
  }

  return (
    <main className="workspace practice-workspace">
      <div className="page-heading practice-heading">
        <div>
          <h1>和弦練習</h1>
          <p>返回和弦查詢時會結束本次練習，未確認題目不計入。</p>
        </div>
        <div className="session-progress" aria-label="本次練習進度" aria-live="polite">
          <span>已答 <strong data-testid="practice-completed">{completed}</strong></span>
          <span>答對 <strong data-testid="practice-correct">{correctCount}</strong></span>
          <span>答錯 <strong data-testid="practice-incorrect">{wrongAttempts.length}</strong></span>
        </div>
      </div>

      <section className="panel practice-round-bar" aria-label="本次題型與進度">
        <div className="current-mode">
          <span className="mode-letter" aria-hidden="true">{question.mode}</span>
          <div>
            <strong>{modeNames[question.mode]}</strong>
            <small>{isKeyMode ? '看名稱選鍵位' : '看鍵位輸入名稱'}{session.settings.mode === 'mixed' ? ' · 混合題型' : ''}{session.settings.source === 'review' ? ' · 錯題複習' : ''}</small>
          </div>
        </div>
        <div className="round-progress">
          <p data-testid="current-question">第 {currentNumber}{target === 'unlimited' ? '' : ' / ' + target} 題</p>
          {target === 'unlimited'
            ? <small>不限題數</small>
            : <progress max={target} value={completed} aria-label="已完成題數" />}
        </div>
        <button type="button" className="secondary-button finish-practice-button" onClick={finish}>結束練習</button>
      </section>

      <section className="panel practice-prompt" aria-labelledby="prompt-title">
        <div>
          <h2 id="prompt-title" ref={promptRef} tabIndex={-1}>{isKeyMode ? '請選出和弦組成音' : '請辨識標示的和弦'}</h2>
          <p className="prompt-description">{isKeyMode
            ? `點選 ${result.tones.length} 個不同音級的琴鍵，任何八度皆可。`
            : '以最低的琴鍵音高為根音，輸入和弦名稱。'}</p>
        </div>
        {isKeyMode && <p data-testid="practice-symbol" className="practice-symbol">{result.symbol}</p>}
        {!isKeyMode && <span className="question-tag">原位鍵位</span>}
      </section>

      {feedback && (
        <div className={`feedback-banner feedback-banner--${feedback.correct ? 'correct' : 'incorrect'}`} role="status">
          <span className="feedback-badge" aria-hidden="true">{feedback.correct ? '✓' : '×'}</span>
          <span><strong>{feedback.correct ? '答對了！' : '答錯了'}</strong>
            <small>{feedback.correct ? '已完成此題，查看下方答案解析。' : '查看琴鍵標示與下方解析，確認組成音或根音與類型。'}</small>
          </span>
        </div>
      )}

      <section className="panel keyboard-panel practice-keyboard" aria-labelledby="practice-keyboard-title">
        <div className="keyboard-heading">
          <div>
            <h2 id="practice-keyboard-title">鋼琴鍵位</h2>
            <p className="keyboard-range">C4–B5 · 兩個八度</p>
          </div>
          <NoteNameToggle checked={showNoteNames} onChange={value => onPreferencesChange({ showNoteNames: value })} />
        </div>
        <div className="keyboard-legend" aria-label="鍵位標示說明">
          {isConfirmed ? (
            <>
              <span><i className="legend-swatch legend-root" aria-hidden="true">根</i>原位根音</span>
              <span><i className="legend-swatch legend-tone" aria-hidden="true">3</i>原位和弦音</span>
              {isKeyMode && <>
                <span><i className="legend-swatch legend-correct" aria-hidden="true">✓</i>選音正確</span>
                <span><i className="legend-swatch legend-incorrect" aria-hidden="true">×</i>錯選</span>
                <span><i className="legend-swatch legend-duplicate" aria-hidden="true">重</i>重複音級</span>
                <span><i className="legend-swatch legend-missing" aria-hidden="true">漏</i>漏選</span>
              </>}
            </>
          ) : isKeyMode ? (
            <span><i className="legend-swatch legend-selected" aria-hidden="true">✓</i>已選音</span>
          ) : (
            <span><i className="legend-swatch legend-question" aria-hidden="true">●</i>題目音</span>
          )}
        </div>

        <PianoKeyboard
          key={question.id}
          marks={marks}
          selected={isKeyMode ? selected : []}
          feedback={keyFeedback}
          showNoteNames={showNoteNames}
          onToggleKey={isKeyMode && !isConfirmed
            ? midi => { audio.play([midi], 'single'); dispatch({ type: 'toggle', questionId: question.id, midi }); }
            : undefined}
        />

        <AudioControls enabled={soundEnabled} volume={volume} onEnabledChange={value => onPreferencesChange({ soundEnabled: value })}
          onVolumeChange={value => onPreferencesChange({ volume: value })} notes={isKeyMode && !isConfirmed ? selected : question.midiNotes} audio={audio} />
        {isKeyMode && !isConfirmed && <p className="audio-note">播放目前選取的音。</p>}
        <p className="practice-scroll-hint scroll-hint">左右滑動可查看完整琴鍵。</p>
        <form className="practice-answer" onSubmit={confirm}>
          {isKeyMode ? (
            <div className="practice-selection">
              <span className="selected-count" aria-live="polite">已選 <strong>{selected.length}</strong> / {result.tones.length} 鍵</span>
              <p>{isConfirmed ? '作答已鎖定。' : '再點一次琴鍵可取消選取。'}</p>
            </div>
          ) : (
            <div className="practice-name-input">
              <label className="field-label" htmlFor="practice-answer">你的和弦名稱</label>
              <div className={`search-field${error ? ' search-field--invalid' : ''}`}>
                <input
                  id="practice-answer"
                  type="text"
                  value={input}
                  placeholder="例如 Cmaj7"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={isConfirmed}
                  aria-invalid={Boolean(error)}
                  aria-describedby="practice-input-feedback"
                  onChange={event => dispatch({ type: 'input', questionId: question.id, value: event.target.value })}
                />
              </div>
              <p id="practice-input-feedback" className={error ? 'input-feedback error' : 'input-feedback'} aria-live="polite">
                {error ?? (isConfirmed ? '作答已鎖定。' : '支援 #、b、♯、♭ 與和弦別名。')}
              </p>
            </div>
          )}
          {!isConfirmed && <div className="practice-answer-actions">
            <button className="secondary-button" type="button"
              onClick={() => { audio.stop(); dispatch({ type: 'reset', questionId: question.id }); }}
              disabled={isKeyMode ? selected.length === 0 : !input && !error}>
              重置作答
            </button>
            <button className="primary-button" type="submit">確認答案</button>
          </div>}
        </form>
      </section>

      {feedback && (
        <PracticeReview result={result} feedback={feedback} input={input} selectedCount={selected.length} onNext={next} targetReached={targetReached} />
      )}

      {wrongAttempts.length > 0 && (
        <details className="panel session-mistakes">
          <summary>本次錯題（{wrongAttempts.length}）</summary>
          <ul>
            {wrongAttempts.map(attempt => (
              <li key={attempt.id}>
                <span>{buildChord(attempt).symbol}</span>
                <small>練習 {attempt.mode}</small>
              </li>
            ))}
          </ul>
        </details>
      )}
    </main>
  );
}
