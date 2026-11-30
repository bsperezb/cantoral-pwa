<script setup>
// Referencia del canto (opcional) en el editor: enlace de YouTube y audio.
// Audio: "Grabar con el celular" abre la grabadora nativa (input `capture`, funciona también por HTTP);
// "Elegir archivo" abre el selector. El archivo se sube al guardar y el servidor lo recodifica.
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { apiUrl } from '../../services/apiClient.js';
import { parseYoutubeId } from '../../services/youtube.js';
import BaseButton from '../atoms/BaseButton.vue';
import BaseIcon from '../atoms/BaseIcon.vue';
import AudioRecorder from './AudioRecorder.vue';

const MAX_BYTES = 6 * 1024 * 1024; // igual que el backend

const props = defineProps({
  youtubeUrl: { type: String, default: '' },
  pendingFile: { type: Object, default: null }, // File elegido y aún sin subir
  existingAudio: { type: Object, default: null }, // { url, bytes, seconds } ya guardado
  removeExisting: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
});
const emit = defineEmits(['update:youtubeUrl', 'update:pendingFile', 'update:removeExisting']);

const captureInput = ref(null);
const fileInput = ref(null);
const fileError = ref('');

const youtubeInvalid = computed(
  () => props.youtubeUrl.trim() !== '' && parseYoutubeId(props.youtubeUrl) === null
);

// Vista previa local del archivo elegido (se libera al cambiar o desmontar).
const previewUrl = ref('');
watch(
  () => props.pendingFile,
  (file) => {
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
    previewUrl.value = file ? URL.createObjectURL(file) : '';
  },
  { immediate: true }
);
onBeforeUnmount(() => previewUrl.value && URL.revokeObjectURL(previewUrl.value));

const savedSrc = computed(() =>
  props.existingAudio && !props.removeExisting ? apiUrl(props.existingAudio.url) : ''
);
const fmtSize = (b) =>
  b < 1024 * 1024 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`;
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Grabación hecha con el micrófono dentro de la app (solo con HTTPS): llega como File.
function onRecorded(file) {
  fileError.value = '';
  emit('update:pendingFile', file);
  emit('update:removeExisting', false);
}

function onPick(e) {
  const file = e.target.files?.[0];
  e.target.value = ''; // permite volver a elegir el mismo archivo
  fileError.value = '';
  if (!file) return;
  if (file.size > MAX_BYTES) {
    fileError.value = 'El archivo supera los 6 MB. Graba un audio más corto o elige otro.';
    return;
  }
  emit('update:pendingFile', file);
  emit('update:removeExisting', false);
}
</script>

<template>
  <fieldset class="media">
    <legend class="media__legend">Referencia (opcional)</legend>

    <div class="media__field">
      <label class="media__label" for="song-youtube">Enlace de YouTube</label>
      <input
        id="song-youtube"
        :value="youtubeUrl"
        class="media__input"
        type="url"
        inputmode="url"
        autocomplete="off"
        placeholder="https://www.youtube.com/watch?v=…"
        :aria-invalid="youtubeInvalid"
        :aria-describedby="youtubeInvalid ? 'song-youtube-err' : undefined"
        :disabled="disabled"
        @input="emit('update:youtubeUrl', $event.target.value)"
      />
      <p v-if="youtubeInvalid" id="song-youtube-err" class="media__error" role="alert">
        Pega un enlace de YouTube válido (youtube.com o youtu.be).
      </p>
    </div>

    <div class="media__field">
      <span class="media__label">Audio</span>

      <div v-if="pendingFile" class="media__audio">
        <p class="media__file">
          <BaseIcon name="music" :size="16" /> {{ pendingFile.name || 'Grabación' }} ·
          {{ fmtSize(pendingFile.size) }} <em>(se sube al guardar)</em>
        </p>
        <audio :src="previewUrl" controls preload="metadata" aria-label="Vista previa del audio" />
        <BaseButton
          variant="ghost"
          size="sm"
          :disabled="disabled"
          @click="emit('update:pendingFile', null)"
        >
          Descartar
        </BaseButton>
      </div>

      <div v-else-if="savedSrc" class="media__audio">
        <p class="media__file">
          <BaseIcon name="music" :size="16" /> Audio guardado ·
          {{ fmtTime(existingAudio.seconds ?? 0) }} · {{ fmtSize(existingAudio.bytes ?? 0) }}
        </p>
        <audio :src="savedSrc" controls preload="none" aria-label="Audio guardado del canto" />
        <BaseButton
          variant="danger"
          size="sm"
          :disabled="disabled"
          @click="emit('update:removeExisting', true)"
        >
          <BaseIcon name="trash" :size="16" /> Quitar audio
        </BaseButton>
      </div>

      <p v-else-if="existingAudio && removeExisting" class="media__hint" role="status">
        El audio se quitará al guardar.
        <button type="button" class="media__undo" @click="emit('update:removeExisting', false)">
          Deshacer
        </button>
      </p>

      <div class="media__actions">
        <AudioRecorder :disabled="disabled" @recorded="onRecorded" />
        <BaseButton variant="secondary" :disabled="disabled" @click="captureInput.click()">
          <BaseIcon name="music" :size="18" /> Grabar con el celular
        </BaseButton>
        <BaseButton variant="secondary" :disabled="disabled" @click="fileInput.click()">
          <BaseIcon name="arrow-up" :size="18" /> Elegir archivo
        </BaseButton>
      </div>
      <input
        ref="captureInput"
        class="media__hidden"
        type="file"
        accept="audio/*"
        capture
        tabindex="-1"
        @change="onPick"
      />
      <input
        ref="fileInput"
        class="media__hidden"
        type="file"
        accept="audio/*"
        tabindex="-1"
        @change="onPick"
      />
      <p class="media__hint">
        Máx. 6 MB y 6 minutos. Se guarda comprimido para ocupar poco espacio.
      </p>
      <p v-if="fileError" class="media__error" role="alert">{{ fileError }}</p>
    </div>
  </fieldset>
</template>

<style scoped>
.media {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  padding: var(--space-3);
  margin: 0;
  min-width: 0;
}
.media__legend {
  padding-inline: var(--space-1);
  font-size: var(--font-size-sm);
  font-weight: 500;
  color: var(--color-text-muted);
}
.media__field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.media__label {
  font-size: var(--font-size-sm);
  font-weight: 500;
  color: var(--color-text-muted);
}
.media__input {
  min-height: 44px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  padding: var(--space-3) var(--space-4);
  font-size: var(--font-size-base);
}
.media__input:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 20%, transparent);
}
.media__input[aria-invalid='true'] {
  border-color: var(--color-danger, #b91c1c);
}
.media__audio {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
}
.media__audio audio {
  width: 100%;
  height: 40px;
}
.media__file {
  margin: 0;
  display: flex;
  align-items: center;
  gap: var(--space-1);
  flex-wrap: wrap;
  font-size: var(--font-size-sm);
}
.media__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.media__hint {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.media__error {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-danger, #b91c1c);
}
.media__undo {
  color: var(--color-primary);
  text-decoration: underline;
  cursor: pointer;
  min-height: 44px;
}
.media__hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}
</style>
