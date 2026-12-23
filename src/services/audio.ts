export type PlaybackMode = 'single' | 'chord' | 'arpeggio';
export type PlaybackResult = 'played' | 'cancelled' | 'unavailable';

export function midiFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function playbackPlan(notes: readonly number[], mode: PlaybackMode) {
  const ordered = [...new Set(notes)].filter(note => Number.isInteger(note) && note >= 60 && note <= 83).sort((a, b) => a - b);
  const playable = mode === 'single' ? ordered.slice(0, 1) : ordered;
  return playable.map((midi, index) => ({
    midi, frequency: midiFrequency(midi),
    offset: mode === 'arpeggio' ? index * 0.2 : 0,
    duration: mode === 'chord' ? 0.95 : 0.7,
    peak: 0.22 / Math.sqrt(playable.length),
  }));
}

function browserContext(): AudioContext {
  const Constructor = globalThis.AudioContext ??
    (globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Constructor) throw new Error('AudioContext unavailable');
  return new Constructor();
}

interface Voice {
  oscillator: OscillatorNode;
  overtone: OscillatorNode;
  harmonicGain: GainNode;
  envelope: GainNode;
}

export class PianoAudio {
  private context?: AudioContext;
  private output?: GainNode;
  private voices = new Set<Voice>();
  private generation = 0;
  private volume = 0.65;

  private readonly createContext: () => AudioContext;

  constructor(createContext: () => AudioContext = browserContext) {
    this.createContext = createContext;
  }

  setVolume(value: number) {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.output && this.context) this.output.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.015);
  }

  private release(voice: Voice) {
    if (!this.voices.delete(voice)) return;
    voice.oscillator.disconnect();
    voice.overtone.disconnect();
    voice.harmonicGain.disconnect();
    voice.envelope.disconnect();
  }

  stop() {
    this.generation++;
    for (const voice of this.voices) {
      for (const oscillator of [voice.oscillator, voice.overtone]) {
        try { oscillator.stop(); } catch { /* already stopped */ }
      }
      this.release(voice);
    }
  }

  async play(notes: readonly number[], mode: PlaybackMode): Promise<PlaybackResult> {
    this.stop();
    const generation = this.generation;
    const plan = playbackPlan(notes, mode);
    if (!plan.length) return 'cancelled';
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!this.context || this.context.state === 'closed') {
        this.context = this.createContext();
        this.output = this.context.createGain();
        this.output.gain.value = this.volume;
        this.output.connect(this.context.destination);
      }
      const context = this.context;
      if (context.state !== 'running') {
        // Resume synchronously from the caller's user gesture, including Safari interruptions.
        await Promise.race([
          context.resume(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('AudioContext resume timed out')), 2000);
          }),
        ]);
      }
      if (generation !== this.generation) return 'cancelled';
      if (context.state !== 'running') throw new Error('AudioContext did not resume');

      const base = context.currentTime + 0.015;
      for (const note of plan) {
        const start = base + note.offset;
        const end = start + note.duration;
        const oscillator = context.createOscillator();
        const overtone = context.createOscillator();
        const harmonicGain = context.createGain();
        const envelope = context.createGain();
        oscillator.type = 'triangle';
        oscillator.frequency.value = note.frequency;
        overtone.type = 'sine';
        overtone.frequency.value = note.frequency * 2;
        harmonicGain.gain.value = 0.16;
        overtone.connect(harmonicGain);
        harmonicGain.connect(envelope);
        oscillator.connect(envelope);
        envelope.connect(this.output!);
        envelope.gain.setValueAtTime(0.0001, start);
        envelope.gain.exponentialRampToValueAtTime(note.peak, start + 0.012);
        envelope.gain.exponentialRampToValueAtTime(note.peak * 0.32, start + 0.19);
        envelope.gain.exponentialRampToValueAtTime(0.0001, end);
        const voice = { oscillator, overtone, harmonicGain, envelope };
        this.voices.add(voice);
        overtone.onended = () => this.release(voice);
        oscillator.start(start);
        overtone.start(start);
        oscillator.stop(end);
        overtone.stop(end);
      }
      return 'played';
    } catch {
      if (generation !== this.generation) return 'cancelled';
      this.stop();
      return 'unavailable';
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }

  dispose() {
    this.stop();
    const context = this.context;
    this.context = undefined;
    this.output = undefined;
    if (context && context.state !== 'closed') void context.close().catch(() => {});
  }
}
