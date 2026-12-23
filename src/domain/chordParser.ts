import { chordDefinitions, type ChordType } from './chordDefinitions.ts';
import { normalizeAccidentals, parseRoot } from './notes.ts';

export interface ChordRef {
  rootPitchClass: number;
  rootSpelling: string;
  type: ChordType;
}

export type ParseResult =
  | { ok: true; chord: ChordRef }
  | { ok: false; code: 'invalid-format' | 'unsupported'; message: string };

const suffixTypes = new Map<string, ChordType>();
for (const definition of Object.values(chordDefinitions)) {
  for (const suffix of [definition.suffix, ...definition.aliases]) {
    suffixTypes.set(normalizeAccidentals(suffix), definition.id);
  }
}

export function parseChord(input: string): ParseResult {
  const normalized = normalizeAccidentals(input.replace(/\s+/gu, ''));
  const match = /^([A-Ga-g][#b]?)(.*)$/u.exec(normalized);
  if (match) {
    const root = parseRoot(match[1])!;
    const suffix = match[2];
    const type = suffixTypes.get(suffix);
    if (type) {
      return { ok: true, chord: { rootPitchClass: root.pitchClass, rootSpelling: root.spelling, type } };
    }
    const slashIndex = suffix.indexOf('/');
    const slashChord = slashIndex >= 0 && suffixTypes.has(suffix.slice(0, slashIndex)) &&
      parseRoot(suffix.slice(slashIndex + 1)) !== null;
    if (slashChord || /^(?:[#b]|(?:dim|°|o)7$|(?:maj|min|[mM]|dom)?(?:6|9|11|13)$|(?:sus|add)\d+$)/u.test(suffix)) {
      return { ok: false, code: 'unsupported', message: '目前版本尚未支援此和弦。' };
    }
  }

  return { ok: false, code: 'invalid-format', message: '無法辨識和弦名稱，請確認輸入格式。' };
}
