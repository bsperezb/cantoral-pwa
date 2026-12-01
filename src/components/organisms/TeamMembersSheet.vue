<script setup>
// Miembros del equipo. El creador agrega por correo (de un usuario ya registrado), cambia roles y quita
// gente; los demás ven los nombres y pueden salir. El correo de los miembros solo lo manda el servidor al
// creador. Roles: Edición (modifica los repertorios compartidos y agrega los suyos) o Lectura (solo ve).
import { ref, watch, computed } from 'vue';
import { useTeamsStore } from '../../stores/teams.store.js';
import BottomSheet from '../molecules/BottomSheet.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  team: { type: Object, required: true },
});
const emit = defineEmits(['close', 'left']);

const store = useTeamsStore();
const email = ref('');
const role = ref('viewer');
const isOwner = computed(() => props.team.role === 'owner');

const ROLE_LABEL = { editor: 'Edición', viewer: 'Lectura' };

watch(
  () => props.open,
  (v) => {
    if (!v) return;
    email.value = '';
    role.value = 'viewer';
    store.dismissError();
  }
);

async function add() {
  if (!email.value.trim()) return;
  try {
    await store.addMember(props.team.id, { email: email.value.trim(), role: role.value });
    email.value = '';
  } catch {
    /* el mensaje queda en `store.actionError`, junto al campo */
  }
}

async function changeRole(member, newRole) {
  try {
    await store.setMemberRole(props.team.id, member.userId, newRole);
  } catch {
    /* ver `actionError` */
  }
}

async function remove(member) {
  const ok = window.confirm(
    `¿Quitar a ${member.name} del equipo? Los repertorios que agregó dejarán de verse aquí, pero seguirán en su cuenta.`
  );
  if (!ok) return;
  try {
    await store.removeMember(props.team.id, member.userId);
  } catch {
    /* ver `actionError` */
  }
}

async function leave() {
  if (!window.confirm(`¿Salir de "${props.team.name}"?`)) return;
  try {
    await store.leave(props.team.id);
    emit('left');
  } catch {
    /* ver `actionError` */
  }
}
</script>

<template>
  <BottomSheet :open="open" title="Miembros del equipo" @close="emit('close')">
    <form v-if="isOwner" class="add" @submit.prevent="add">
      <label class="label" for="member-email">Correo de la persona</label>
      <input
        id="member-email"
        v-model="email"
        class="input"
        type="email"
        inputmode="email"
        autocomplete="off"
        autocapitalize="off"
        placeholder="correo@ejemplo.com"
        :aria-invalid="store.actionError ? 'true' : 'false'"
        :aria-describedby="store.actionError ? 'member-error' : 'member-hint'"
        required
      />
      <p id="member-hint" class="hint">Debe tener cuenta en el Cantoral.</p>

      <fieldset class="roles">
        <legend class="label">Permiso</legend>
        <label class="role">
          <input v-model="role" type="radio" name="role" value="viewer" />
          <span><strong>Lectura</strong> · ve y presenta los repertorios</span>
        </label>
        <label class="role">
          <input v-model="role" type="radio" name="role" value="editor" />
          <span><strong>Edición</strong> · además edita cantos y agrega los suyos</span>
        </label>
      </fieldset>

      <p v-if="store.actionError" id="member-error" class="error" role="alert">
        {{ store.actionError }}
      </p>
      <button type="submit" class="submit" :disabled="store.busy || !email.trim()">
        {{ store.busy ? 'Agregando…' : 'Agregar al equipo' }}
      </button>
    </form>

    <section aria-label="Personas del equipo">
      <h3 class="subtitle">Personas ({{ team.members.length + 1 }})</h3>
      <ul class="people">
        <li class="person">
          <div class="person__info">
            <span class="person__name">{{ team.owner.name }}</span>
            <span class="person__role">Creador</span>
          </div>
        </li>
        <li v-for="m in team.members" :key="m.userId" class="person">
          <div class="person__info">
            <span class="person__name">{{ m.name }}</span>
            <span v-if="m.email" class="person__mail">{{ m.email }}</span>
            <span v-if="!isOwner" class="person__role">{{ ROLE_LABEL[m.role] }}</span>
          </div>
          <div v-if="isOwner" class="person__actions">
            <select
              class="select"
              :aria-label="`Permiso de ${m.name}`"
              :value="m.role"
              :disabled="store.busy"
              @change="changeRole(m, $event.target.value)"
            >
              <option value="viewer">Lectura</option>
              <option value="editor">Edición</option>
            </select>
            <button
              type="button"
              class="quiet"
              :aria-label="`Quitar a ${m.name} del equipo`"
              :disabled="store.busy"
              @click="remove(m)"
            >
              Quitar
            </button>
          </div>
        </li>
      </ul>
      <p v-if="!isOwner && store.actionError" class="error" role="alert">
        {{ store.actionError }}
      </p>
      <button v-if="!isOwner" type="button" class="leave" :disabled="store.busy" @click="leave">
        Salir del equipo
      </button>
    </section>
  </BottomSheet>
</template>

<style scoped>
.add,
.roles {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.roles {
  margin: 0;
  padding: 0;
  border: 0;
}
.label {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text);
  padding: 0;
}
.input,
.select {
  min-height: 44px;
  padding: 0 var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg);
  color: var(--color-text);
  font: inherit;
}
.input[aria-invalid='true'] {
  border-color: var(--color-danger);
}
.hint {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.role {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 44px;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  color: var(--color-text);
  font-size: var(--font-size-sm);
  cursor: pointer;
}
.role:has(input:checked) {
  border-color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
}
.role:has(input:focus-visible) {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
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
  border-radius: var(--radius-md);
  background: var(--color-primary);
  color: var(--color-primary-contrast);
  font-weight: 700;
}
.submit:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.subtitle {
  margin: var(--space-2) 0;
  font-size: var(--font-size-sm);
  font-weight: 700;
  color: var(--color-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.people {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.person {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}
.person__info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.person__name {
  font-weight: 600;
  color: var(--color-text);
  overflow-wrap: anywhere;
}
.person__mail,
.person__role {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}
.person__actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.quiet {
  min-height: 44px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-danger-ink);
  font-weight: 600;
}
.quiet:hover {
  background: var(--color-surface-2);
}
.leave {
  width: 100%;
  min-height: 44px;
  margin-top: var(--space-3);
  border: 1px solid var(--color-danger);
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-danger-ink);
  font-weight: 700;
}
</style>
