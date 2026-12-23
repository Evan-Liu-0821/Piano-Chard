import type { buildChord } from '../domain/chordEngine.ts';

interface ChordDetailsProps {
  result: ReturnType<typeof buildChord> | null;
  title?: string;
}

export function ChordDetails({ result, title = '查詢結果' }: ChordDetailsProps) {
  return (
    <section className="panel chord-details" aria-labelledby="details-title" aria-live="polite">
      <div className="panel-heading">
        <h2 id="details-title">{title}</h2>
        {result && <span className="result-tag">原位 · {result.tones.length === 3 ? '三和弦' : '七和弦'}</span>}
      </div>
      {result ? (
        <>
          <div className="chord-identity">
            <p className="chord-symbol" data-testid="chord-symbol">{result.symbol}</p>
            <p className="chord-type">{result.definition.nameZh}</p>
          </div>
          <dl className="chord-breakdown">
            <div className="breakdown-row">
              <dt>和弦公式</dt>
              <dd className="tone-grid" style={{ gridTemplateColumns: `repeat(${result.tones.length}, minmax(0, 1fr))` }}>
                {result.tones.map(tone => <span key={tone.midi} className="degree-cell">{tone.degree}</span>)}
              </dd>
            </div>
            <div className="breakdown-row">
              <dt>組成音</dt>
              <dd className="tone-grid" style={{ gridTemplateColumns: `repeat(${result.tones.length}, minmax(0, 1fr))` }}>
                {result.tones.map((tone, index) => (
                  <span key={tone.midi} className={`note-cell${index === 0 ? ' note-cell--root' : ''}`}>
                    <span className="note-spelling">{tone.spelling}</span>
                    <span className="note-role">{index === 0 ? '根音' : tone.degree}</span>
                  </span>
                ))}
              </dd>
            </div>
          </dl>
        </>
      ) : (
        <div className="empty-result">
          <span className="empty-note" aria-hidden="true">♮</span>
          <p>等待有效的和弦名稱</p>
          <p className="muted">輸入名稱，或從根音與類型選單查詢。</p>
        </div>
      )}
    </section>
  );
}
