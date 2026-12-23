import { useState } from 'react';
import { buildChord } from '../../domain/chordEngine.ts';
import { chordDefinitions, type ChordType } from '../../domain/chordDefinitions.ts';
import { pianoKeys } from '../../domain/pianoKeys.ts';
import { filterAttempts, type AttemptFilters, type ReviewRecord } from '../../domain/practiceRecords.ts';
import { summarizeAttempts, type Attempt } from '../../domain/practiceSession.ts';
import type { PracticeMode } from '../../domain/practiceSettings.ts';

interface StatisticsPageProps {
  attempts: readonly Attempt[];
  reviews: readonly ReviewRecord[];
  onReview: () => void;
  onClear: () => void;
  canClear: boolean;
}

const defaultFilters: AttemptFilters = { rootPitchClass: 'all', type: 'all', mode: 'all' };
const formatDate = (date: string) => new Date(date).toLocaleString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

export function StatisticsPage({ attempts, reviews, onReview, onClear, canClear }: StatisticsPageProps) {
  const [filters, setFilters] = useState(defaultFilters);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'pending' | 'mastered'>('all');
  const [limit, setLimit] = useState(20);
  const [confirmClear, setConfirmClear] = useState(false);
  const filtered = filterAttempts(attempts, filters);
  const summary = summarizeAttempts(filtered);
  const pendingCount = reviews.filter(review => !review.mastered).length;
  const visibleReviews = reviews.filter(review => reviewFilter === 'all' || review.mastered === (reviewFilter === 'mastered'));
  const history = [...filtered].reverse();
  const accuracy = summary.accuracy === null ? '—' : summary.accuracy.toLocaleString('zh-TW', { maximumFractionDigits: 1 }) + '%';

  function changeFilters(next: Partial<AttemptFilters>) {
    setFilters(previous => ({ ...previous, ...next }));
    setLimit(20);
  }

  return (
    <main className="workspace statistics-workspace">
      <div className="page-heading practice-heading">
        <div><h1>錯題與統計</h1><p>作答紀錄儲存在目前瀏覽器，依照範圍查看累計表現。</p></div>
        <button type="button" className="secondary-button" onClick={() => setConfirmClear(true)} disabled={!canClear}>清除紀錄</button>
      </div>
      {confirmClear && (
        <section className="panel clear-confirmation" role="alert" aria-label="確認清除紀錄">
          <h2>確定清除全部作答紀錄？</h2>
          <p>累計統計與錯題掌握狀態將一併清除，練習設定會保留。</p>
          <div className="result-actions">
            <button type="button" className="secondary-button" onClick={() => setConfirmClear(false)}>取消</button>
            <button type="button" className="danger-button" onClick={() => { onClear(); setConfirmClear(false); }}>確認清除全部紀錄</button>
          </div>
        </section>
      )}
      <section className="panel stats-filters" aria-label="累計統計篩選">
        <div className="panel-heading"><h2>累計統計</h2>
          <button type="button" className="text-button" onClick={() => { setFilters(defaultFilters); setLimit(20); }}>重置篩選</button>
        </div>
        <div className="stats-filter-grid">
          <div><label htmlFor="stats-root" className="field-label">根音</label>
            <select id="stats-root" value={filters.rootPitchClass} onChange={event => changeFilters({ rootPitchClass: event.target.value === 'all' ? 'all' : Number(event.target.value) })}>
              <option value="all">全部根音</option>
              {pianoKeys.slice(0, 12).map(key => <option key={key.midi} value={key.midi - 60}>{key.names.join(' / ')}</option>)}
            </select>
          </div>
          <div><label htmlFor="stats-type" className="field-label">和弦類型</label>
            <select id="stats-type" value={filters.type} onChange={event => changeFilters({ type: event.target.value as ChordType | 'all' })}>
              <option value="all">全部類型</option>
              {Object.values(chordDefinitions).map(definition => <option key={definition.id} value={definition.id}>{definition.nameZh}</option>)}
            </select>
          </div>
          <div><label htmlFor="stats-mode" className="field-label">題型</label>
            <select id="stats-mode" value={filters.mode} onChange={event => changeFilters({ mode: event.target.value as PracticeMode | 'all' })}>
              <option value="all">全部題型</option><option value="A">練習 A</option><option value="B">練習 B</option>
            </select>
          </div>
        </div>
      </section>
      <section className="panel result-overview stats-overview" aria-label="篩選結果">
        <div className="result-accuracy"><h2>正確率</h2><p data-testid="stats-accuracy">{accuracy}</p>{!summary.completed && <span>尚無作答紀錄</span>}</div>
        <dl className="result-metrics">
          <div><dt>完成題數</dt><dd data-testid="stats-completed">{summary.completed}</dd></div>
          <div><dt>答對</dt><dd data-testid="stats-correct">{summary.correct}</dd></div>
          <div><dt>答錯</dt><dd data-testid="stats-incorrect">{summary.incorrect}</dd></div>
        </dl>
      </section>
      <section className="panel review-library" aria-labelledby="review-library-title">
        <div className="panel-heading">
          <div><h2 id="review-library-title">錯題複習</h2><p className="review-note">連續答對兩次可掌握，再次答錯會恢復待複習。</p></div>
          <button type="button" className="primary-button" disabled={!pendingCount} onClick={onReview}>開始錯題複習</button>
        </div>
        <div className="review-tabs" role="group" aria-label="錯題狀態">
          {([['all', '全部', reviews.length], ['pending', '待複習', pendingCount], ['mastered', '已掌握', reviews.length - pendingCount]] as const).map(([value, name, count]) => (
            <button type="button" key={value} className="example-button" aria-pressed={reviewFilter === value} onClick={() => setReviewFilter(value)}>{name} {count}</button>
          ))}
        </div>
        {!pendingCount && <p className="result-empty-message">目前沒有待複習錯題，可回一般模式練習。</p>}
        {visibleReviews.length ? (
          <ul className="review-records">
            {visibleReviews.map(review => {
              const chord = buildChord(review);
              return (
                <li key={review.id} data-testid="review-record" data-chord-id={review.id}>
                  <div><strong className="mistake-chord">{chord.symbol}</strong><small>{chord.definition.nameZh}</small></div>
                  <span>歷史錯誤 <strong>{review.errorCount}</strong> 次</span>
                  <span>連續答對 <strong>{review.correctStreak}/2</strong></span>
                  <span className={`review-status ${review.mastered ? 'review-status--mastered' : ''}`}>{review.mastered ? '已掌握' : '待複習'}</span>
                </li>
              );
            })}
          </ul>
        ) : pendingCount > 0 && <p className="result-empty-message">此狀態尚無紀錄。</p>}
      </section>
      <section className="panel history-panel" aria-labelledby="history-title">
        <div className="panel-heading"><h2 id="history-title">練習紀錄</h2><span className="result-tag">{filtered.length} 筆</span></div>
        {history.length === 0 ? <p className="result-empty-message">尚無符合條件的作答紀錄。</p> :
          <>
            <ul className="history-list">
              {history.slice(0, limit).map(attempt => (
                <li key={attempt.id} data-testid="attempt-record">
                  <span className="mistake-chord">{buildChord(attempt).symbol}</span>
                  <span className="mistake-mode">練習 {attempt.mode}</span>
                  <span className={attempt.correct ? 'history-correct' : 'history-incorrect'}>{attempt.correct ? '✓ 正確' : '× 錯誤'}</span>
                  <time dateTime={attempt.answeredAt}>{formatDate(attempt.answeredAt)}</time>
                  <span>{(attempt.elapsedMs / 1000).toFixed(1)} 秒</span>
                </li>
              ))}
            </ul>
            {history.length > limit && <button className="secondary-button history-more" type="button" onClick={() => setLimit(previous => previous + 20)}>顯示更多紀錄</button>}
          </>
        }
      </section>
    </main>
  );
}
