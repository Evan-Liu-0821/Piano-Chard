import { useState, type FormEvent } from 'react';
import { NoteNameToggle } from '../../components/AudioControls.tsx';
import { chordDefinitions, type ChordType } from '../../domain/chordDefinitions.ts';
import { pianoKeys } from '../../domain/pianoKeys.ts';
import { buildChordPool } from '../../domain/quizGenerator.ts';
import {
  defaultPracticeSettings, modeNames, questionCounts, rootPresetFor, rootPresets,
  type ModeSelection, type PracticeSettings, type RootPreset,
} from '../../domain/practiceSettings.ts';

interface PracticeSettingsPageProps {
  settings: PracticeSettings;
  onChange: (settings: PracticeSettings) => void;
  onStart: () => void;
  pendingReviewIds: ReadonlySet<string>;
}

const modeDescriptions: Record<ModeSelection, string> = {
  A: '看名稱選鍵位',
  B: '看鍵位輸入名稱',
  mixed: '兩種題型均衡出題',
};

const presetNames: Record<RootPreset, string> = {
  C: '僅 C',
  white: '七個白鍵',
  all: '全部十二音',
  custom: '自訂',
};

const allTypes = Object.values(chordDefinitions);

export function PracticeSettingsPage({ settings, onChange, onStart, pendingReviewIds }: PracticeSettingsPageProps) {
  const [rootPreset, setRootPreset] = useState(() => rootPresetFor(settings.rootPitchClasses));
  const poolSize = buildChordPool(settings, pendingReviewIds).length;
  const validRoots = settings.rootPitchClasses.length > 0;
  const validTypes = settings.chordTypes.length > 0;
  const emptyReview = settings.source === 'review' && validRoots && validTypes && poolSize === 0;

  function update(changes: Partial<PracticeSettings>) {
    onChange({ ...settings, ...changes });
  }

  function chooseRootPreset(preset: RootPreset) {
    setRootPreset(preset);
    if (preset !== 'custom') update({ rootPitchClasses: [...rootPresets[preset]] });
  }

  function toggleRoot(pitch: number) {
    setRootPreset('custom');
    update({
      rootPitchClasses: settings.rootPitchClasses.includes(pitch)
        ? settings.rootPitchClasses.filter(root => root !== pitch)
        : [...settings.rootPitchClasses, pitch],
    });
  }

  function toggleType(type: ChordType) {
    update({
      chordTypes: settings.chordTypes.includes(type)
        ? settings.chordTypes.filter(value => value !== type)
        : [...settings.chordTypes, type],
    });
  }

  function resetDefaults() {
    const defaults = defaultPracticeSettings();
    setRootPreset('white');
    onChange(defaults);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (poolSize > 0) onStart();
  }

  return (
    <main className="workspace practice-settings-workspace">
      <div className="page-heading practice-heading">
        <div>
          <h1>練習設定</h1>
          <p>選擇想練習的和弦範圍與題型，建立本次題庫。</p>
        </div>
        <button type="button" className="secondary-button" onClick={resetDefaults}>恢復預設</button>
      </div>

      <form className="settings-layout" onSubmit={submit}>
        <div className="settings-main">
          <fieldset className="panel settings-panel">
            <legend>題型</legend>
            <div className="settings-mode-grid">
              {(['A', 'B', 'mixed'] as const).map(mode => (
                <label key={mode} className={`settings-choice settings-mode${settings.mode === mode ? ' is-chosen' : ''}`}>
                  <input type="radio" name="practice-mode" value={mode} checked={settings.mode === mode} onChange={() => update({ mode })} />
                  <span className="settings-choice-body"><strong>{modeNames[mode]}</strong><small>{modeDescriptions[mode]}</small></span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="panel settings-panel">
            <legend>根音</legend>
            <div className="settings-presets">
              {(['C', 'white', 'all', 'custom'] as const).map(preset => (
                <label key={preset} className={`settings-choice preset-choice${rootPreset === preset ? ' is-chosen' : ''}`}>
                  <input type="radio" name="root-preset" value={preset} checked={rootPreset === preset} onChange={() => chooseRootPreset(preset)} />
                  <span className="settings-choice-body">{presetNames[preset]}</span>
                </label>
              ))}
            </div>
            <div className="settings-subheading">
              <span>已選 {settings.rootPitchClasses.length} / 12 個根音</span>
              <button type="button" className="text-button" onClick={() => {
                setRootPreset('custom');
                update({ rootPitchClasses: [] });
              }}>清除根音</button>
            </div>
            <div className="root-choice-grid">
              {pianoKeys.slice(0, 12).map(key => {
                const pitch = key.midi - 60;
                const selected = settings.rootPitchClasses.includes(pitch);
                return (
                  <label key={pitch} className={`settings-choice root-choice${selected ? ' is-chosen' : ''}`}>
                    <input type="checkbox" checked={selected} onChange={() => toggleRoot(pitch)} />
                    <span className="settings-choice-body">{key.names.join(' / ')}</span>
                  </label>
                );
              })}
            </div>
            {!validRoots && <p className="settings-error" role="status">請至少選擇一個根音。</p>}
          </fieldset>

          <fieldset className="panel settings-panel">
            <legend>和弦類型</legend>
            <div className="settings-subheading settings-subheading--first">
              <span>已選 {settings.chordTypes.length} / 8 種和弦</span>
              <div className="settings-shortcuts">
                <button type="button" className="text-button" onClick={() => update({ chordTypes: allTypes.map(definition => definition.id) })}>全選類型</button>
                <button type="button" className="text-button" onClick={() => update({ chordTypes: [] })}>清除類型</button>
              </div>
            </div>
            <div className="type-choice-grid">
              {allTypes.map(definition => {
                const selected = settings.chordTypes.includes(definition.id);
                return (
                  <label key={definition.id} className={`settings-choice type-choice${selected ? ' is-chosen' : ''}`}>
                    <input type="checkbox" checked={selected} onChange={() => toggleType(definition.id)} />
                    <span className="settings-choice-body">
                      <span><strong>{definition.nameZh}</strong><small>{'C' + definition.suffix.replaceAll('b5', '♭5')}</small></span>
                      <span className="type-formula">{definition.degrees.join(' · ')}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {!validTypes && <p className="settings-error" role="status">請至少選擇一種和弦類型。</p>}
          </fieldset>
        </div>

        <aside className="settings-side">
          <fieldset className="panel settings-panel">
            <legend>出題來源</legend>
            <div className="count-choice-grid">
              {([['general', '一般'], ['review', '錯題']] as const).map(([source, label]) => (
                <label key={source} className={`settings-choice${settings.source === source ? ' is-chosen' : ''}`}>
                  <input type="radio" name="practice-source" checked={settings.source === source} onChange={() => update({ source })} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <p className="review-note">待複習錯題 {pendingReviewIds.size} 組。</p>
          </fieldset>
          <fieldset className="panel settings-panel">
            <legend>題數</legend>
            <div className="count-choice-grid">
              {questionCounts.map(count => (
                <label key={count} className={`settings-choice count-choice${settings.questionCount === count ? ' is-chosen' : ''}`}>
                  <input type="radio" name="question-count" value={count} checked={settings.questionCount === count} onChange={() => update({ questionCount: count })} />
                  <span className="settings-choice-body">{count === 'unlimited' ? '不限' : count + ' 題'}</span>
                </label>
              ))}
            </div>
            <div className="settings-note-option">
              <NoteNameToggle checked={settings.showNoteNames} onChange={value => update({ showNoteNames: value })} />
              <label className="note-toggle">
                <input type="checkbox" checked={settings.soundEnabled} onChange={event => update({ soundEnabled: event.target.checked })} />
                <span className="toggle-track" aria-hidden="true" />
                音效
              </label>
              <p>作答期間亦可隨時切換。</p>
            </div>
          </fieldset>

          <section className="panel settings-pool" aria-labelledby="pool-title">
            <h2 id="pool-title">本次題庫</h2>
            <p className="pool-number" aria-live="polite"><strong data-testid="pool-size">{poolSize}</strong> 組和弦</p>
            <p className="pool-formula">{settings.source === 'review' ? '所選範圍內待複習錯題' : `${settings.rootPitchClasses.length} 個根音 × ${settings.chordTypes.length} 種和弦`}</p>
            <dl className="pool-details">
              <div><dt>來源</dt><dd>{settings.source === 'review' ? '錯題' : '一般'}</dd></div>
              <div><dt>題型</dt><dd>{modeNames[settings.mode]}</dd></div>
              <div><dt>題數</dt><dd>{settings.questionCount === 'unlimited' ? '不限' : settings.questionCount + ' 題'}</dd></div>
              <div><dt>出題方式</dt><dd>每輪洗牌</dd></div>
            </dl>
            {poolSize === 0 && <p id="pool-error" className="settings-error" role="status">{emptyReview ? '所選範圍沒有待複習錯題，請調整範圍或回一般模式。' : '請選擇根音及和弦類型，建立非空題庫。'}</p>}
            {emptyReview && <button type="button" className="secondary-button review-back-button" onClick={() => update({ source: 'general' })}>回一般模式</button>}
            <button type="submit" className="primary-button start-practice-button" disabled={poolSize === 0} aria-describedby={poolSize === 0 ? 'pool-error' : undefined}>
              開始練習 <span aria-hidden="true">→</span>
            </button>
          </section>
        </aside>
      </form>
    </main>
  );
}
