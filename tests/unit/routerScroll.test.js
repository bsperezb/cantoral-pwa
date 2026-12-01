import { describe, it, expect } from 'vitest';
import { scrollBehavior, router } from '../../src/router/index.js';

const route = (path) => ({ path });

describe('scrollBehavior del router', () => {
  it('atrás/adelante vuelve exactamente a donde estabas', () => {
    const saved = { left: 0, top: 480 };
    expect(scrollBehavior(route('/'), route('/canto/a'), saved)).toBe(saved);
  });

  it('una pantalla nueva empieza arriba (no a media altura)', () => {
    expect(scrollBehavior(route('/canto/a'), route('/'), null)).toEqual({ top: 0 });
    expect(scrollBehavior(route('/equipos/3'), route('/equipos'), null)).toEqual({ top: 0 });
  });

  it('un cambio solo de query en la misma ruta no mueve la página (p. ej. ?moment= en la presentación)', () => {
    const present = route('/repertorios/x/presentar');
    expect(scrollBehavior(present, present, null)).toBe(false);
  });

  it('el router lo tiene configurado', () => {
    expect(router.options.scrollBehavior).toBe(scrollBehavior);
  });
});
