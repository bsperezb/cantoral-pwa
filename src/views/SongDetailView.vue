<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { api, apiUrl } from '../services/apiClient.js';
import { youtubeWatchUrl } from '../services/youtube.js';
import { isMicSupported } from '../services/micSupport.js';
import { canManageSongMedia } from '../services/songPermissions.js';
import { useSongsStore } from '../stores/songs.store.js';
import { usePreferencesStore } from '../stores/preferences.store.js';
import { useAuthStore } from '../stores/auth.store.js';
import { useTranspose } from '../composables/useTranspose.js';
import { useChordNotation } from '../composables/useChordNotation.js';
import SongViewer from '../components/organisms/SongViewer.vue';
import SongQuickRecordSheet from '../components/organisms/SongQuickRecordSheet.vue';
import TransposeControl from '../components/organisms/TransposeControl.vue';
import BaseIcon from '../components/atoms/BaseIcon.vue';
import BaseButton from '../components/atoms/BaseButton.vue';

const props = defineProps({ id: { type: String, required: true } });
const songsStore = useSongsStore();
const prefs = usePreferencesStore();
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const canEdit = computed(() => auth.can('songs:edit'));
const canDelete = computed(() => auth.can('songs:delete'));

async function removeSong() {
  if (!canDelete.value) return;
  if (!window.confirm('¿Eliminar este canto definitivamente?')) return;
  try {
    await songsStore.deleteSong(props.id);
    router.push({ name: 'home' });
  } catch (err) {
    error.value = err?.message ?? 'No se pudo eliminar el canto.';
  }
}

const backTarget = computed(() => {
  const rep = route.query.rep;
  if (rep) {
    return {
      name: 'repertoire-present',
      params: { id: rep },
      query: {
        ...(route.query.moment != null ? { moment: route.query.moment } : {}),
        ...(route.query.team ? { team: route.query.team } : {}),
      },
    };
  }
  if (route.query.cat) return { name: 'category-songs', params: { slug: route.query.cat } };
  return { name: 'home' };
});
const backLabel = computed(() => {
  if (route.query.rep) return 'Volver al repertorio';
  return route.query.cat ? 'Volver a la categoría' : 'Volver';
});

const record = ref(null);
const loading = ref(true);
const error = ref(null);

const { semitones, up, down, reset, transposer } = useTranspose({
  initialKey: null,
});
const { notation, toggle: toggleNotation, converter } = useChordNotation(prefs.notation);

watch(notation, (v) => (prefs.notation = v));

const transform = computed(() => (chord) => {
  const transposed = transposer.value.transpose(chord);
  return converter.value.convert(transposed);
});

async function load() {
  loading.value = true;
  error.value = null;
  try {
    if (songsStore.manifest.length === 0) await songsStore.loadManifest();
    const rec = await songsStore.getSong(props.id);
    record.value = rec;
  } catch (err) {
    error.value = err.message;
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  if (!prefs.loaded) await prefs.load();
  notation.value = prefs.notation;
  await load();
});

watch(() => props.id, load);

// --- Referencia: enlace de YouTube y audio (arriba del canto, solo si existen) ---
const youtubeHref = computed(() =>
  record.value?.extra?.youtubeId ? youtubeWatchUrl(record.value.extra.youtubeId) : ''
);
const audioSrc = computed(() =>
  record.value?.extra?.audio?.url ? apiUrl(record.value.extra.audio.url) : ''
);

// --- Grabación rápida del audio (solo quien puede gestionar el audio de ESTE canto y con micrófono) ---
const canRecord = computed(
  () =>
    isMicSupported() &&
    record.value?.extra?.backendId != null &&
    canManageSongMedia(auth, record.value.extra.createdById)
);
const recordOpen = ref(false);
const mediaNotice = ref('');
let noticeTimer = null;

async function onAudioSaved() {
  recordOpen.value = false;
  try {
    record.value = await songsStore.getSong(props.id); // trae el audio nuevo (updated_at cambió)
  } catch {
    /* el audio ya se guardó; si no se puede refrescar, aparecerá al recargar */
  }
  mediaNotice.value = 'Audio guardado.';
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (mediaNotice.value = ''), 4000);
}
onBeforeUnmount(() => clearTimeout(noticeTimer));

// --- Autoría (visible para todos) e historial de ediciones (solo songs:audit) ---
const createdBy = computed(() => record.value?.extra?.createdByName || 'Administrador');
const createdAt = computed(() => record.value?.extra?.createdAt ?? null);
const canAudit = computed(() => auth.can('songs:audit'));
const edits = ref([]);

const CHANGE_LABELS = {
  title: 'Título',
  artist: 'Artista',
  songKey: 'Tono',
  body: 'Letra y acordes',
  categories: 'Categorías',
  status: 'Estado',
  language: 'Idioma',
};
const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' }) : '';
const describeChanges = (changes) => (changes ?? []).map((c) => CHANGE_LABELS[c] ?? c).join(', ');

async function loadHistory() {
  edits.value = [];
  const id = record.value?.extra?.backendId;
  if (!canAudit.value || id == null) return;
  try {
    edits.value = (await api.get(`/songs/${id}/history`)).edits ?? [];
  } catch {
    /* sin red o sin permiso: el historial es opcional */
  }
}
watch([record, canAudit], loadHistory);
</script>

<template>
  <div class="song-detail">
    <nav class="song-detail__nav">
      <RouterLink :to="backTarget" class="song-detail__back" :aria-label="backLabel">
        <BaseIcon name="back" :size="20" />
        <span>{{ backLabel }}</span>
      </RouterLink>

      <div v-if="canEdit || canDelete" class="song-detail__actions">
        <BaseButton
          v-if="canEdit"
          variant="secondary"
          size="sm"
          @click="router.push({ name: 'song-edit', params: { id: props.id } })"
        >
          <BaseIcon name="pencil" :size="16" />
          Editar
        </BaseButton>
        <BaseButton
          v-if="canDelete"
          variant="danger"
          size="sm"
          aria-label="Eliminar canto"
          @click="removeSong"
        >
          <BaseIcon name="trash" :size="16" />
        </BaseButton>
      </div>
    </nav>

    <p v-if="loading" class="song-detail__status">Cargando canto…</p>
    <p v-else-if="error" class="song-detail__status song-detail__status--error">{{ error }}</p>

    <template v-else-if="record">
      <div v-if="youtubeHref || audioSrc || canRecord" class="song-detail__reference">
        <a
          v-if="youtubeHref"
          :href="youtubeHref"
          target="_blank"
          rel="noopener noreferrer"
          class="song-detail__yt"
        >
          <BaseIcon name="play" :size="16" />
          Escuchar en YouTube
        </a>
        <audio
          v-if="audioSrc"
          :src="audioSrc"
          class="song-detail__audio"
          controls
          preload="none"
          aria-label="Audio de referencia del canto"
        />
        <BaseButton v-if="canRecord" variant="secondary" size="sm" @click="recordOpen = true">
          <BaseIcon name="mic" :size="16" />
          Grabar audio
        </BaseButton>
        <p v-if="mediaNotice" class="song-detail__notice" role="status">{{ mediaNotice }}</p>
      </div>

      <SongQuickRecordSheet
        v-if="canRecord"
        :open="recordOpen"
        :song-id="record.extra.backendId"
        :replacing="!!audioSrc"
        @close="recordOpen = false"
        @saved="onAudioSaved"
      />

      <div class="song-detail__toolbar">
        <TransposeControl
          :semitones="semitones"
          :notation="notation"
          @up="up"
          @down="down"
          @reset="reset"
          @toggle-notation="toggleNotation"
        />
      </div>
      <SongViewer :song="record.parsed" :transform="transform" />

      <footer class="song-detail__credits">
        <p class="song-detail__created">
          Creado por <strong>{{ createdBy }}</strong
          ><template v-if="createdAt"> · {{ fmtDate(createdAt) }}</template>
        </p>
        <details v-if="canAudit" class="song-detail__history">
          <summary>Historial de ediciones ({{ edits.length }})</summary>
          <ol v-if="edits.length" class="song-detail__edits">
            <li v-for="e in edits" :key="e.id">
              <strong>{{ e.userName }}</strong> · {{ fmtDate(e.createdAt) }}
              <span class="song-detail__changes">— {{ describeChanges(e.changes) }}</span>
            </li>
          </ol>
          <p v-else class="song-detail__none">Este canto no tiene ediciones registradas.</p>
        </details>
      </footer>
    </template>
  </div>
</template>

<style scoped>
.song-detail {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
.song-detail__nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding-block: var(--space-1);
}
.song-detail__actions {
  display: inline-flex;
  gap: var(--space-2);
}
.song-detail__back {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-md);
}
.song-detail__back:hover {
  background: var(--color-surface-2);
}
.song-detail__toolbar {
  position: sticky;
  top: 64px;
  z-index: 5;
  display: flex;
  justify-content: center;
  padding-block: var(--space-2);
  background: color-mix(in srgb, var(--color-bg) 90%, transparent);
  backdrop-filter: blur(6px);
  @media (max-width: 768px) {
    top: 52px;
  }
}
.song-detail__status {
  text-align: center;
  padding-block: var(--space-6);
  color: var(--color-text-muted);
}
.song-detail__status--error {
  color: var(--color-danger);
}

.song-detail__credits {
  margin-top: var(--space-6);
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-border);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
.song-detail__created {
  margin: 0;
}
.song-detail__history {
  margin-top: var(--space-2);
}
.song-detail__history summary {
  cursor: pointer;
  min-height: 44px;
  display: flex;
  align-items: center;
  font-weight: 600;
  color: var(--color-text);
}
.song-detail__edits {
  margin: var(--space-2) 0 0;
  padding-left: var(--space-5);
  display: grid;
  gap: var(--space-2);
}
.song-detail__none {
  margin: var(--space-2) 0 0;
}

.song-detail__reference {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}
.song-detail__yt {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-height: 44px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-primary);
  color: var(--color-primary-contrast);
  font-weight: 600;
  font-size: var(--font-size-sm);
}
.song-detail__yt:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.song-detail__audio {
  flex: 1 1 220px;
  min-width: 0;
  height: 40px;
}
.song-detail__notice {
  flex-basis: 100%;
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-success);
}
</style>
