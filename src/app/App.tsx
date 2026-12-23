import { useEffect, useMemo, useRef, useState } from 'react';
import { LookupPage } from '../features/lookup/LookupPage.tsx';
import { PracticePage } from '../features/practice/PracticePage.tsx';
import { PracticeSettingsPage } from '../features/practice/PracticeSettingsPage.tsx';
import { PracticeResults } from '../features/practice/PracticeResults.tsx';
import { StatisticsPage } from '../features/statistics/StatisticsPage.tsx';
import { createPracticeSession, practiceReducer, type PracticeAction, type PracticeSession } from '../domain/practiceSession.ts';
import { rootPresets, type PracticeSettings } from '../domain/practiceSettings.ts';
import { chordDefinitions } from '../domain/chordDefinitions.ts';
import { buildReviewRecords, mergeAttempts, pendingReviewIds } from '../domain/practiceRecords.ts';
import { buildChordPool } from '../domain/quizGenerator.ts';
import { PwaStatus } from '../pwa/PwaStatus.tsx';
import { usePracticeData } from './usePracticeData.ts';

type Page = 'lookup' | 'practice' | 'statistics';

export function App() {
  const [page, setPage] = useState<Page>('lookup');
  const { data, warning, update } = usePracticeData();
  const { settings, lookup, attempts } = data;
  const reviews = useMemo(() => buildReviewRecords(attempts), [attempts]);
  const pending = useMemo(() => pendingReviewIds(reviews), [reviews]);
  const [session, setSession] = useState<PracticeSession | null>(null);
  const sessionRef = useRef(session);
  const stage = session ? session.question ? 'active' : 'results' : 'settings';

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page, stage, session?.sessionId]);

  function dispatch(action: PracticeAction) {
    const previous = sessionRef.current;
    const next = practiceReducer(previous, action);
    if (next === previous) return;
    sessionRef.current = next;
    setSession(next);
    if (action.type === 'confirm' && next && next.attempts.length > (previous?.attempts.length ?? 0)) {
      const attempt = next.attempts[next.attempts.length - 1];
      update(current => ({ ...current, attempts: mergeAttempts(current.attempts, [attempt]) }));
    }
  }

  function navigate(next: Page) {
    if (page === next) return;
    if (next !== 'practice' && session?.question) dispatch({ type: 'finish', sessionId: session.sessionId });
    setPage(next);
  }

  function setSettings(config: PracticeSettings) {
    update(current => ({ ...current, settings: config }));
  }

  function startPractice(config: PracticeSettings) {
    const nextSession = createPracticeSession(config, Date.now(), Math.random, pending);
    if (nextSession) dispatch({ type: 'start', session: nextSession });
  }

  function startReview() {
    dispatch({ type: 'settings' });
    setSettings({
      ...settings,
      source: 'review',
      rootPitchClasses: [...rootPresets.all],
      chordTypes: Object.values(chordDefinitions).map(definition => definition.id),
    });
    setPage('practice');
  }

  function clearRecords() {
    dispatch({ type: 'settings' });
    update(current => ({ ...current, attempts: [] }), true);
  }

  function retry() {
    if (!session) return;
    startPractice({ ...session.settings, showNoteNames: settings.showNoteNames, soundEnabled: settings.soundEnabled, volume: settings.volume });
  }

  const reviewPoolEmpty = !!session && session.settings.source === 'review' && buildChordPool(session.settings, pending).length === 0;

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
            <div className="brand-name">鋼琴和弦練習 <span>Piano Chord Trainer</span></div>
          </div>
          <div className="header-meta">
            <nav className="main-nav" aria-label="主要功能">
              <button type="button" aria-current={page === 'lookup' ? 'page' : undefined} onClick={() => navigate('lookup')}>和弦查詢</button>
              <button type="button" aria-current={page === 'practice' ? 'page' : undefined} onClick={() => navigate('practice')}>練習</button>
              <button type="button" aria-current={page === 'statistics' ? 'page' : undefined} onClick={() => navigate('statistics')}>錯題／統計</button>
            </nav>
            <span className="version">V1.0.0</span>
          </div>
        </div>
      </header>
      <PwaStatus practiceActive={!!session?.question} />
      {warning && <p className="storage-warning" role="status">{warning}</p>}
      {page === 'lookup' ? <LookupPage showNoteNames={lookup.showNoteNames} onNoteNamesChange={value => update(current => ({ ...current, lookup: { ...current.lookup, showNoteNames: value } }))}
          soundEnabled={lookup.soundEnabled} onSoundChange={value => update(current => ({ ...current, lookup: { ...current.lookup, soundEnabled: value } }))}
          volume={lookup.volume} onVolumeChange={value => update(current => ({ ...current, lookup: { ...current.lookup, volume: value } }))} />
        : page === 'statistics' ? <StatisticsPage attempts={attempts} reviews={reviews} onReview={startReview} onClear={clearRecords} canClear={attempts.length > 0 || !!warning} />
        : !session ? <PracticeSettingsPage settings={settings} pendingReviewIds={pending} onChange={setSettings} onStart={() => startPractice(settings)} />
        : session.question ? <PracticePage key={session.sessionId} session={session} question={session.question} dispatch={dispatch}
            pendingReviewIds={pending} preferences={settings} onPreferencesChange={changes => setSettings({ ...settings, ...changes })} />
        : <PracticeResults session={session} onRetry={retry} reviewPoolEmpty={reviewPoolEmpty}
            onSettings={() => dispatch({ type: 'settings' })} />}
    </>
  );
}
