<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { parseSong } from '../services/parsers/index.js';
import { api } from '../services/apiClient.js';
import { useAuthStore } from '../stores/auth.store.js';
import SongViewer from '../components/organisms/SongViewer.vue';
import BaseButton from '../components/atoms/BaseButton.vue';
import BaseIcon from '../components/atoms/BaseIcon.vue';

const props = defineProps({
  id: { type: String, default: null },
});

const router = useRouter();
const auth = useAuthStore();

const MAX_LINE = 120; // máximo generoso de caracteres por línea (alineación de acordes)
const PLACEHOLDER = `---
title: Nombre del canto
artist: Intérprete
key: G
tags: [adoracion]
---

[Verso]
G            Em
Escribe aquí la letra con los acordes encima
`;

const bodyRaw = ref('');
const status = ref('published');
const backendId = ref(null); // id numérico del backend (PUT/DELETE lo requieren)
const tab = ref('edit'); // 'edit' | 'preview'
const loading = ref(false);
const saving = ref(false);
const errorMsg = ref('');

const isEdit = computed(() => !!props.id);
const canDelete = computed(() => isEdit.value && auth.can('songs:delete'));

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

// Vista previa parseada (tolerante a errores mientras se escribe).
const preview = computed(() => {
  if (!bodyRaw.value.trim()) return null;
  try {
    return parseSong(bodyRaw.value);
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
    bodyRaw.value.trim().length > 0 &&
    longLines.value.length === 0
);

onMounted(async () => {
  if (!isEdit.value) return;
  loading.value = true;
  try {
    const { song } = await api.get(`/songs/${props.id}`);
    bodyRaw.value = song.bodyRaw ?? '';
    status.value = song.status ?? 'published';
    backendId.value = song.id; // numérico, para PUT/DELETE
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
  try {
    if (isEdit.value) {
      await api.put(`/songs/${backendId.value}`, { bodyRaw: bodyRaw.value, status: status.value });
    } else {
      await api.post('/songs', { bodyRaw: bodyRaw.value, status: status.value });
    }
    router.push({ name: 'home' });
  } catch (err) {
    errorMsg.value = err?.details?.length
      ? err.details.map((d) => d.message).join(' · ')
      : (err?.message ?? 'No se pudo guardar el canto.');
  } finally {
    saving.value = false;
  }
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
      <textarea
        v-model="bodyRaw"
        class="editor__textarea"
        :placeholder="PLACEHOLDER"
        wrap="off"
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
        aria-label="Contenido del canto (.song)"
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
        {{ saving ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear canto' }}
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
</style>
