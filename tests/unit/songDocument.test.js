import { describe, it, expect } from 'vitest';
import { splitNative, composeNative } from '../../src/services/songDocument.js';
import { parseSong } from '../../src/services/parsers/index.js';

const ORIGINAL = `---
title: Como el Ciervo
artist: Marcos Witt
author: Marcos Witt
key: G
tempo: 70
capo: 2
tags:
  - adoracion
  - entrada
categories:
  comunion: [tranquilo]
source: https://ejemplo.org/x
---

[Verso]
G            Em
Como el ciervo busca las corrientes
`;

describe('songDocument', () => {
  it('splitNative separa cuerpo y conserva solo las claves que el formulario no controla', () => {
    const { preserved, body } = splitNative(ORIGINAL);
    expect(preserved).toEqual(['author: Marcos Witt', 'tempo: 70', 'capo: 2', 'source: https://ejemplo.org/x']);
    expect(body.startsWith('[Verso]')).toBe(true);
    expect(body).not.toContain('---');
  });

  it('splitNative devuelve null si no es formato nativo', () => {
    expect(splitNative('====\n| ARTISTA: X |')).toBeNull();
    expect(splitNative('[Verso]\nG\nletra')).toBeNull();
    expect(splitNative('---\ntitle: sin cierre')).toBeNull();
    expect(splitNative(null)).toBeNull();
  });

  it('composeNative produce un texto que el parser nativo lee con los mismos datos', () => {
    const { preserved, body } = splitNative(ORIGINAL);
    const text = composeNative({ title: 'Nuevo título', artist: 'Ana', songKey: 'D' }, preserved, body);
    const parsed = parseSong(text);
    expect(parsed.sourceFormat).toBe('native');
    expect(parsed.metadata).toMatchObject({
      title: 'Nuevo título',
      artist: 'Ana',
      key: 'D',
      tempo: 70, // clave preservada
      tags: [],
      categories: {},
    });
    expect(parsed.sections.length).toBeGreaterThan(0);
  });

  it('composeNative sin artista omite la clave', () => {
    const text = composeNative({ title: 'X', artist: '  ', songKey: 'C' }, [], '[Verso]\nC\nletra\n');
    expect(text).not.toMatch(/artist:/);
    expect(parseSong(text).metadata.artist).toBeNull();
  });

  it('entrecomilla valores con caracteres conflictivos (":" o "#")', () => {
    const text = composeNative({ title: 'Cristo: Rey #1', artist: '"Yo" soy', songKey: 'G' }, [], '[Verso]\nG\nx\n');
    expect(text).toContain('title: "Cristo: Rey #1"');
  });

  it('ida y vuelta: split → compose → split conserva cuerpo y claves', () => {
    const a = splitNative(ORIGINAL);
    const text = composeNative({ title: 'T', artist: 'A', songKey: 'G' }, a.preserved, a.body);
    const b = splitNative(text);
    expect(b.preserved).toEqual(a.preserved);
    expect(b.body.trim()).toBe(a.body.trim());
  });
});
