<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { parseSong } from '../services/parsers/index.js';
import { api } from '../services/apiClient.js';
import { splitNative, composeNative } from '../services/songDocument.js';
import { parseYoutubeId, youtubeWatchUrl } from '../services/youtube.js';
import { useAuthStore } from '../stores/auth.store.js';
import { useCategoriesStore } from '../stores/categories.store.js';
import { usePreferencesStore } from '../stores/preferences.store.js';
import SongViewer from '../components/organisms/SongViewer.vue';
import BaseButton from '../components/atoms/BaseButton.vue';
import BaseIcon from '../components/atoms/BaseIcon.vue';
import KeySelector from '../components/molecules/KeySelector.vue';
import CategoryMultiSelect from '../components/molecules/CategoryMultiSelect.vue';
import SongMediaFields from '../components/molecules/SongMediaFields.vue';

const props = defineProps({
  id: { type: String, default: null },
});

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();
const categoriesStore = useCategoriesStore();
const prefs = usePreferencesStore();

const MAX_LINE = 120; // máximo generoso de caracteres por línea (alineación de acordes)
// El cuerpo es solo letra y acordes: título, artista y tono van en el formulario.
const PLACEHOLDER = `[Verso]
G            Em
Escribe aquí la letra con los acordes encima

[Coro]
C            D
`;

// Metadatos (formulario) + cuerpo (textarea).
const title = ref('');
const artist = ref('');
const songKey = ref(null); // canónico en inglés: 'C', 'F#', 'Bbm'
const categories = ref([]); // slugs
const bodyRaw = ref('');
const status = ref('published');
// Frontmatter que el formulario no controla (capo, author…) y si el texto se guarda como nativo.
const preserved = ref([]);
const composeAsNative = ref(true);

// Referencia: enlace de YouTube y audio (el archivo se sube al guardar; el servidor lo recodifica).
const youtubeUrl = ref('');
const pendingAudio = ref(null); // File elegido, aún sin subir
const existingAudio = ref(null); // { url, bytes, seconds } ya guardado
const removeAudio = ref(false);
const uploading = ref(false);

const backendId = ref(null); // id numérico del backend (PUT/DELETE lo requieren)
const tab = ref('edit'); // 'edit' | 'preview'
const loading = ref(false);
const saving = ref(false);
const errorMsg = ref('');
const touched = reactive({ title: false, key: false });

const isEdit = computed(() => !!props.id);
const canDelete = computed(() => isEdit.value && auth.can('songs:delete'));

const titleMissing = computed(() => !title.value.trim());
const keyMissing = computed(() => !songKey.value);
const youtubeInvalid = computed(
  () => youtubeUrl.value.trim() !== '' && parseYoutubeId(youtubeUrl.value) === null
);

// Texto final que se guarda: nativo (frontmatter + cuerpo) o, en cantos laCuerda, el texto tal cual.
const documentText = computed(() =>
  composeAsNative.value
    ? composeNative(
        { title: title.value || ' ', artist: artist.value, songKey: songKey.value },
        preserved.value,
        bodyRaw.value
      )
    : bodyRaw.value
);

// Validación: líneas que exceden el máximo (1-indexadas).
const longLines = computed(() => {
  const out = [];
  bodyRaw.value.split('\n').forEach((line, i) => {
    if (line.length > MAX_LINE) out.push(i + 1);
  });
  return out;
});
const longestLine = computed(() =>
  bodyRaw.value.split('\n').reduce((m, l) => Math.max(m, l.length), 0)
);

// Vista previa parseada (tolerante a errores mientras se escribe); el formulario manda sobre el texto.
const preview = computed(() => {
  if (!bodyRaw.value.trim()) return null;
  try {
    const parsed = parseSong(documentText.value);
    return {
      ...parsed,
      metadata: {
        ...parsed.metadata,
        title: title.value.trim() || parsed.metadata.title,
        artist: artist.value.trim() || null,
        key: songKey.value,
      },
    };
  } catch {
    return null;
  }
});

// Al editar, no se puede guardar hasta tener el id numérico (PUT /songs/null si la carga falló).
const canSave = computed(
  () =>
    !saving.value &&
    !loading.value &&
    (!isEdit.value || backendId.value != null) &&
    !titleMissing.value &&
    !keyMissing.value &&
    !youtubeInvalid.value &&
    bodyRaw.value.trim().length > 0 &&
    longLines.value.length === 0
);

onMounted(async () => {
  if (!prefs.loaded) prefs.load();
  categoriesStore.load(true); // todas, incluidas las ocultas
  if (route.query.audioError) {
    errorMsg.value = `El canto se guardó, pero el audio no se pudo subir: ${route.query.audioError}. Vuelve a elegirlo y guarda de nuevo.`;
  }
  if (!isEdit.value) return;
  loading.value = true;
  try {
    const { song } = await api.get(`/songs/${props.id}`);
    title.value = song.title ?? '';
    artist.value = song.artistName ?? '';
    songKey.value = song.songKey ?? null;
    categories.value = (song.categories ?? []).map((c) => c.slug);
    youtubeUrl.value = song.youtubeId ? youtubeWatchUrl(song.youtubeId) : '';
    existingAudio.value = song.audio ?? null;
    status.value = song.status ?? 'published';
    backendId.value = song.id; // numérico, para PUT/DELETE
    const split = song.sourceFormat === 'native' ? splitNative(song.bodyRaw) : null;
    if (split) {
      preserved.value = split.preserved;
      bodyRaw.value = split.body;
    } else {
      // Cantos importados de laCuerda: se edita el texto original; el servidor toma los metadatos del formulario.
      composeAsNative.value = false;
      bodyRaw.value = song.bodyRaw ?? '';
    }
  } catch {
    errorMsg.value = 'No se pudo cargar el canto para editar.';
  } finally {
    loading.value = false;
  }
});

async function save() {
  if (!canSave.value) return;
  saving.value = true;
  errorMsg.value = '';
  const payload = {
    bodyRaw: documentText.value,
    title: title.value.trim(),
    artist: artist.value.trim(),
    songKey: songKey.value,
    categories: categories.value,
    status: status.value,
    youtubeUrl: youtubeUrl.value.trim(), // '' quita el enlace
  };

  let saved;
  try {
    saved = isEdit.value
      ? await api.put(`/songs/${backendId.value}`, payload)
      : await api.post('/songs', payload);
  } catch (err) {
    errorMsg.value = err?.details?.length
      ? err.details.map((d) => d.message).join(' · ')
      : (err?.message ?? 'No se pudo guardar el canto.');
    saving.value = false;
    return;
  }

  // El canto ya está guardado; ahora el audio (subir/reemplazar o quitar).
  const song = saved?.song;
  const songId = song?.id ?? backendId.value;
  try {
    if (pendingAudio.value) {
      uploading.value = true;
      await api.upload(`/songs/${songId}/audio`, pendingAudio.value);
    } else if (removeAudio.value && existingAudio.value) {
      await api.del(`/songs/${songId}/audio`);
    }
  } catch (err) {
    const reason = err?.message ?? 'error desconocido';
    if (isEdit.value) {
      errorMsg.value = `Se guardaron los cambios, pero el audio no se pudo subir: ${reason}.`;
    } else {
      // Canto nuevo: se abre su edición para reintentar el audio sin duplicar el canto.
      router.replace({
        name: 'song-edit',
        params: { id: song.slug },
        query: { audioError: reason },
      });
    }
    saving.value = false;
    uploading.value = false;
    return;
  }
  router.push({ name: 'home' });
}

async function remove() {
  if (!canDelete.value) return;
  if (!window.confirm('¿Eliminar este canto definitivamente?')) return;
  saving.value = true;
  try {
    await api.del(`/songs/${backendId.value}`);
    router.push({ name: 'home' });
  } catch (err) {
    errorMsg.value = err?.message ?? 'No se pudo eliminar el canto.';
    saving.value = false;
  }
}
</script>

<template>
  <section class="editor">
    <header class="editor__head">
      <h2>{{ isEdit ? 'Editar canto' : 'Crear canto' }}</h2>
      <div class="editor__tabs" role="tablist">
        <button
          type="button"
          :class="['editor__tab', { 'editor__tab--active': tab === 'edit' }]"
          role="tab"
          :aria-selected="tab === 'edit'"
          @click="tab = 'edit'"
        >
          Editar
        </button>
        <button
          type="button"
          :class="['editor__tab', { 'editor__tab--active': tab === 'preview' }]"
          role="tab"
          :aria-selected="tab === 'preview'"
          @click="tab = 'preview'"
        >
          Vista previa
        </button>
      </div>
    </header>

    <p v-if="loading" class="editor__hint">Cargando canto…</p>

    <div v-show="tab === 'edit'" class="editor__pane">
      <div class="editor__fields">
        <div class="field">
          <label class="field__label" for="song-title">
            Título <span class="field__req" aria-hidden="true">*</span>
          </label>
          <input
            id="song-title"
            v-model="title"
            class="field__input"
            type="text"
            maxlength="200"
            autocomplete="off"
            required
            aria-required="true"
            :aria-invalid="touched.title && titleMissing"
            :aria-describedby="touched.title && titleMissing ? 'song-title-err' : undefined"
            @blur="touched.title = true"
          />
          <p
            v-if="touched.title && titleMissing"
            id="song-title-err"
            class="field__error"
            role="alert"
          >
            El título es obligatorio.
          </p>
        </div>

        <div class="field">
          <label class="field__label" for="song-artist">Artista</label>
          <input
            id="song-artist"
            v-model="artist"
            class="field__input"
            type="text"
            maxlength="160"
            autocomplete="off"
          />
        </div>

        <div @focusout="touched.key = true">
          <KeySelector
            v-model="songKey"
            :notation="prefs.notation === 'english' ? 'english' : 'latin'"
            :invalid="touched.key && keyMissing"
          />
        </div>

        <CategoryMultiSelect v-model="categories" :options="categoriesStore.categories" />

        <SongMediaFields
          v-model:youtube-url="youtubeUrl"
          v-model:pending-file="pendingAudio"
          v-model:remove-existing="removeAudio"
          class="editor__media"
          :existing-audio="existingAudio"
          :disabled="saving"
        />
      </div>

      <textarea
        v-model="bodyRaw"
        class="editor__textarea"
        :placeholder="PLACEHOLDER"
        wrap="off"
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
        aria-label="Letra y acordes del canto"
      />
      <div class="editor__meta">
        <span
          :class="['editor__counter', { 'editor__counter--over': longLines.length > 0 }]"
          aria-live="polite"
        >
          Línea más larga: {{ longestLine }}/{{ MAX_LINE }}
        </span>
        <label class="editor__status">
          Estado
          <select v-model="status" class="editor__select">
            <option value="published">Publicado</option>
            <option value="draft">Borrador</option>
            <option value="archived">Archivado</option>
          </select>
        </label>
      </div>
      <p v-if="longLines.length" class="editor__warn" role="alert">
        Hay {{ longLines.length }} línea(s) que superan {{ MAX_LINE }} caracteres (línea
        {{ longLines.slice(0, 5).join(', ') }}<span v-if="longLines.length > 5">…</span>). Acórtalas
        para guardar.
      </p>
    </div>

    <div v-show="tab === 'preview'" class="editor__pane editor__pane--preview">
      <SongViewer v-if="preview" :song="preview" :transform="(c) => c" />
      <p v-else class="editor__hint">Escribe contenido válido para ver la vista previa.</p>
    </div>

    <p v-if="errorMsg" class="editor__error" role="alert">{{ errorMsg }}</p>

    <footer class="editor__actions">
      <BaseButton
        v-if="canDelete"
        variant="danger"
        :disabled="saving"
        aria-label="Eliminar canto"
        @click="remove"
      >
        <BaseIcon name="trash" :size="18" />
        Eliminar
      </BaseButton>
      <span class="editor__spacer" />
      <BaseButton variant="ghost" :disabled="saving" @click="router.back()">Cancelar</BaseButton>
      <BaseButton variant="primary" :disabled="!canSave" @click="save">
        {{
          saving
            ? uploading
              ? 'Subiendo audio…'
              : 'Guardando…'
            : isEdit
              ? 'Guardar cambios'
              : 'Crear canto'
        }}
      </BaseButton>
    </footer>
  </section>
</template>

<style scoped>
.editor {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}
.editor__head {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
.editor__head h2 {
  margin: 0;
}
.editor__tabs {
  display: inline-flex;
  gap: var(--space-1);
  background: var(--color-surface-2);
  padding: var(--space-1);
  border-radius: var(--radius-md);
  align-self: flex-start;
}
.editor__tab {
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-sm);
  font-weight: 600;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  min-height: 40px;
}
.editor__tab--active {
  background: var(--color-surface);
  color: var(--color-primary);
  box-shadow: var(--shadow-sm);
}
.editor__pane {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.editor__textarea {
  width: 100%;
  min-height: 50dvh;
  resize: vertical;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  padding: var(--space-3);
  font-family: var(--font-mono);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-loose);
  /* Sin wrap: las líneas largas hacen scroll horizontal y conservan la
     alineación de acordes/letra. */
  white-space: pre;
  overflow-x: auto;
  tab-size: 4;
}
.editor__textarea:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 20%, transparent);
}
.editor__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
}
.editor__counter {
  font-family: var(--font-mono);
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}
.editor__counter--over {
  color: var(--color-danger);
  font-weight: 700;
}
.editor__status {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.editor__select {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  padding: var(--space-2) var(--space-3);
  min-height: 40px;
}
.editor__pane--preview {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: var(--space-3);
  background: var(--color-surface);
  min-height: 40dvh;
}
.editor__hint {
  color: var(--color-text-muted);
  text-align: center;
  padding: var(--space-5);
}
.editor__warn {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--font-size-sm);
}
.editor__error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--font-size-sm);
}
.editor__actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  position: sticky;
  bottom: 0;
  padding: var(--space-3) 0;
  background: linear-gradient(to top, var(--color-bg) 70%, transparent);
}
.editor__spacer {
  flex: 1;
}

.editor__media {
  grid-column: 1 / -1;
}
.editor__fields {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
.field__label {
  font-size: var(--font-size-sm);
  font-weight: 500;
  color: var(--color-text-muted);
}
.field__req {
  color: var(--color-danger, #b91c1c);
}
.field__input {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  padding: var(--space-3) var(--space-4);
  font-size: var(--font-size-base);
  min-height: 44px;
}
.field__input:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 20%, transparent);
}
.field__input[aria-invalid='true'] {
  border-color: var(--color-danger, #b91c1c);
}
.field__error {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-danger, #b91c1c);
}
@media (min-width: 900px) {
  .editor__fields {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: start;
  }
}
</style>
