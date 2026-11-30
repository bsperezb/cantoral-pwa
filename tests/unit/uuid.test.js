import { describe, it, expect, vi, afterEach } from 'vitest';
import { webcrypto } from 'node:crypto';
import { newId, isUuid } from '../../src/services/uuid.js';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => vi.unstubAllGlobals());

describe('newId', () => {
  it('devuelve un UUID v4 válido', () => {
    expect(newId()).toMatch(V4);
  });

  it('sin randomUUID (HTTP por IP) usa getRandomValues y sigue siendo un v4 válido y único', () => {
    vi.stubGlobal('crypto', { getRandomValues: (a) => webcrypto.getRandomValues(a) });
    const ids = Array.from({ length: 200 }, newId);
    for (const id of ids) expect(id).toMatch(V4);
    expect(new Set(ids).size).toBe(200);
  });

  it('sin crypto en absoluto usa Math.random y también es un v4 válido', () => {
    vi.stubGlobal('crypto', undefined);
    expect(newId()).toMatch(V4);
  });

  it('fija los bits de versión y variante aunque los bytes aleatorios sean todo 0x00 o todo 0xff', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: (a) => {
        a.fill(0x00);
        return a;
      },
    });
    expect(newId()).toBe('00000000-0000-4000-8000-000000000000');
    vi.stubGlobal('crypto', {
      getRandomValues: (a) => {
        a.fill(0xff);
        return a;
      },
    });
    expect(newId()).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
  });
});

describe('isUuid', () => {
  it('acepta UUID (también en mayúsculas)', () => {
    expect(isUuid('123e4567-e89b-42d3-a456-426614174000')).toBe(true);
    expect(isUuid('123E4567-E89B-42D3-A456-426614174000')).toBe(true);
  });

  it('rechaza ids antiguos de HTTP-por-IP y valores que no son texto', () => {
    expect(isUuid('r-lq3k2-ab12cd')).toBe(false);
    expect(isUuid('')).toBe(false);
    expect(isUuid('123e4567e89b42d3a456426614174000')).toBe(false);
    expect(isUuid(null)).toBe(false);
    expect(isUuid(undefined)).toBe(false);
    expect(isUuid(12345)).toBe(false);
  });
});
