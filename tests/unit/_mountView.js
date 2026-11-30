// Monta una vista real (Pinia + router en memoria) en jsdom, sin @vue/test-utils.
import { createApp, nextTick } from 'vue';
import { createPinia } from 'pinia';
import { createRouter, createMemoryHistory } from 'vue-router';

const stub = { template: '<div />' };

export async function mountView(Component, { path = '/', props = {}, routes = [] } = {}) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: stub },
      { path: '/categorias', name: 'categories', component: stub },
      { path: '/categorias/:slug', name: 'category-songs', component: stub },
      { path: '/canto/:id', name: 'song-detail', component: stub },
      ...routes,
    ],
  });
  router.push(path);
  await router.isReady();
  const el = document.createElement('div');
  document.body.appendChild(el);
  const app = createApp(Component, props);
  app.use(createPinia()).use(router);
  app.mount(el);
  await nextTick();
  return { el, app, router, unmount: () => (app.unmount(), el.remove()) };
}
