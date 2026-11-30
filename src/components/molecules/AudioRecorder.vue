<script setup>
// Grabadora con el micrófono dentro de la app (MediaRecorder). SOLO aparece en un contexto seguro
// (HTTPS o localhost): sin eso el navegador no entrega el micrófono. Graba mono a ~32 kbps (el servidor
// lo recodifica igualmente) y entrega un File al padre, que lo sube al guardar el canto.
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { isMicSupported } from '../../services/micSupport.js';
import BaseButton from '../atoms/BaseButton.vue';
import BaseIcon from '../atoms/BaseIcon.vue';

const MAX_SECONDS = 6 * 60; // igual que el backend
const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];

defineProps({ disabled: { type: Boolean, default: false } });
// `recording-change`: el padre lo usa para no cerrar el sheet a mitad de una grabación sin avisar.
const emit = defineEmits(['recorded', 'recording-change']);

const supported = computed(() => isMicSupported());

const recording = ref(false);
const seconds = ref(0);
const error = ref('');
watch(recording, (v) => emit('recording-change', v));

let stream = null;
let recorder = null;
let chunks = [];
let timer = null;

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function releaseMic() {
  clearInterval(timer);
  timer = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}

async function start() {
  error.value = '';
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
  } catch (err) {
    error.value =
      err?.name === 'NotAllowedError'
        ? 'Permiso de micrófono denegado. Actívalo en los ajustes del navegador.'
        : err?.name === 'NotFoundError'
          ? 'No se encontró ningún micrófono.'
          : 'No se pudo acceder al micrófono.';
    return;
  }

  const mimeType = MIME_CANDIDATES.find((t) => MediaRecorder.isTypeSupported?.(t));
  recorder = new MediaRecorder(stream, {
    ...(mimeType ? { mimeType } : {}),
    audioBitsPerSecond: 32000,
  });
  chunks = [];
  recorder.ondataavailable = (e) => e.data?.size && chunks.push(e.data);
  recorder.onstop = () => {
    const type = recorder.mimeType || mimeType || 'audio/webm';
    const ext = type.includes('mp4') ? 'm4a' : 'webm';
    const blob = new Blob(chunks, { type });
    chunks = [];
    releaseMic();
    recording.value = false;
    if (blob.size) emit('recorded', new File([blob], `grabacion.${ext}`, { type }));
  };

  seconds.value = 0;
  recorder.start(1000);
  recording.value = true;
  timer = setInterval(() => {
    seconds.value += 1;
    if (seconds.value >= MAX_SECONDS) stop(); // tope: 6 minutos
  }, 1000);
}

function stop() {
  if (recorder && recorder.state !== 'inactive') recorder.stop();
}

onBeforeUnmount(() => {
  if (recorder && recorder.state !== 'inactive') {
    recorder.onstop = null; // descartar al salir de la pantalla
    recorder.stop();
  }
  releaseMic();
});
</script>

<template>
  <div v-if="supported" class="recorder">
    <BaseButton v-if="!recording" variant="secondary" :disabled="disabled" @click="start">
      <BaseIcon name="mic" :size="18" /> Grabar aquí
    </BaseButton>
    <BaseButton v-else variant="danger" @click="stop">
      <BaseIcon name="close" :size="18" /> Detener · {{ fmt(seconds) }}
    </BaseButton>
    <span class="visually-hidden" role="status" aria-live="polite">
      {{ recording ? 'Grabando' : '' }}
    </span>
    <p v-if="error" class="recorder__error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.recorder {
  display: contents; /* el botón se alinea con los demás de .media__actions */
}
.recorder__error {
  flex-basis: 100%;
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-danger, #b91c1c);
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
