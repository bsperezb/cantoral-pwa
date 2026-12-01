import { describe, it, expect, afterEach } from 'vitest';
import SkipLink from '../../src/components/atoms/SkipLink.vue';
import { mountView } from './_mountView.js';

let mounted;
afterEach(() => {
  mounted?.unmount();
  mounted = null;
  document.body.innerHTML = '';
});

function addMain(attrs = '') {
  const main = document.createElement('main');
  main.id = 'contenido';
  main.innerHTML = '<button id="primero">Primero</button>';
  if (attrs) main.setAttribute(...attrs.split('='));
  document.body.appendChild(main);
  return main;
}

describe('SkipLink', () => {
  it('es un enlace "Saltar al contenido" hacia el id indicado (sirve también sin JavaScript)', async () => {
    mounted = await mountView(SkipLink, { props: { target: 'contenido' } });
    const a = mounted.el.querySelector('a');
    expect(a.textContent.trim()).toBe('Saltar al contenido');
    expect(a.getAttribute('href')).toBe('#contenido');
  });

  it('al activarlo lleva el foco al contenido (no al <body>) y vuelve enfocable un contenedor sin tabindex', async () => {
    const main = addMain();
    mounted = await mountView(SkipLink, { props: { target: 'contenido' } });

    mounted.el.querySelector('a').click();

    expect(document.activeElement).toBe(main);
    expect(main.getAttribute('tabindex')).toBe('-1'); // enfocable por código, fuera del orden de Tab
  });

  it('NO cambia la URL ni el historial (antes quedaba /#main-content)', async () => {
    addMain();
    mounted = await mountView(SkipLink, { props: { target: 'contenido' } });
    const before = location.href;
    const length = history.length;

    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    mounted.el.querySelector('a').dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(location.href).toBe(before);
    expect(history.length).toBe(length);
  });

  it('respeta un tabindex que el contenido ya tuviera', async () => {
    const main = addMain('tabindex=0');
    mounted = await mountView(SkipLink, { props: { target: 'contenido' } });
    mounted.el.querySelector('a').click();
    expect(main.getAttribute('tabindex')).toBe('0');
    expect(document.activeElement).toBe(main);
  });

  it('si el destino no existe no falla ni mueve el foco', async () => {
    mounted = await mountView(SkipLink, { props: { target: 'no-existe' } });
    const before = document.activeElement;
    expect(() => mounted.el.querySelector('a').click()).not.toThrow();
    expect(document.activeElement).toBe(before);
  });
});
