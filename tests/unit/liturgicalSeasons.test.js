import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  LITURGICAL_SEASONS,
  seasonBySlug,
  seasonVars,
} from '../../src/services/liturgicalSeasons.js';
import SeasonChip from '../../src/components/atoms/SeasonChip.vue';
import { mountView } from './_mountView.js';

const SLUGS = ['adviento', 'navidad', 'ordinario', 'cuaresma', 'semana-santa', 'pascua'];

describe('catálogo de tiempos litúrgicos', () => {
  it('son los seis tiempos, en el orden del año litúrgico y sin repetirse', () => {
    expect(LITURGICAL_SEASONS.map((s) => s.slug)).toEqual(SLUGS);
    expect(LITURGICAL_SEASONS.map((s) => s.order)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(SLUGS).size).toBe(6);
    for (const s of LITURGICAL_SEASONS) expect(s.name.trim().length).toBeGreaterThan(0);
  });

  it('seasonBySlug devuelve el tiempo o null (también con null, undefined o un slug desconocido)', () => {
    expect(seasonBySlug('cuaresma').name).toBe('Cuaresma');
    expect(seasonBySlug('semana-santa').name).toBe('Semana Santa');
    expect(seasonBySlug('pentecostes')).toBeNull();
    expect(seasonBySlug(null)).toBeNull();
    expect(seasonBySlug(undefined)).toBeNull();
  });

  it('seasonVars apunta a los tokens CSS del tiempo', () => {
    expect(seasonVars('semana-santa')).toEqual({
      dot: 'var(--season-semana-santa-dot)',
      ink: 'var(--season-semana-santa-ink)',
    });
  });
});

// ---- Los colores se verifican contra el CSS real: nadie puede dejar un tiempo ilegible sin que falle ----

// Los tests corren desde la raíz del proyecto (en jsdom `import.meta.url` no es una URL de archivo).
const css = readFileSync(resolve(process.cwd(), 'src/assets/styles/_variables.css'), 'utf8');

/** Bloque de CSS que empieza en `marker` y acaba en la primera llave de cierre con la sangría dada. */
function block(marker, closeIndent = '') {
  const start = css.indexOf(marker);
  if (start < 0) throw new Error(`No se encontró ${marker}`);
  return css.slice(start, css.indexOf(`\n${closeIndent}}`, start));
}
const tokens = (blk) =>
  Object.fromEntries(
    [...blk.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]])
  );

const THEMES = {
  claro: tokens(block(':root {')),
  oscuro: tokens(block(":root[data-theme='dark'] {")),
  'oscuro (automático)': tokens(block("  :root[data-theme='auto'] {", '  ')),
};

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('colores litúrgicos en el CSS', () => {
  describe.each(Object.entries(THEMES))('tema %s', (_name, t) => {
    it('define punto y tinta para cada tiempo', () => {
      for (const slug of SLUGS) {
        expect(t[`season-${slug}-dot`], `season-${slug}-dot`).toMatch(/^#[0-9a-f]{6}$/i);
        expect(t[`season-${slug}-ink`], `season-${slug}-ink`).toMatch(/^#[0-9a-f]{6}$/i);
      }
    });

    it.each(SLUGS)(
      'la tinta de %s tiene contraste ≥ 4,5:1 sobre la superficie y el fondo',
      (slug) => {
        const ink = t[`season-${slug}-ink`];
        expect(contrast(ink, t['color-surface'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(ink, t['color-bg'])).toBeGreaterThanOrEqual(4.5);
      }
    );
  });

  it('el tema oscuro automático usa los mismos colores que el oscuro explícito', () => {
    for (const slug of SLUGS) {
      for (const part of ['dot', 'ink']) {
        const key = `season-${slug}-${part}`;
        expect(THEMES['oscuro (automático)'][key]).toBe(THEMES.oscuro[key]);
      }
    }
  });

  it('los tiempos que el año litúrgico distingue por color no se confunden (Navidad blanco ≠ Pascua dorado)', () => {
    for (const t of Object.values(THEMES)) {
      expect(t['season-navidad-dot'].toLowerCase()).not.toBe(t['season-pascua-dot'].toLowerCase());
    }
  });
});

describe('SeasonChip', () => {
  let mounted;
  afterEach(() => mounted?.unmount());

  it.each(LITURGICAL_SEASONS)(
    'muestra SIEMPRE el nombre de $slug (el color nunca va solo)',
    async (s) => {
      mounted = await mountView(SeasonChip, { props: { season: s.slug } });
      const chip = mounted.el.querySelector('.season-chip');
      expect(chip.textContent.trim()).toBe(s.name);
      expect(chip.getAttribute('style')).toContain(`--season-${s.slug}-ink`);
      expect(chip.getAttribute('style')).toContain(`--season-${s.slug}-dot`);
      // El punto es decorativo: lo que lee un lector de pantalla es el nombre.
      expect(chip.querySelector('.season-chip__dot').getAttribute('aria-hidden')).toBe('true');
    }
  );

  it.each([[null], [undefined], ['pentecostes']])(
    'sin tiempo válido (%s) no pinta nada',
    async (season) => {
      mounted = await mountView(SeasonChip, { props: { season } });
      expect(mounted.el.querySelector('.season-chip')).toBeNull();
    }
  );
});

describe('texto de acciones destructivas (--color-danger-ink)', () => {
  const pct = Number(
    css.match(/--color-danger-ink:\s*color-mix\(in srgb,\s*var\(--color-danger\)\s*(\d+)%/)[1]
  );
  const mix = (a, b, p) =>
    '#' +
    [1, 3, 5]
      .map((i) => {
        const v =
          parseInt(a.slice(i, i + 2), 16) * (p / 100) +
          parseInt(b.slice(i, i + 2), 16) * (1 - p / 100);
        return Math.round(v).toString(16).padStart(2, '0');
      })
      .join('');

  it.each(Object.entries(THEMES))(
    'en el tema %s llega a 4,5:1 (el rojo puro no, en oscuro)',
    (_n, t) => {
      const ink = mix(THEMES.claro['color-danger'], t['color-text'], pct);
      expect(contrast(ink, t['color-surface'])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(ink, t['color-bg'])).toBeGreaterThanOrEqual(4.5);
    }
  );

  it('el rojo puro SÍ falla sobre la superficie oscura (por eso existe la tinta)', () => {
    expect(contrast(THEMES.claro['color-danger'], THEMES.oscuro['color-surface'])).toBeLessThan(
      4.5
    );
  });
});
