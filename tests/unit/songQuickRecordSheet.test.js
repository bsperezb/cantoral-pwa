import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { nextTick } from 'vue';
import { mountView } from './_mountView.js';

vi.mock('../../src/services/apiClient.js', () => ({ api: { upload: vi.fn() } }));
const { api } = await import('../../src/services/apiClient.js');
const SongQuickRecordSheet = (
  await import('../../src/components/organisms/SongQuickRecordSheet.vue')
).default;

/** MediaRecorder falso: al detener entrega 2 KB. */
class FakeRecorder {
  static isTypeSupported = (t) => t === 'audio/webm;codecs=opus';
  constructor(stream, options) {
    this.state = 'inactive';
    this.mimeType = options.mimeType ?? '';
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

let mounted;
let events;
let confirmSpy;

const flush = async () => {
  await vi.advanceTimersByTimeAsync(0);
  await nextTick();
};
// El sheet va en un Teleport al <body>.
const buttons = () => [...document.body.querySelectorAll('button')];
const byText = (t) => buttons().find((b) => b.textContent.includes(t));

async function mount(props = {}) {
  mounted = await mountView(SongQuickRecordSheet, {
    props: {
      open: true,
      songId: 7,
      onSaved: () => events.push('saved'),
      onClose: () => events.push('close'),
      ...props,
    },
  });
  await flush();
}

async function recordOne() {
  byText('Grabar aquí').click();
  await flush();
  byText('Detener').click();
  await flush();
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  events = [];
  api.upload.mockReset();
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  URL.createObjectURL = vi.fn(() => 'blob:grabacion');
  URL.revokeObjectURL = vi.fn();
  confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] })) },
    configurable: true,
  });
  document.body.innerHTML = '';
});
afterEach(() => {
  mounted?.unmount();
  mounted = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  confirmSpy.mockRestore();
});

describe('SongQuickRecordSheet', () => {
  it('antes de grabar solo ofrece grabar; no hay nada que guardar', async () => {
    await mount();
    expect(byText('Grabar aquí')).toBeDefined();
    expect(byText('Guardar')).toBeUndefined();
    expect(document.body.querySelector('audio')).toBeNull();
  });

  it('avisa que reemplazará el audio existente solo cuando ya hay uno', async () => {
    await mount({ replacing: true });
    expect(document.body.textContent).toContain('reemplazará al que ya tiene');
    mounted.unmount();
    document.body.innerHTML = '';
    await mount({ replacing: false });
    expect(document.body.textContent).not.toContain('reemplazará al que ya tiene');
  });

  it('al detener la grabación permite ESCUCHARLA y ofrece Guardar y Descartar', async () => {
    await mount();
    await recordOne();

    const audio = document.body.querySelector('audio');
    expect(audio.getAttribute('src')).toBe('blob:grabacion');
    expect(byText('Guardar')).toBeDefined();
    expect(byText('Descartar')).toBeDefined();
    expect(api.upload).not.toHaveBeenCalled(); // nada se sube sin que el usuario guarde
  });

  it('Guardar sube el archivo a PUT /songs/:id/audio, avisa al padre y libera la grabación', async () => {
    api.upload.mockResolvedValue({});
    await mount();
    await recordOne();

    byText('Guardar').click();
    await flush();

    expect(api.upload).toHaveBeenCalledTimes(1);
    const [path, file] = api.upload.mock.calls[0];
    expect(path).toBe('/songs/7/audio');
    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe('grabacion.webm');
    expect(events).toEqual(['saved']);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:grabacion');
  });

  it('si la subida falla, NO pierde la grabación: muestra el motivo y permite reintentar', async () => {
    api.upload.mockRejectedValueOnce(
      Object.assign(new Error('Demasiadas subidas, intenta más tarde'), { status: 429 })
    );
    await mount();
    await recordOne();

    byText('Guardar').click();
    await flush();

    expect(document.body.querySelector('[role="alert"]').textContent).toContain(
      'Demasiadas subidas'
    );
    expect(document.body.querySelector('audio')).not.toBeNull(); // la grabación sigue ahí
    expect(events).toEqual([]);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();

    api.upload.mockResolvedValueOnce({});
    byText('Guardar').click(); // reintento con la MISMA grabación
    await flush();
    expect(api.upload).toHaveBeenCalledTimes(2);
    expect(api.upload.mock.calls[1][1]).toBe(api.upload.mock.calls[0][1]);
    expect(events).toEqual(['saved']);
  });

  it('acepta el id del canto como texto (la API devuelve BIGINT como "11") sin avisos de Vue', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    api.upload.mockResolvedValue({});
    await mount({ songId: '11' });
    await recordOne();
    byText('Guardar').click();
    await flush();

    expect(api.upload.mock.calls[0][0]).toBe('/songs/11/audio');
    expect(warn.mock.calls.flat().join(' ')).not.toContain('Invalid prop');
    warn.mockRestore();
  });

  it('muestra el detalle de validación del servidor cuando lo trae', async () => {
    api.upload.mockRejectedValueOnce(
      Object.assign(new Error('Datos inválidos'), {
        details: [{ message: 'El audio dura más de 6 minutos' }],
      })
    );
    await mount();
    await recordOne();
    byText('Guardar').click();
    await flush();
    expect(document.body.querySelector('[role="alert"]').textContent).toContain(
      'dura más de 6 minutos'
    );
  });

  it('mientras guarda no deja guardar dos veces', async () => {
    let resolveUpload;
    api.upload.mockReturnValue(new Promise((r) => (resolveUpload = r)));
    await mount();
    await recordOne();

    byText('Guardar').click();
    await flush();
    expect(byText('Guardando')).toBeDefined();
    byText('Guardando').click(); // botón deshabilitado: no dispara otra subida
    await flush();
    expect(api.upload).toHaveBeenCalledTimes(1);

    resolveUpload({});
    await flush();
    expect(events).toEqual(['saved']);
  });

  it('Descartar pide confirmación: si dice que no, conserva; si dice que sí, borra y vuelve a grabar', async () => {
    await mount();
    await recordOne();

    confirmSpy.mockReturnValueOnce(false);
    byText('Descartar').click();
    await flush();
    expect(document.body.querySelector('audio')).not.toBeNull();

    byText('Descartar').click();
    await flush();
    expect(document.body.querySelector('audio')).toBeNull();
    expect(byText('Grabar aquí')).toBeDefined();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:grabacion');
    expect(api.upload).not.toHaveBeenCalled();
  });

  it('cerrar con una grabación sin guardar pide confirmación', async () => {
    await mount();
    await recordOne();
    const close = () => document.body.querySelector('[aria-label="Cerrar"]').click();

    confirmSpy.mockReturnValueOnce(false);
    close();
    await flush();
    expect(events).toEqual([]);
    expect(document.body.querySelector('audio')).not.toBeNull();

    close();
    await flush();
    expect(events).toEqual(['close']);
  });

  it('cerrar a mitad de una grabación también pide confirmación (no se pierde por un toque fuera)', async () => {
    await mount();
    byText('Grabar aquí').click();
    await flush();
    expect(byText('Detener')).toBeDefined();

    confirmSpy.mockReturnValueOnce(false);
    document.body.querySelector('[aria-label="Cerrar"]').click();
    await flush();
    expect(events).toEqual([]);
    expect(byText('Detener')).toBeDefined(); // sigue grabando
  });

  it('cerrar sin nada grabado no molesta con confirmaciones', async () => {
    await mount();
    document.body.querySelector('[aria-label="Cerrar"]').click();
    await flush();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(events).toEqual(['close']);
  });
});
