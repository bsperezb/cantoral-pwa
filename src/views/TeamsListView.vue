<script setup>
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useTeamsStore } from '../stores/teams.store.js';
import TeamNotices from '../components/molecules/TeamNotices.vue';
import TeamNameSheet from '../components/molecules/TeamNameSheet.vue';
import BaseIcon from '../components/atoms/BaseIcon.vue';

const router = useRouter();
const store = useTeamsStore();

const creating = ref(false);
const ROLE_LABEL = { owner: 'Creador', editor: 'Edición', viewer: 'Lectura' };

onMounted(() => store.load());

function openCreate() {
  store.dismissError();
  creating.value = true;
}

async function create(name) {
  try {
    const team = await store.createTeam(name);
    creating.value = false;
    router.push({ name: 'team-detail', params: { id: team.id } });
  } catch {
    /* el mensaje queda en `store.actionError` y se muestra junto al campo */
  }
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
</script>

<template>
  <section class="teams">
    <header class="teams__head">
      <div>
        <h1 class="teams__title">Equipos de música</h1>
        <p class="teams__sub">Comparte repertorios con tu coro, ordenados por tiempo litúrgico.</p>
      </div>
      <button type="button" class="teams__cta" :disabled="store.offline" @click="openCreate">
        <BaseIcon name="plus" :size="16" />
        Crear equipo
      </button>
    </header>

    <TeamNotices />

    <p v-if="!store.loaded" class="teams__loading" role="status">Cargando equipos…</p>

    <div v-else-if="store.loadError && !store.teams.length" class="teams__empty">
      <button type="button" class="teams__retry" @click="store.load()">Reintentar</button>
    </div>

    <div v-else-if="!store.teams.length" class="teams__empty">
      <BaseIcon name="users" :size="40" />
      <h2>Aún no tienes equipos</h2>
      <p>
        Crea uno para compartir repertorios con tu coro, o pide a quien lo dirige que te agregue con
        tu correo.
      </p>
    </div>

    <ul v-else class="teams__list">
      <li v-for="t in store.sorted" :key="t.id">
        <RouterLink class="team" :to="{ name: 'team-detail', params: { id: t.id } }">
          <div class="team__main">
            <h2 class="team__name">{{ t.name }}</h2>
            <p class="team__meta">
              {{ plural(t.memberCount, 'persona', 'personas') }} ·
              {{ plural(t.repertoireCount, 'repertorio', 'repertorios') }}
              <template v-if="t.role !== 'owner'"> · De {{ t.ownerName }}</template>
            </p>
          </div>
          <span :class="['team__role', `team__role--${t.role}`]">{{ ROLE_LABEL[t.role] }}</span>
          <BaseIcon name="chevron-right" :size="18" />
        </RouterLink>
      </li>
    </ul>

    <TeamNameSheet
      :open="creating"
      title="Crear equipo"
      submit-label="Crear equipo"
      :busy="store.busy"
      :error="store.actionError"
      @close="creating = false"
      @save="create"
    />
  </section>
</template>

<style scoped>
.teams {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4);
  max-width: var(--content-max-width, 720px);
  margin: 0 auto;
  width: 100%;
}
.teams__head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  align-items: flex-start;
  justify-content: space-between;
}
.teams__title {
  margin: 0;
  font-size: var(--font-size-2xl);
  color: var(--color-text);
}
.teams__sub {
  margin: var(--space-1) 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  max-width: 46ch;
}
.teams__cta,
.teams__retry {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-primary);
  color: var(--color-primary-contrast);
  font-weight: 700;
}
.teams__cta:hover,
.teams__retry:hover {
  background: var(--color-primary-hover);
}
.teams__cta:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.teams__loading {
  margin: 0;
  color: var(--color-text-muted);
}
.teams__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-8) var(--space-4);
  text-align: center;
  color: var(--color-text-muted);
}
.teams__empty h2 {
  margin: 0;
  font-size: var(--font-size-lg);
  color: var(--color-text);
}
.teams__empty p {
  margin: 0;
  max-width: 40ch;
}
.teams__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
.team {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: 64px;
  padding: var(--space-3) var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  color: var(--color-text-muted);
  text-decoration: none;
  transition: background var(--transition-fast);
}
.team:hover {
  background: var(--color-surface-2);
}
.team:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.team__main {
  flex: 1;
  min-width: 0;
}
.team__name {
  margin: 0;
  font-size: var(--font-size-lg);
  font-weight: 700;
  color: var(--color-text);
  overflow-wrap: anywhere;
}
.team__meta {
  margin: 2px 0 0;
  font-size: var(--font-size-sm);
}
.team__role {
  flex: none;
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  border: 1px solid var(--color-border);
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text);
}
.team__role--owner {
  border-color: var(--color-primary);
  color: var(--color-primary);
}
</style>
