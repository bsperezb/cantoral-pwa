<script setup>
// Un equipo: sus repertorios agrupados por tiempo litúrgico (en el orden del año litúrgico, solo los tiempos
// que tienen repertorios, y "Sin tiempo" al final). El color del tiempo va en la barra lateral y en el nombre
// del encabezado, y el nombre SIEMPRE se escribe (el color nunca va solo).
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useTeamsStore } from '../stores/teams.store.js';
import { useAuthStore } from '../stores/auth.store.js';
import { LITURGICAL_SEASONS, seasonVars } from '../services/liturgicalSeasons.js';
import TeamNotices from '../components/molecules/TeamNotices.vue';
import TeamNameSheet from '../components/molecules/TeamNameSheet.vue';
import TeamRepertoireCard from '../components/molecules/TeamRepertoireCard.vue';
import TeamAddRepertoireSheet from '../components/organisms/TeamAddRepertoireSheet.vue';
import TeamMembersSheet from '../components/organisms/TeamMembersSheet.vue';
import SeasonChip from '../components/atoms/SeasonChip.vue';
import BaseIcon from '../components/atoms/BaseIcon.vue';

const props = defineProps({ id: { type: String, required: true } });

const router = useRouter();
const store = useTeamsStore();
const auth = useAuthStore();

const team = computed(() => (store.current?.id === props.id ? store.current : null));
const ready = ref(false);
const isOwner = computed(() => team.value?.role === 'owner');
const canManage = computed(() => team.value && team.value.role !== 'viewer');
const ROLE_LABEL = { owner: 'Creador', editor: 'Edición', viewer: 'Lectura' };

const addOpen = ref(false);
const presetSeason = ref(null);
const membersOpen = ref(false);
const renameOpen = ref(false);

onMounted(async () => {
  store.dismissError();
  const found = await store.fetchTeam(props.id);
  ready.value = true;
  // 404: no existe o no eres parte (también tras quitarte). Si solo falló la red se muestra el error.
  if (!found && !store.loadError) router.replace({ name: 'teams' });
});

/** Grupos por tiempo litúrgico, en orden del año litúrgico; "Sin tiempo" (slug null) al final. */
const groups = computed(() => {
  if (!team.value) return [];
  const bySlug = new Map();
  for (const r of team.value.repertoires) {
    const key = r.liturgicalSeason ?? null;
    if (!bySlug.has(key)) bySlug.set(key, []);
    bySlug.get(key).push(r);
  }
  const ordered = LITURGICAL_SEASONS.filter((s) => bySlug.has(s.slug)).map((s) => ({
    slug: s.slug,
    name: s.name,
    items: bySlug.get(s.slug),
    style: { '--g-dot': seasonVars(s.slug).dot, '--g-ink': seasonVars(s.slug).ink },
  }));
  if (bySlug.has(null)) {
    ordered.push({ slug: null, name: 'Sin tiempo', items: bySlug.get(null), style: {} });
  }
  return ordered;
});

const anchor = (g) => `tiempo-${g.slug ?? 'ninguno'}`;
function jump(g) {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  document
    .getElementById(anchor(g))
    ?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

const mine = (entry) => String(entry.ownerId) === String(auth.user?.id);
const canEditEntry = (entry) => team.value.role !== 'viewer' || mine(entry);

const openAdd = (season = null) => {
  presetSeason.value = season;
  addOpen.value = true;
};
const go = (name, entry) =>
  router.push({ name, params: { id: entry.id }, query: { team: team.value.id } });

async function removeEntry(entry) {
  const owner = mine(entry) ? 'tu cuenta' : `la cuenta de ${entry.ownerName}`;
  if (!window.confirm(`¿Quitar "${entry.name}" del equipo? Seguirá en ${owner}.`)) return;
  try {
    await store.removeRepertoire(team.value.id, entry.id);
  } catch {
    /* el mensaje queda en `store.actionError` */
  }
}

async function rename(name) {
  try {
    await store.renameTeam(team.value.id, name);
    renameOpen.value = false;
  } catch {
    /* ver `actionError` */
  }
}

async function removeTeam() {
  const ok = window.confirm(
    `¿Eliminar el equipo "${team.value.name}"? Los repertorios no se borran: siguen en la cuenta de cada persona.`
  );
  if (!ok) return;
  try {
    await store.deleteTeam(team.value.id);
    router.replace({ name: 'teams' });
  } catch {
    /* ver `actionError` */
  }
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
</script>

<template>
  <section class="team">
    <header class="team__head">
      <button
        type="button"
        class="team__icon-btn"
        aria-label="Volver a mis equipos"
        @click="router.push({ name: 'teams' })"
      >
        <BaseIcon name="chevron-left" :size="22" />
      </button>
      <div v-if="team" class="team__title-wrap">
        <h1 class="team__title">{{ team.name }}</h1>
        <p class="team__sub">
          <span :class="['team__role', `team__role--${team.role}`]">{{
            ROLE_LABEL[team.role]
          }}</span>
          <span v-if="!isOwner">Creado por {{ team.owner.name }}</span>
        </p>
      </div>
    </header>

    <TeamNotices />

    <p v-if="!ready" class="team__loading" role="status">Cargando equipo…</p>

    <div v-else-if="!team" class="team__empty">
      <button type="button" class="team__btn team__btn--primary" @click="store.fetchTeam(id)">
        Reintentar
      </button>
    </div>

    <template v-else>
      <div class="team__toolbar">
        <button
          v-if="canManage"
          type="button"
          class="team__btn team__btn--primary"
          :disabled="store.offline"
          @click="openAdd()"
        >
          <BaseIcon name="plus" :size="16" />
          Agregar repertorio
        </button>
        <button type="button" class="team__btn" @click="membersOpen = true">
          <BaseIcon name="users" :size="16" />
          Miembros ({{ team.members.length + 1 }})
        </button>
      </div>

      <nav v-if="groups.length > 1" class="team__seasons" aria-label="Ir a un tiempo litúrgico">
        <button
          v-for="g in groups"
          :key="g.slug ?? 'none'"
          type="button"
          class="team__jump"
          @click="jump(g)"
        >
          <SeasonChip v-if="g.slug" :season="g.slug" />
          <span v-else class="team__none-chip">Sin tiempo</span>
        </button>
      </nav>

      <div v-if="!groups.length" class="team__empty">
        <BaseIcon name="list-music" :size="40" />
        <h2>Este equipo aún no tiene repertorios</h2>
        <p v-if="canManage">
          Agrega uno de los tuyos y se verá aquí, ordenado por tiempo litúrgico.
        </p>
        <p v-else>Cuando alguien agregue repertorios, los verás aquí.</p>
      </div>

      <section
        v-for="g in groups"
        :id="anchor(g)"
        :key="g.slug ?? 'none'"
        :class="['group', { 'group--none': !g.slug }]"
        :style="g.style"
        :aria-labelledby="`${anchor(g)}-title`"
      >
        <header class="group__head">
          <h2 :id="`${anchor(g)}-title`" class="group__title">
            <span v-if="g.slug" class="group__dot" aria-hidden="true" />
            {{ g.name }}
            <span class="group__count">({{ g.items.length }})</span>
          </h2>
          <button
            v-if="canManage && g.slug"
            type="button"
            class="group__add"
            :aria-label="`Agregar repertorio a ${g.name}`"
            :disabled="store.offline"
            @click="openAdd(g.slug)"
          >
            <BaseIcon name="plus" :size="18" />
          </button>
        </header>
        <ul class="group__list">
          <li v-for="r in g.items" :key="r.id">
            <TeamRepertoireCard
              :entry="r"
              :mine="mine(r)"
              :can-edit="canEditEntry(r)"
              @present="go('repertoire-present', r)"
              @edit="go('repertoire-edit', r)"
              @remove="removeEntry(r)"
            />
          </li>
        </ul>
      </section>

      <footer v-if="isOwner" class="team__owner">
        <button type="button" class="team__link" @click="renameOpen = true">
          Renombrar equipo
        </button>
        <button type="button" class="team__link team__link--danger" @click="removeTeam">
          Eliminar equipo
        </button>
      </footer>

      <TeamAddRepertoireSheet
        :open="addOpen"
        :team="team"
        :preset-season="presetSeason"
        @close="addOpen = false"
      />
      <TeamMembersSheet
        :open="membersOpen"
        :team="team"
        @close="membersOpen = false"
        @left="router.replace({ name: 'teams' })"
      />
      <TeamNameSheet
        :open="renameOpen"
        title="Renombrar equipo"
        :initial="team.name"
        :busy="store.busy"
        :error="store.actionError"
        @close="renameOpen = false"
        @save="rename"
      />
    </template>
  </section>
</template>

<style scoped>
.team {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4);
  max-width: var(--content-max-width, 720px);
  margin: 0 auto;
  width: 100%;
}
.team__head {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
}
.team__icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  min-width: 44px;
  min-height: 44px;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text);
}
.team__icon-btn:hover {
  background: var(--color-surface-2);
}
.team__title-wrap {
  min-width: 0;
}
.team__title {
  margin: 0;
  font-size: var(--font-size-2xl);
  color: var(--color-text);
  overflow-wrap: anywhere;
}
.team__sub {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin: var(--space-1) 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.team__role {
  padding: 2px var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text);
}
.team__role--owner {
  border-color: var(--color-primary);
  color: var(--color-primary);
}
.team__loading {
  margin: 0;
  color: var(--color-text-muted);
}
.team__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.team__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text);
  font-weight: 600;
}
.team__btn:hover {
  background: var(--color-surface-2);
}
.team__btn--primary {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-primary-contrast);
}
.team__btn--primary:hover {
  background: var(--color-primary-hover);
}
.team__btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Salto entre tiempos: fila con su PROPIO scroll horizontal (la página nunca se desborda). */
.team__seasons {
  display: flex;
  gap: var(--space-2);
  overflow-x: auto;
  padding-bottom: var(--space-1);
  scrollbar-width: thin;
}
.team__jump {
  flex: none;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 var(--space-1);
  background: transparent;
  border-radius: var(--radius-full);
}
.team__jump:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.team__none-chip {
  padding: 2px var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-muted);
}
.team__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-8) var(--space-4);
  text-align: center;
  color: var(--color-text-muted);
}
.team__empty h2 {
  margin: 0;
  font-size: var(--font-size-lg);
  color: var(--color-text);
}
.team__empty p {
  margin: 0;
  max-width: 40ch;
}

/* Grupo por tiempo: barra lateral de 4 px y nombre en la tinta del tiempo (contraste ≥ 4,5:1). */
.group {
  --g-ink: var(--color-text-muted);
  --g-dot: var(--color-border);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding-left: var(--space-3);
  border-left: 4px solid var(--g-ink);
  scroll-margin-top: var(--space-4);
}
.group__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}
.group__title {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0;
  font-size: var(--font-size-lg);
  color: var(--g-ink);
}
.group__dot {
  width: 12px;
  height: 12px;
  border-radius: var(--radius-full);
  background: var(--g-dot);
  box-shadow: 0 0 0 1px var(--g-ink);
}
.group__count {
  font-size: var(--font-size-sm);
  font-weight: 500;
  color: var(--color-text-muted);
}
.group__add {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--g-ink);
}
.group__add:hover {
  background: var(--color-surface-2);
}
.group__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
.team__owner {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-border);
}
.team__link {
  min-height: 44px;
  padding: 0 var(--space-2);
  background: transparent;
  color: var(--color-text);
  font-weight: 600;
  text-decoration: underline;
}
.team__link--danger {
  color: var(--color-danger-ink);
}
</style>
