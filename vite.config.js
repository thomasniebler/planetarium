import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  server: { proxy: { '/live': { target: 'http://localhost:8765', ws: true } } },      // npm start --prefix server
  build: {
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        galaxy: resolve(import.meta.dirname, 'galaxy.html'),
        localgroup: resolve(import.meta.dirname, 'localgroup.html'),
        swarm: resolve(import.meta.dirname, 'swarm.html'),
        meteors: resolve(import.meta.dirname, 'meteors.html'),
      },
    },
  },
  worker: { format: 'es' },
});
