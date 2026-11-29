// Tono (tonalidad) del canto. Formato canónico `^[A-G](#|b)?m?$` (inglés), el mismo que valida el backend.
// El selector del editor lo descompone en nota + alteración + modo; la vista lo muestra según la notación.
import { convertChord } from './chordEngine/NotationConverter.js';

export const NOTES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LATIN = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const KEY_RE = /^([A-G])(#|b)?(m)?$/;

/** Etiqueta de una nota raíz según la notación ('latin' | 'english'). */
export function noteLabel(note, notation = 'latin') {
  return notation === 'latin' ? LATIN[note] : note;
}

/** 'C#m' → { note: 'C', accidental: '#', minor: true }. Tono vacío/ inválido → nota null. */
export function parseKey(key) {
  const m = KEY_RE.exec(key ?? '');
  if (!m) return { note: null, accidental: '', minor: false };
  return { note: m[1], accidental: m[2] ?? '', minor: Boolean(m[3]) };
}

/** { note, accidental, minor } → 'C#m'; sin nota devuelve null (tono no elegido). */
export function composeKey({ note, accidental = '', minor = false }) {
  return note ? `${note}${accidental}${minor ? 'm' : ''}` : null;
}

export const isValidKey = (key) => KEY_RE.test(key ?? '');

/** Tono listo para mostrar: 'C#m' → 'Do#m' con notación latina. */
export function displayKey(key, notation = 'latin') {
  return isValidKey(key) ? convertChord(key, notation) : (key ?? '');
}
