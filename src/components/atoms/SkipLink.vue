<script setup>
// "Saltar al contenido": enlace de accesibilidad que solo se ve al enfocarlo con el teclado (Tab). Lleva el
// foco al contenido principal para que el siguiente Tab empiece ahí, sin recorrer antes el menú y la cabecera.
// No usa el hash de la URL (`/#main-content` ensuciaba el historial y dejaba el foco en el <body>) y su
// posición es `fixed` (relativa a la ventana): con `absolute` el navegador subía la página hasta arriba para
// mostrarlo.
const props = defineProps({ target: { type: String, required: true } }); // id del contenido, sin '#'

function go() {
  const el = document.getElementById(props.target);
  if (!el) return;
  // Un contenedor no es enfocable por defecto: `-1` permite enfocarlo por código sin meterlo en el orden de Tab.
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  el.focus();
}
</script>

<template>
  <a :href="`#${target}`" class="skip-link" @click.prevent="go"><slot>Saltar al contenido</slot></a>
</template>

<style scoped>
.skip-link {
  position: fixed;
  top: -56px;
  left: var(--space-2);
  padding: var(--space-2) var(--space-3);
  background: var(--color-primary);
  color: var(--color-primary-contrast);
  border-radius: var(--radius-md);
  font-weight: 600;
  z-index: 100;
  transition: top var(--transition-fast);
}
.skip-link:focus {
  top: var(--space-2);
}
</style>
