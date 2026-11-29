import { describe, it, expect } from 'vitest';
import { parseKey, composeKey, isValidKey, displayKey, noteLabel, NOTES } from '../../src/services/songKey.js';

describe('songKey', () => {
  it.each([
    ['C', { note: 'C', accidental: '', minor: false }],
    ['C#m', { note: 'C', accidental: '#', minor: true }],
    ['Bb', { note: 'B', accidental: 'b', minor: false }],
    ['Ebm', { note: 'E', accidental: 'b', minor: true }],
  ])('parseKey(%s)', (key, expected) => expect(parseKey(key)).toEqual(expected));

  it('parseKey de vacío o inválido → sin nota', () => {
    for (const k of [null, undefined, '', 'H', 'FA', 'Dm7']) expect(parseKey(k).note).toBeNull();
  });

  it('composeKey es la inversa de parseKey para las 42 combinaciones', () => {
    for (const note of NOTES)
      for (const accidental of ['', '#', 'b'])
        for (const minor of [false, true]) {
          const key = composeKey({ note, accidental, minor });
          expect(isValidKey(key)).toBe(true);
          expect(parseKey(key)).toEqual({ note, accidental, minor });
        }
  });

  it('composeKey sin nota → null (tono no elegido)', () => {
    expect(composeKey({ note: null, accidental: '#', minor: true })).toBeNull();
  });

  it('displayKey respeta la notación elegida', () => {
    expect(displayKey('C#m', 'latin')).toBe('Do#m');
    expect(displayKey('C#m', 'english')).toBe('C#m');
    expect(displayKey('Bb', 'latin')).toBe('Sib');
    expect(displayKey(null, 'latin')).toBe('');
  });

  it('noteLabel', () => {
    expect(noteLabel('G', 'latin')).toBe('Sol');
    expect(noteLabel('G', 'english')).toBe('G');
  });
});
