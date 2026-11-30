<script setup>
// Grabación rápida del audio de referencia desde el detalle del canto: grabar → escuchar → guardar o
// descartar. La grabación vive aquí hasta que se guarda o se descarta: un error de subida NO la pierde.
import { onBeforeUnmount, ref, watch } from 'vue';
import { api } from '../../services/apiClient.js';
import BottomSheet from '../molecules/BottomSheet.vue';
import AudioRecorder from '../molecules/AudioRecorder.vue';
import BaseButton from '../atoms/BaseButton.vue';
import BaseIcon from '../atoms/BaseIcon.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  // id del backend (PUT /songs/:id/audio). La API lo devuelve como texto ("11": BIGINT), así que se admiten ambos.
  songId: { type: [Number, String], required: true },
  replacing: { type: Boolean, default: false }, // el canto ya tiene audio: este lo reemplaza
});
const emit = defineEmits(['close', 'saved']);

const file = ref(null);
const previewUrl = ref('');
const recording = ref(false);
const saving = ref(false);
const error = ref('');

function clear() {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = '';
  file.value = null;
  error.value = '';
}

function onRecorded(f) {
  clear();
  recording.value = false;
  file.value = f;
  previewUrl.value = URL.createObjectURL(f);
}

async function save() {
  if (!file.value || saving.value) return;
  saving.value = true;
  error.value = '';
  try {
    await api.upload(`/songs/${props.songId}/audio`, file.value);
    clear();
    emit('saved');
  } catch (err) {
    // Se conserva la grabación para reintentar; se muestra el motivo que da el servidor (413, 429, 400…).
    error.value = err?.details?.length
      ? err.details.map((d) => d.message).join(' ')
      : (err?.message ?? 'No se pudo guardar el audio.');
  } finally {
    saving.value = false;
  }
}

function discard() {
  if (saving.value) return;
  if (!window.confirm('¿Descartar esta grabación?')) return;
  clear();
}

function close() {
  if (saving.value) return;
  if (
    (file.value || recording.value) &&
    !window.confirm('Tienes una grabación sin guardar. ¿Descartarla?')
  ) {
    return;
  }
  clear();
  emit('close');
}

// Si el padre cierra el sheet (p. ej. tras guardar), no queda nada en memoria.
watch(
  () => props.open,
  (v) => {
    if (!v) {
      clear();
      recording.value = false;
    }
  }
);
onBeforeUnmount(clear);
</script>

<template>
  <BottomSheet :open="open" title="Grabar audio de referencia" @close="close">
    <p class="qr__hint">
      Graba la melodía con el micrófono (máximo 6 minutos). Mantén la pantalla encendida mientras
      grabas.
      <strong v-if="replacing">Este audio reemplazará al que ya tiene el canto.</strong>
    </p>

    <div v-if="!file" class="qr__rec">
      <AudioRecorder
        :disabled="saving"
        @recorded="onRecorded"
        @recording-change="recording = $event"
      />
    </div>

    <template v-else>
      <audio :src="previewUrl" class="qr__audio" controls aria-label="Escuchar la grabación" />
      <div class="qr__actions">
        <BaseButton variant="primary" :disabled="saving" @click="save">
          <BaseIcon name="check" :size="18" />
          {{ saving ? 'Guardando…' : 'Guardar' }}
        </BaseButton>
        <BaseButton variant="ghost" :disabled="saving" @click="discard">Descartar</BaseButton>
      </div>
    </template>

    <p v-if="error" class="qr__error" role="alert">{{ error }}</p>
  </BottomSheet>
</template>

<style scoped>
.qr__hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
.qr__rec {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}
.qr__audio {
  width: 100%;
  height: 44px;
}
.qr__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.qr__error {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-danger);
}
</style>
