<script setup>
// Autocompletar de selección múltiple para categorías. v-model = lista de slugs.
// Patrón combobox/listbox (ARIA 1.2): ↑/↓ navegan, Enter agrega, Esc cierra, Backspace quita la última.
import { ref, computed } from 'vue';
import { normalize } from '../../services/text.js';

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  options: { type: Array, default: () => [] }, // [{ slug, name }]
  label: { type: String, default: 'Categorías' },
  placeholder: { type: String, default: 'Escribe para buscar…' },
});
const emit = defineEmits(['update:modelValue']);

const uid = `cms-${Math.random().toString(36).slice(2, 8)}`;
const query = ref('');
const open = ref(false);
const active = ref(0);
const input = ref(null);

const selected = computed(() =>
  props.modelValue.map((slug) => props.options.find((o) => o.slug === slug) ?? { slug, name: slug })
);
const suggestions = computed(() => {
  const q = normalize(query.value.trim());
  return props.options.filter(
    (o) => !props.modelValue.includes(o.slug) && (!q || normalize(o.name).includes(q))
  );
});

function add(opt) {
  if (!opt) return;
  emit('update:modelValue', [...props.modelValue, opt.slug]);
  query.value = '';
  active.value = 0;
  input.value?.focus();
}
const remove = (slug) =>
  emit(
    'update:modelValue',
    props.modelValue.filter((s) => s !== slug)
  );

function onKey(e) {
  if (e.key === 'ArrowDown') {
    open.value = true;
    active.value = Math.min(active.value + 1, suggestions.value.length - 1);
    e.preventDefault();
  } else if (e.key === 'ArrowUp') {
    active.value = Math.max(active.value - 1, 0);
    e.preventDefault();
  } else if (e.key === 'Enter') {
    if (open.value && suggestions.value[active.value]) {
      add(suggestions.value[active.value]);
      e.preventDefault();
    }
  } else if (e.key === 'Escape') {
    // Con la lista visible, Escape solo la cierra: no debe llegar al sheet que contiene el campo.
    if (open.value && suggestions.value.length) e.stopPropagation();
    open.value = false;
  } else if (e.key === 'Backspace' && !query.value && props.modelValue.length) {
    remove(props.modelValue[props.modelValue.length - 1]);
  }
}
const onInput = () => {
  open.value = true;
  active.value = 0;
};
// Retrasa el cierre para que el clic en una opción llegue antes que el blur.
const onBlur = () => setTimeout(() => (open.value = false), 120);
</script>

<template>
  <div class="cms">
    <label class="cms__label" :for="`${uid}-input`">{{ label }}</label>
    <div class="cms__box" @click="input?.focus()">
      <span v-for="c in selected" :key="c.slug" class="cms__chip">
        {{ c.name }}
        <button
          type="button"
          class="cms__remove"
          :aria-label="`Quitar ${c.name}`"
          @click.stop="remove(c.slug)"
        >
          ×
        </button>
      </span>
      <input
        :id="`${uid}-input`"
        ref="input"
        v-model="query"
        class="cms__input"
        role="combobox"
        aria-autocomplete="list"
        :aria-expanded="open && suggestions.length > 0"
        :aria-controls="`${uid}-list`"
        :aria-activedescendant="open && suggestions.length ? `${uid}-opt-${active}` : undefined"
        autocomplete="off"
        :placeholder="modelValue.length ? '' : placeholder"
        @focus="open = true"
        @input="onInput"
        @keydown="onKey"
        @blur="onBlur"
      />
    </div>
    <ul v-show="open && suggestions.length" :id="`${uid}-list`" class="cms__list" role="listbox">
      <li
        v-for="(opt, i) in suggestions"
        :id="`${uid}-opt-${i}`"
        :key="opt.slug"
        role="option"
        class="cms__opt"
        :class="{ 'cms__opt--active': i === active }"
        :aria-selected="i === active"
        @mousedown.prevent="add(opt)"
      >
        {{ opt.name }}
      </li>
    </ul>
    <p v-if="open && !suggestions.length && query" class="cms__empty">
      Sin coincidencias. Las categorías se crean en la pestaña Categorías.
    </p>
  </div>
</template>

<style scoped>
.cms {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
.cms__label {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  font-weight: 500;
}
.cms__box {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  padding: var(--space-1) var(--space-2);
  min-height: 44px;
}
.cms__box:focus-within {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 20%, transparent);
}
.cms__chip {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  background: var(--color-primary);
  color: var(--color-primary-contrast);
  border-radius: var(--radius-full);
  padding: 2px var(--space-1) 2px var(--space-3);
  font-size: var(--font-size-sm);
  font-weight: 500;
}
.cms__remove {
  min-width: 28px;
  min-height: 28px;
  border-radius: 50%;
  color: inherit;
  font-size: 1.1rem;
  line-height: 1;
  cursor: pointer;
}
.cms__input {
  flex: 1 1 120px;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--color-text);
  font-size: var(--font-size-base);
  padding: var(--space-2) 0;
}
.cms__list {
  position: absolute;
  z-index: 20;
  top: 100%;
  left: 0;
  right: 0;
  margin: var(--space-1) 0 0;
  padding: var(--space-1);
  list-style: none;
  max-height: 220px;
  overflow-y: auto;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md, 0 8px 24px rgb(0 0 0 / 0.15));
}
.cms__opt {
  padding: var(--space-3);
  border-radius: var(--radius-sm);
  cursor: pointer;
  min-height: 44px;
  display: flex;
  align-items: center;
}
.cms__opt--active {
  background: var(--color-surface-2);
  color: var(--color-primary);
  font-weight: 600;
}
.cms__empty {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
</style>
