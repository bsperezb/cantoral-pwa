<script setup>
// Selector del tono en 3 pasos: nota (Do–Si) + alteración (natural/sostenido/bemol) + modo (mayor/menor).
// v-model = tono canónico en inglés ('C#m') o null mientras no se elija nota.
import { ref, computed, watch } from 'vue';
import { NOTES, noteLabel, parseKey, composeKey, displayKey } from '../../services/songKey.js';

const props = defineProps({
  modelValue: { type: String, default: null },
  notation: { type: String, default: 'latin' }, // 'latin' | 'english'
  invalid: { type: Boolean, default: false },
});
const emit = defineEmits(['update:modelValue']);

const initial = parseKey(props.modelValue);
const note = ref(initial.note);
const accidental = ref(initial.accidental);
const minor = ref(initial.minor);

// Cambios externos (p. ej. al cargar el canto a editar).
watch(
  () => props.modelValue,
  (v) => {
    if (v === composeKey({ note: note.value, accidental: accidental.value, minor: minor.value }))
      return;
    const p = parseKey(v);
    note.value = p.note;
    accidental.value = p.accidental;
    minor.value = p.minor;
  }
);

function commit() {
  emit(
    'update:modelValue',
    composeKey({ note: note.value, accidental: accidental.value, minor: minor.value })
  );
}
const pickNote = (n) => ((note.value = n), commit());
const pickAccidental = (a) => ((accidental.value = a), commit());
const pickMinor = (m) => ((minor.value = m), commit());

const ACCIDENTALS = [
  { value: '', label: 'Natural', short: '♮' },
  { value: '#', label: 'Sostenido', short: '♯' },
  { value: 'b', label: 'Bemol', short: '♭' },
];

const preview = computed(() => {
  const key = composeKey({ note: note.value, accidental: accidental.value, minor: minor.value });
  return key ? displayKey(key, props.notation) : null;
});

/** Flechas ←/→ dentro de un grupo de radios (patrón WAI-ARIA). */
function arrows(e) {
  if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
  const group = [...e.currentTarget.querySelectorAll('[role="radio"]')];
  const i = group.indexOf(document.activeElement);
  const next = group[(i + (e.key === 'ArrowRight' ? 1 : -1) + group.length) % group.length];
  next.focus();
  next.click();
  e.preventDefault();
}
</script>

<template>
  <fieldset class="key-selector" :class="{ 'key-selector--invalid': invalid }">
    <legend class="key-selector__legend">
      Tono <span class="key-selector__req" aria-hidden="true">*</span>
      <span class="key-selector__preview" aria-live="polite">
        {{ preview ?? 'sin elegir' }}
      </span>
    </legend>

    <div class="key-selector__row" role="radiogroup" aria-label="Nota" @keydown="arrows">
      <button
        v-for="n in NOTES"
        :key="n"
        type="button"
        role="radio"
        class="key-selector__btn"
        :class="{ 'key-selector__btn--on': note === n }"
        :aria-checked="note === n"
        :tabindex="note === n || (!note && n === 'C') ? 0 : -1"
        @click="pickNote(n)"
      >
        {{ noteLabel(n, notation) }}
      </button>
    </div>

    <div class="key-selector__pair">
      <div class="key-selector__row" role="radiogroup" aria-label="Alteración" @keydown="arrows">
        <button
          v-for="a in ACCIDENTALS"
          :key="a.value"
          type="button"
          role="radio"
          class="key-selector__btn"
          :class="{ 'key-selector__btn--on': accidental === a.value }"
          :aria-checked="accidental === a.value"
          :aria-label="a.label"
          :tabindex="accidental === a.value ? 0 : -1"
          @click="pickAccidental(a.value)"
        >
          {{ a.short }}
        </button>
      </div>
      <div class="key-selector__row" role="radiogroup" aria-label="Modo" @keydown="arrows">
        <button
          type="button"
          role="radio"
          class="key-selector__btn key-selector__btn--wide"
          :class="{ 'key-selector__btn--on': !minor }"
          :aria-checked="!minor"
          :tabindex="!minor ? 0 : -1"
          @click="pickMinor(false)"
        >
          Mayor
        </button>
        <button
          type="button"
          role="radio"
          class="key-selector__btn key-selector__btn--wide"
          :class="{ 'key-selector__btn--on': minor }"
          :aria-checked="minor"
          :tabindex="minor ? 0 : -1"
          @click="pickMinor(true)"
        >
          Menor
        </button>
      </div>
    </div>
    <p v-if="invalid" class="key-selector__error" role="alert">Elige la nota del tono.</p>
  </fieldset>
</template>

<style scoped>
.key-selector {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  padding: var(--space-3);
  margin: 0;
  min-width: 0;
}
.key-selector--invalid {
  border-color: var(--color-danger, #b91c1c);
}
.key-selector__legend {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
  padding-inline: var(--space-1);
  font-size: var(--font-size-sm);
  font-weight: 500;
  color: var(--color-text-muted);
}
.key-selector__req {
  color: var(--color-danger, #b91c1c);
}
.key-selector__preview {
  margin-left: var(--space-2);
  font-weight: 700;
  color: var(--color-primary);
}
.key-selector__row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
}
.key-selector__pair {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}
.key-selector__btn {
  min-width: 44px;
  min-height: 44px;
  padding: 0 var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font-size: var(--font-size-base);
  font-weight: 600;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast),
    color var(--transition-fast);
}
.key-selector__btn--wide {
  min-width: 80px;
}
.key-selector__btn--on {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-primary-contrast);
}
.key-selector__btn:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.key-selector__error {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-danger, #b91c1c);
}
</style>
