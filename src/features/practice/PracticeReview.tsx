import type { PianoKeyFeedback } from '../../components/PianoKeyboard.tsx';
import { ChordDetails } from '../../components/ChordDetails.tsx';
import { buildChord } from '../../domain/chordEngine.ts';
import { pianoKeys } from '../../domain/pianoKeys.ts';
import type { PracticeFeedback } from '../../domain/practiceSession.ts';

interface PracticeReviewProps {
  result: ReturnType<typeof buildChord>;
  feedback: PracticeFeedback;
  input: string;
  selectedCount: number;
  onNext: () => void;
  targetReached: boolean;
}

function formatKey(midi: number): string {
  const key = pianoKeys.find(candidate => candidate.midi === midi);
  return key ? key.names.map(name => name + key.octave).join(' / ') : String(midi);
}

function AnswerGroup({ label, notes, kind }: { label: string; notes: string[]; kind: PianoKeyFeedback }) {
  return (
    <div className="answer-group">
      <dt><span className={`answer-indicator answer-indicator--${kind}`} aria-hidden="true">
        {{ correct: '✓', incorrect: '×', duplicate: '重', missing: '漏' }[kind]}
      </span><span>{label}</span></dt>
      <dd>{notes.length ? notes.join('、') : '無'}</dd>
    </div>
  );
}

export function PracticeReview({ result, feedback, input, selectedCount, onNext, targetReached }: PracticeReviewProps) {
  return (
    <section className="practice-review" aria-labelledby="review-title">
      <div className="review-grid">
        <div className="panel review-explanation">
          <h2 id="review-title">答案解析</h2>
          {feedback.mode === 'A' ? (
            <>
              <p className="review-summary">已選 {selectedCount} 鍵，正確答案需 {result.tones.length} 個不同音級。</p>
              <dl className="answer-groups">
                <AnswerGroup label="選音正確" kind="correct" notes={feedback.correctMidi.map(formatKey)} />
                <AnswerGroup label="錯選" kind="incorrect" notes={feedback.wrongMidi.map(formatKey)} />
                <AnswerGroup label="重複音級" kind="duplicate" notes={feedback.duplicateMidi.map(formatKey)} />
                <AnswerGroup label="漏選" kind="missing" notes={feedback.missingTones.map(tone => tone.spelling)} />
              </dl>
              <p className="review-note">不同八度與選取順序皆可，根據不同音級集合評分。</p>
            </>
          ) : (
            <>
              <p className="review-summary">你的答案 <strong className="submitted-name">{input}</strong></p>
              <dl className="answer-groups">
                <AnswerGroup label={feedback.rootCorrect ? '根音正確' : '根音錯誤'} kind={feedback.rootCorrect ? 'correct' : 'incorrect'} notes={[result.tones[0].spelling + '（最低鍵 ' + formatKey(result.tones[0].midi) + '）']} />
                <AnswerGroup label={feedback.typeCorrect ? '和弦類型正確' : '和弦類型錯誤'} kind={feedback.typeCorrect ? 'correct' : 'incorrect'} notes={[result.definition.nameZh]} />
              </dl>
              <p className="review-note">
                {result.chord.type === 'augmented'
                  ? '增三和弦的音集合具有對稱性。本題依原位最低音辨識根音，並接受等音拼寫。'
                  : '原位和弦的最低音是根音，等音根音及和弦別名皆可接受。'}
              </p>
            </>
          )}
        </div>
        <ChordDetails result={result} title="正確和弦" />
      </div>
      <div className="next-question-row">
        <button className="primary-button" type="button" onClick={onNext}>{targetReached ? '查看結果' : '下一題'} <span aria-hidden="true">→</span></button>
      </div>
    </section>
  );
}
