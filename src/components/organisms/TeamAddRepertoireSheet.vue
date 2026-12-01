<script setup>
// Agregar al equipo un repertorio PROPIO. El equipo agrupa por tiempo litúrgico: si el repertorio no tiene
// uno hay que elegirlo (se guarda en el repertorio); si se elige otro distinto, se avisa de que cambia
// también en la cuenta y en los demás equipos donde esté.
import { computed, ref, watch } from 'vue';
import { useRepertoiresStore } from '../../stores/repertoires.store.js';
import { useTeamsStore } from '../../stores/teams.store.js';
import { LITURGICAL_SEASONS } from '../../services/liturgicalSeasons.js';
import BottomSheet from '../molecules/BottomSheet.vue';
import SeasonChip from '../atoms/SeasonChip.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  team: { type: Object, required: true },
  presetSeason: { type: String, default: null }, // el "+" de una sección ya trae su tiempo
});
const emit = defineEmits(['close', 'added']);

const repertoires = useRepertoiresStore();
const teams = useTeamsStore();

const selectedId = ref(null);
const season = ref('');

// Mis repertorios que todavía no están en este equipo.
const available = computed(() => {
  const inTeam = new Set(props.team.repertoires.map((r) => r.id));
  return repertoires.sorted.filter((r) => !inTeam.has(r.id));
});
const selected = computed(() => available.value.find((r) => r.id === selectedId.value) ?? null);
const needsSeason = computed(() => selected.value && !selected.value.liturgicalSeason);
const changesSeason = computed(
  () =>
    selected.value?.liturgicalSeason &&
    season.value &&
    season.value !== selected.value.liturgicalSeason
);
const canSubmit = computed(() => selected.value && season.value !== '' && !teams.busy);

watch(
  () => props.open,
  async (v) => {
    if (!v) return;
    selectedId.value = null;
    season.value = props.presetSeason ?? '';
    teams.dismissError();
    if (!repertoires.loaded) await repertoires.load();
  }
);

function choose(rep) {
  selectedId.value = rep.id;
  season.value = rep.liturgicalSeason ?? props.presetSeason ?? '';
}

async function submit() {
  if (!canSubmit.value) return;
  const rep = selected.value;
  try {
    await teams.addRepertoire(props.team.id, {
      repertoireId: rep.id,
      liturgicalSeason: season.value === (rep.liturgicalSeason ?? '') ? undefined : season.value,
    });
    emit('added');
    emit('close');
  } catch {
    /* el mensaje queda en `teams.actionError`, que se muestra en el sheet */
  }
}
</script>

<template>
  <BottomSheet :open="open" title="Agregar repertorio" @close="emit('close')">
    <p v-if="!available.length" class="empty">
      {{
        repertoires.items.length
          ? 'Todos tus repertorios ya están en este equipo.'
          : 'Aún no tienes repertorios. Crea uno en la pestaña Repertorios y vuelve aquí.'
      }}
    </p>

    <form v-else class="form" @submit.prevent="submit">
      <fieldset class="list">
        <legend class="label">Elige uno de tus repertorios</legend>
        <label v-for="rep in available" :key="rep.id" class="option">
          <input
            type="radio"
            name="repertoire"
            :value="rep.id"
            :checked="selectedId === rep.id"
            @change="choose(rep)"
          />
          <span class="option__name">{{ rep.name }}</span>
          <SeasonChip :season="rep.liturgicalSeason" />
        </label>
      </fieldset>

      <template v-if="selected">
        <label class="label" for="team-season">Tiempo litúrgico</label>
        <select id="team-season" v-model="season" class="select">
          <option value="" disabled>Elige un tiempo…</option>
          <option v-for="s in LITURGICAL_SEASONS" :key="s.slug" :value="s.slug">
            {{ s.name }}
          </option>
        </select>
        <p v-if="needsSeason" class="hint">
          El equipo agrupa los repertorios por tiempo litúrgico; se guardará también en el
          repertorio.
        </p>
        <p v-else-if="changesSeason" class="hint">
          Cambiarás el tiempo de este repertorio: se verá distinto en tu cuenta y en los demás
          equipos donde esté.
        </p>
      </template>

      <p v-if="teams.actionError" class="error" role="alert">{{ teams.actionError }}</p>
      <button type="submit" class="submit" :disabled="!canSubmit">
        {{ teams.busy ? 'Agregando…' : 'Agregar al equipo' }}
      </button>
    </form>
  </BottomSheet>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  border: 0;
  max-height: 40dvh;
  overflow-y: auto;
}
.label {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text);
  padding: 0;
}
.option {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 44px;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  cursor: pointer;
}
.option:has(input:checked) {
  border-color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
}
.option:has(input:focus-visible) {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.option__name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--color-text);
  font-weight: 600;
}
.select {
  min-height: 44px;
  padding: 0 var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg);
  color: var(--color-text);
  font: inherit;
}
.hint,
.empty {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.error {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text);
  border-left: 3px solid var(--color-danger);
  padding-left: var(--space-2);
}
.submit {
  min-height: 44px;
  margin-top: var(--space-2);
  border-radius: var(--radius-md);
  background: var(--color-primary);
  color: var(--color-primary-contrast);
  font-weight: 700;
}
.submit:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
