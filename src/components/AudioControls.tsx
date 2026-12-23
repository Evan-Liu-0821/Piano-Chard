import { useEffect, useRef, useState } from 'react';
import { PianoAudio, type PlaybackMode } from '../services/audio.ts';

export function usePianoAudio(enabled: boolean, volume: number) {
  const [unavailable, setUnavailable] = useState(false);
  const audio = useRef<PianoAudio | null>(null);
  if (!audio.current) audio.current = new PianoAudio();
  const engine = audio.current;

  useEffect(() => {
    engine.setVolume(volume);
  }, [engine, volume]);
  useEffect(() => {
    if (!enabled || volume === 0) engine.stop();
  }, [engine, enabled, volume]);
  useEffect(() => () => engine.dispose(), [engine]);

  function play(notes: readonly number[], mode: PlaybackMode) {
    if (!enabled || volume === 0 || !notes.length) return;
    engine.setVolume(volume);
    void engine.play(notes, mode).then(result => {
      if (result !== 'cancelled') setUnavailable(result === 'unavailable');
    });
  }
  return { play, stop: () => engine.stop(), unavailable };
}

interface AudioControlsProps {
  enabled: boolean;
  volume: number;
  onEnabledChange: (enabled: boolean) => void;
  onVolumeChange: (volume: number) => void;
  notes: readonly number[];
  audio: ReturnType<typeof usePianoAudio>;
}

export function AudioControls({ enabled, volume, onEnabledChange, onVolumeChange, notes, audio }: AudioControlsProps) {
  const disabled = !enabled || volume === 0 || !notes.length;
  return (
    <div className="audio-controls" aria-label="音效控制">
      <div className="audio-settings">
        <label className="note-toggle">
          <input type="checkbox" checked={enabled} onChange={event => {
            if (!event.target.checked) audio.stop();
            onEnabledChange(event.target.checked);
          }} />
          <span className="toggle-track" aria-hidden="true" />
          音效
        </label>
        <label className="audio-volume">音量
          <input type="range" min="0" max="100" value={Math.round(volume * 100)}
            aria-label="音量" onChange={event => {
              const value = Number(event.target.value) / 100;
              if (value === 0) audio.stop();
              onVolumeChange(value);
            }} />
          <span>{Math.round(volume * 100)}%</span>
        </label>
      </div>
      <div className="audio-actions">
        <button type="button" className="secondary-button" disabled={disabled} onClick={() => audio.play(notes, 'chord')}>齊奏</button>
        <button type="button" className="secondary-button" disabled={disabled} onClick={() => audio.play(notes, 'arpeggio')}>分解和弦</button>
        <button type="button" className="secondary-button" onClick={audio.stop}>停止播放</button>
      </div>
      {enabled && audio.unavailable && <p className="audio-warning" role="status">目前無法播放音效，請再次點選播放。查詢與作答仍可使用。</p>}
    </div>
  );
}

export function NoteNameToggle({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="note-toggle">
      <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
      <span className="toggle-track" aria-hidden="true" />
      顯示音名
    </label>
  );
}
