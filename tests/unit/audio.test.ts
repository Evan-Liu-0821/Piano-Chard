import assert from 'node:assert/strict';
import test from 'node:test';
import { midiFrequency, playbackPlan, PianoAudio } from '../../src/services/audio.ts';

test('T12 A4 頻率、齊奏與由低至高分解和弦時間', () => {
  assert.equal(midiFrequency(69), 440);
  assert.equal(midiFrequency(81), 880);
  assert.ok(Math.abs(midiFrequency(60) - 261.625565) < 0.001);
  const chord = playbackPlan([67, 60, 64, 60], 'chord');
  assert.deepEqual(chord.map(note => note.midi), [60, 64, 67]);
  assert.deepEqual(chord.map(note => note.offset), [0, 0, 0]);
  assert.deepEqual(playbackPlan([67, 60, 64], 'arpeggio').map(note => note.offset), [0, 0.2, 0.4]);
  assert.equal(playbackPlan([69], 'single').length, 1);
  assert.equal(playbackPlan([59, 84, NaN], 'chord').length, 0);
  assert.ok(playbackPlan([60, 64, 67, 71], 'chord').reduce((sum, note) => sum + note.peak * 1.16, 0) < 1);
});

function fakeContext() {
  const starts: number[] = [];
  const stops: number[] = [];
  let resumeCount = 0;
  const frequencies: number[] = [];
  const gain = () => ({
    gain: { value: 0, setTargetAtTime() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    connect() {}, disconnect() {},
  });
  const context = {
    state: 'suspended', currentTime: 2, destination: {},
    async resume() { resumeCount++; this.state = 'running'; },
    async close() { this.state = 'closed'; },
    createGain: gain,
    createOscillator() {
      const oscillator = {
        type: '', frequency: { value: 0 }, onended: null,
        connect() {}, disconnect() {},
        start(time: number) { starts.push(time); frequencies.push(oscillator.frequency.value); },
        stop(time?: number) { stops.push(time ?? -1); },
      };
      return oscillator;
    },
  };
  return { context, starts, stops, frequencies, resumeCount: () => resumeCount };
}

test('T12 使用者播放才建立並 resume context，重新播放取消掛起音符', async () => {
  const fake = fakeContext();
  let created = 0;
  const audio = new PianoAudio(() => { created++; return fake.context as unknown as AudioContext; });
  assert.equal(created, 0);
  assert.equal(await audio.play([60, 64, 67], 'arpeggio'), 'played');
  assert.equal(created, 1);
  assert.equal(fake.resumeCount(), 1);
  assert.equal(fake.starts.length, 6);
  assert.ok(Math.abs(fake.starts[2] - fake.starts[0] - 0.2) < 1e-9);
  assert.equal(await audio.play([69], 'single'), 'played');
  assert.ok(fake.stops.filter(time => time === -1).length >= 6);
  assert.deepEqual(fake.frequencies.slice(-2), [440, 880]);
  audio.stop();
  assert.ok(fake.stops.filter(time => time === -1).length >= 8);
  audio.dispose();
  assert.equal(fake.context.state, 'closed');
});

test('T12 音訊不支援及 Safari resume 拒絕可降級，取消尚未完成的 resume', async () => {
  const unavailable = new PianoAudio(() => { throw new Error('unsupported'); });
  assert.equal(await unavailable.play([60], 'single'), 'unavailable');
  const fake = fakeContext();
  fake.context.resume = async () => { throw new Error('denied'); };
  const audio = new PianoAudio(() => fake.context as unknown as AudioContext);
  assert.equal(await audio.play([60], 'single'), 'unavailable');
  fake.context.resume = async () => { fake.context.state = 'running'; };
  const pending = audio.play([60], 'single');
  audio.stop();
  assert.equal(await pending, 'cancelled');
  assert.equal(fake.starts.length, 0);
});
