import { buildChord } from '../../domain/chordEngine.ts';
import { hasReachedTarget, summarizeAttempts, type PracticeSession } from '../../domain/practiceSession.ts';
import { modeNames } from '../../domain/practiceSettings.ts';

interface PracticeResultsProps {
  session: PracticeSession;
  onRetry: () => void;
  onSettings: () => void;
  reviewPoolEmpty: boolean;
}

export function PracticeResults({ session, onRetry, onSettings, reviewPoolEmpty }: PracticeResultsProps) {
  const summary = summarizeAttempts(session.attempts);
  const { questionCount, mode } = session.settings;
  const accuracy = summary.accuracy === null
    ? '—'
    : summary.accuracy.toLocaleString('zh-TW', { maximumFractionDigits: 1 }) + '%';

  return (
    <main className="workspace results-workspace">
      <div className="page-heading">
        <h1>練習結果</h1>
        <p>{reviewPoolEmpty ? '本次範圍已無待複習錯題。' : hasReachedTarget(session) ? '已完成設定題數。' : '本次練習已結束。'} {modeNames[mode]} · {questionCount === 'unlimited' ? '不限題數' : '目標 ' + questionCount + ' 題'}</p>
      </div>
      <section className="panel result-overview" aria-labelledby="result-overview-title">
        <div className="result-accuracy">
          <h2 id="result-overview-title">正確率</h2>
          <p data-testid="result-accuracy">{accuracy}</p>
          {summary.completed === 0 && <span>尚無作答紀錄</span>}
        </div>
        <dl className="result-metrics">
          <div><dt>完成題數</dt><dd data-testid="result-completed">{summary.completed}</dd></div>
          <div><dt>答對</dt><dd data-testid="result-correct">{summary.correct}</dd></div>
          <div><dt>答錯</dt><dd data-testid="result-incorrect">{summary.incorrect}</dd></div>
        </dl>
      </section>
      <section className="panel result-mistakes" aria-labelledby="result-mistakes-title">
        <div className="panel-heading">
          <h2 id="result-mistakes-title">本次錯題</h2>
          <span className="result-tag">{summary.incorrect} 題</span>
        </div>
        {summary.wrongAttempts.length ? (
          <ul className="result-mistake-list">
            {session.attempts.map((attempt, index) => {
              if (attempt.correct) return null;
              const chord = buildChord(attempt);
              return (
                <li key={attempt.id}>
                  <span className="mistake-index">第 {index + 1} 題</span>
                  <span className="mistake-chord">{chord.symbol}</span>
                  <span className="mistake-type">{chord.definition.nameZh}</span>
                  <span className="mistake-mode">練習 {attempt.mode}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="result-empty-message">{summary.completed ? '全部作答正確，沒有錯題。' : '尚無錯題紀錄。'}</p>
        )}
      </section>
      <div className="result-actions">
        <button type="button" className="secondary-button" onClick={onSettings}>返回設定</button>
        <button type="button" className="primary-button" onClick={onRetry} disabled={reviewPoolEmpty}>再練一次 <span aria-hidden="true">→</span></button>
      </div>
    </main>
  );
}
