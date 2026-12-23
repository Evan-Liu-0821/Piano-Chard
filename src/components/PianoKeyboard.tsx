import { useEffect, useRef } from 'react';
import { pianoKeys, WHITE_KEY_COUNT } from '../domain/pianoKeys.ts';
import type { ChordTone } from '../domain/chordEngine.ts';

export interface PianoKeyMark {
  midi: number;
  kind: 'root' | 'tone' | 'question';
  label: string;
  spelling?: string;
}

export type PianoKeyFeedback = 'correct' | 'incorrect' | 'duplicate' | 'missing';

const feedbackLabels: Record<PianoKeyFeedback, { symbol: string; description: string }> = {
  correct: { symbol: '✓', description: '選音正確' },
  incorrect: { symbol: '×', description: '錯選' },
  duplicate: { symbol: '重', description: '重複音級' },
  missing: { symbol: '漏', description: '漏選' },
};

export function chordToneMarks(tones: readonly ChordTone[]): PianoKeyMark[] {
  return tones.map((tone, index) => ({
    midi: tone.midi,
    kind: index === 0 ? 'root' : 'tone',
    label: index === 0 ? '根' : tone.degree,
    spelling: tone.spelling,
  }));
}

interface PianoKeyboardProps {
  marks?: readonly PianoKeyMark[];
  selected?: readonly number[];
  feedback?: Readonly<Record<number, PianoKeyFeedback>>;
  showNoteNames: boolean;
  onToggleKey?: (midi: number) => void;
}

export function PianoKeyboard({
  marks = [],
  selected = [],
  feedback = {},
  showNoteNames,
  onToggleKey,
}: PianoKeyboardProps) {
  const marksByMidi = new Map(marks.map(mark => [mark.midi, mark]));
  const scrollRef = useRef<HTMLDivElement>(null);
  const firstMarkedMidi = marks.length ? Math.min(...marks.map(mark => mark.midi)) : null;

  // Keep the start of a new reference chord within the mobile keyboard viewport.
  useEffect(() => {
    const viewport = scrollRef.current;
    if (!viewport || firstMarkedMidi === null) return;
    const key = viewport.querySelector<HTMLButtonElement>(`[data-midi="${firstMarkedMidi}"]`);
    if (!key) return;

    const viewportBounds = viewport.getBoundingClientRect();
    const keyBounds = key.getBoundingClientRect();
    if (keyBounds.left < viewportBounds.left || keyBounds.right > viewportBounds.right) {
      viewport.scrollLeft += keyBounds.left - viewportBounds.left - 12;
    }
  }, [firstMarkedMidi]);

  return (
    <div className="piano-scroll" ref={scrollRef} tabIndex={0} role="region" aria-label="兩八度鋼琴鍵盤，可橫向捲動">
      <div className="piano-bed" role="group" aria-label="C4 至 B5">
        <div className="octave-rail" aria-hidden="true">
          <span>第 4 八度 · C4–B4</span>
          <span>第 5 八度 · C5–B5</span>
        </div>
        <div className="piano-keys">
          {pianoKeys.map(key => {
            const mark = marksByMidi.get(key.midi);
            const isSelected = selected.includes(key.midi);
            const evaluation = feedback[key.midi];
            const keyName = key.names.map(name => name + key.octave).join(' / ');
            const description = mark
              ? `，${mark.kind === 'question' ? '題目音' : mark.kind === 'root' ? '根音' : '和弦音 ' + mark.label}${mark.spelling ? ' ' + mark.spelling : ''}`
              : '';
            const evaluationDescription = evaluation ? '，' + feedbackLabels[evaluation].description : '';

            return (
              <button
                key={key.midi}
                className={`piano-key piano-key--${key.kind}`}
                data-midi={key.midi}
                data-mark={mark?.kind}
                data-selected={isSelected}
                data-feedback={evaluation}
                type="button"
                style={{
                  left: `${100 * key.left / WHITE_KEY_COUNT}%`,
                  width: `${100 * key.width / WHITE_KEY_COUNT}%`,
                }}
                aria-label={keyName + description + evaluationDescription}
                aria-pressed={onToggleKey || selected.length ? isSelected : undefined}
                aria-disabled={onToggleKey ? undefined : true}
                onClick={onToggleKey ? () => onToggleKey(key.midi) : undefined}
              >
                <span className="key-content" aria-hidden="true">
                  {evaluation
                    ? <span className="key-evaluation">{feedbackLabels[evaluation].symbol}</span>
                    : isSelected && <span className="key-selection">✓</span>}
                  {mark && <span className="key-degree">{mark.label}</span>}
                  {showNoteNames && (
                    <span className="key-names">
                      {key.names.map(name => <span key={name}>{name}</span>)}
                      <span className="key-octave">{key.octave}</span>
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
