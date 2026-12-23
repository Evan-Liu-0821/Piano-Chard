import { useState } from 'react';
import { AudioControls, NoteNameToggle, usePianoAudio } from '../../components/AudioControls.tsx';
import { ChordDetails } from '../../components/ChordDetails.tsx';
import { PianoKeyboard, chordToneMarks } from '../../components/PianoKeyboard.tsx';
import { chordDefinitions, type ChordType } from '../../domain/chordDefinitions.ts';
import { buildChord } from '../../domain/chordEngine.ts';
import { parseChord } from '../../domain/chordParser.ts';
import { displayNote, noteLetters, parseRoot } from '../../domain/notes.ts';

const rootOptions = noteLetters
  .flatMap(letter => ['', '#', 'b'].map(accidental => parseRoot(letter + accidental)!))
  .sort((a, b) => a.pitchClass - b.pitchClass || a.spelling.length - b.spelling.length);

const examples = ['C', 'Cm', 'Cmaj7', 'Caug', 'Cm7♭5'];

interface LookupPageProps {
  showNoteNames: boolean;
  onNoteNamesChange: (value: boolean) => void;
  soundEnabled: boolean;
  onSoundChange: (value: boolean) => void;
  volume: number;
  onVolumeChange: (value: number) => void;
}

export function LookupPage({ showNoteNames, onNoteNamesChange, soundEnabled, onSoundChange, volume, onVolumeChange }: LookupPageProps) {
  const [input, setInput] = useState('C');
  const [root, setRoot] = useState('C');
  const [type, setType] = useState<ChordType>('major');
  const audio = usePianoAudio(soundEnabled, volume);
  const [selected, setSelected] = useState<number[]>([]);

  const parsed = parseChord(input);
  const result = parsed.ok ? buildChord(parsed.chord) : null;
  const error = !parsed.ok && input.trim() ? parsed.message : null;
  const marks = result ? chordToneMarks(result.tones) : [];

  function updateInput(value: string) {
    audio.stop();
    setInput(value);
    setSelected([]);
    const next = parseChord(value);
    if (next.ok) {
      setRoot(next.chord.rootSpelling);
      setType(next.chord.type);
    }
  }

  function lookupSelection(nextRoot: string, nextType: ChordType) {
    updateInput(displayNote(nextRoot) + chordDefinitions[nextType].suffix);
  }

  function toggleKey(midi: number) {
    audio.play([midi], 'single');
    setSelected(previous => previous.includes(midi)
      ? previous.filter(value => value !== midi)
      : [...previous, midi]);
  }

  return (
    <main className="workspace">
      <div className="page-heading">
        <h1>和弦查詢</h1>
        <p>從和弦名稱、組成音連結到鋼琴鍵位。</p>
      </div>

      <div className="lookup-grid">
        <section className="panel search-panel" aria-labelledby="search-title">
          <h2 id="search-title">查詢和弦</h2>
          <label htmlFor="chord-input" className="field-label">和弦名稱</label>
          <div className={`search-field${error ? ' search-field--invalid' : ''}`}>
            <input
              id="chord-input"
              type="text"
              value={input}
              onChange={event => updateInput(event.target.value)}
              placeholder="例如 Cmaj7"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={Boolean(error)}
              aria-describedby="input-feedback"
            />
            {input && (
              <button className="clear-input" type="button" aria-label="清除和弦名稱" onClick={() => updateInput('')}>×</button>
            )}
          </div>
          <p id="input-feedback" className={error ? 'input-feedback error' : 'input-feedback'} aria-live="polite">
            {error ?? '支援 #、b、♯、♭ 與常見別名。'}
          </p>

          <div className="examples" aria-label="常用和弦">
            {examples.map(example => (
              <button
                type="button"
                key={example}
                className="example-button"
                aria-pressed={result?.symbol === example}
                onClick={() => updateInput(example)}
              >
                {example}
              </button>
            ))}
          </div>

          <div className="selector-section">
            <h3>依根音與類型選擇</h3>
            <div className="selector-grid">
              <div>
                <label className="field-label" htmlFor="root-select">根音</label>
                <select id="root-select" value={root} onChange={event => lookupSelection(event.target.value, type)}>
                  {rootOptions.map(option => (
                    <option value={option.spelling} key={option.spelling}>{displayNote(option.spelling)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="type-select">和弦類型</label>
                <select id="type-select" value={type} onChange={event => lookupSelection(root, event.target.value as ChordType)}>
                  {Object.values(chordDefinitions).map(definition => (
                    <option value={definition.id} key={definition.id}>{definition.nameZh}</option>
                  ))}
                </select>
              </div>
            </div>
            {!result && (
              <button type="button" className="apply-selection" onClick={() => lookupSelection(root, type)}>
                查詢選定和弦 <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
        </section>

        <ChordDetails result={result} />
      </div>

      <section className="panel keyboard-panel" aria-labelledby="keyboard-title">
        <div className="keyboard-heading">
          <div>
            <h2 id="keyboard-title">鋼琴鍵位</h2>
            <p className="keyboard-range">C4–B5 · 兩個八度</p>
          </div>
          <NoteNameToggle checked={showNoteNames} onChange={onNoteNamesChange} />
        </div>

        <div className="keyboard-legend" aria-label="鍵位標示說明">
          <span><i className="legend-swatch legend-root" aria-hidden="true">根</i>根音</span>
          <span><i className="legend-swatch legend-tone" aria-hidden="true">3</i>和弦音</span>
          <span><i className="legend-swatch legend-selected" aria-hidden="true">✓</i>自選音</span>
        </div>

        <PianoKeyboard
          marks={marks}
          showNoteNames={showNoteNames}
          selected={selected}
          onToggleKey={toggleKey}
        />

        <AudioControls enabled={soundEnabled} volume={volume} onEnabledChange={onSoundChange}
          onVolumeChange={onVolumeChange} notes={result?.tones.map(tone => tone.midi) ?? []} audio={audio} />
        <div className="keyboard-footer">
          <p><span className="scroll-hint">左右滑動可查看完整琴鍵。</span>點選琴鍵可自由標記音高，再點一次取消。</p>
          <div className="selection-actions">
            <span aria-live="polite">已選 {selected.length} 音</span>
            <button type="button" onClick={() => { audio.stop(); setSelected([]); }} disabled={selected.length === 0}>清除選音</button>
          </div>
        </div>
      </section>
    </main>
  );
}
