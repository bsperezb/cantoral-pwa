import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { nextTick } from 'vue';
import { mountView } from './_mountView.js';
import AudioRecorder from '../../src/components/molecules/AudioRecorder.vue';

/** MediaRecorder falso: start/stop con dataavailable + stop, y registra las opciones recibidas. */
class FakeRecorder {
  static instances = [];
  static isTypeSupported = (t) => t === 'audio/webm;codecs=opus';
  constructor(stream, options) {
    this.stream = stream;
    this.options = options;
    this.state = 'inactive';
    this.mimeType = options.mimeType ?? '';
    FakeRecorder.instances.push(this);
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob([new Uint8Array(2000)]) });
    this.onstop?.();
  }
}

const track = () => ({ stop: vi.fn() });
let tracks;
let mounted;
const emitted = [];

async function mount() {
  mounted = await mountView(AudioRecorder, { props: { onRecorded: (f) => emitted.push(f) } });
  await nextTick();
  return mounted.el;
}
const btn = (el) => el.querySelector('button');

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  emitted.length = 0;
  FakeRecorder.instances = [];
  tracks = [track()];
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia: vi.fn(async () => ({ getTracks: () => tracks })) },
    configurable: true,
  });
  document.body.innerHTML = '';
});
afterEach(() => {
  mounted?.unmount();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('AudioRecorder', () => {
  it('sin contexto seguro (HTTP por IP) NO se muestra', async () => {
    Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true });
    const el = await mount();
    expect(btn(el)).toBeNull();
  });

  it('sin MediaRecorder o sin micrófono tampoco se muestra', async () => {
    vi.stubGlobal('MediaRecorder', undefined);
    expect(btn(await mount())).toBeNull();
  });

  it('graba, muestra el tiempo y al detener entrega un File mono ~32 kbps y suelta el micrófono', async () => {
    const el = await mount();
    expect(btn(el).textContent).toContain('Grabar aquí');

    btn(el).click();
    await vi.advanceTimersByTimeAsync(0);
    await nextTick();
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
    expect(FakeRecorder.instances[0].options).toMatchObject({
      mimeType: 'audio/webm;codecs=opus',
      audioBitsPerSecond: 32000,
    });

    await vi.advanceTimersByTimeAsync(3000);
    await nextTick();
    expect(btn(el).textContent).toContain('Detener · 0:03');

    btn(el).click();
    await nextTick();
    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toBeInstanceOf(File);
    expect(emitted[0].name).toBe('grabacion.webm');
    expect(emitted[0].type).toBe('audio/webm;codecs=opus');
    expect(emitted[0].size).toBeGreaterThan(0);
    expect(tracks[0].stop).toHaveBeenCalled(); // el micrófono queda libre
    expect(btn(el).textContent).toContain('Grabar aquí');
  });

  it('se detiene solo a los 6 minutos', async () => {
    const el = await mount();
    btn(el).click();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(6 * 60 * 1000 + 1000);
    await nextTick();
    expect(emitted).toHaveLength(1);
    expect(FakeRecorder.instances[0].state).toBe('inactive');
  });

  it.each([
    ['NotAllowedError', 'Permiso de micrófono denegado'],
    ['NotFoundError', 'No se encontró ningún micrófono'],
    ['OtroError', 'No se pudo acceder al micrófono'],
  ])('si getUserMedia falla (%s) muestra un aviso claro y no graba', async (name, text) => {
    navigator.mediaDevices.getUserMedia.mockRejectedValueOnce(
      Object.assign(new Error('x'), { name })
    );
    const el = await mount();
    btn(el).click();
    await vi.advanceTimersByTimeAsync(0);
    await nextTick();
    expect(el.querySelector('[role="alert"]').textContent).toContain(text);
    expect(FakeRecorder.instances).toHaveLength(0);
    expect(emitted).toHaveLength(0);
  });

  it('al salir de la pantalla en plena grabación se descarta y se suelta el micrófono', async () => {
    const el = await mount();
    btn(el).click();
    await vi.advanceTimersByTimeAsync(0);
    mounted.unmount();
    mounted = null;
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(emitted).toHaveLength(0);
    expect(el).toBeDefined();
  });
});
