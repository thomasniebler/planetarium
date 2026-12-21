import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        scenario: resolve(import.meta.dirname, 'scenario.html'),
        galaxy: resolve(import.meta.dirname, 'galaxy.html'),
        localgroup: resolve(import.meta.dirname, 'localgroup.html'),
        swarm: resolve(import.meta.dirname, 'swarm.html'),
        meteors: resolve(import.meta.dirname, 'meteors.html'),
      },
    },
  },
  worker: { format: 'es' },
});
