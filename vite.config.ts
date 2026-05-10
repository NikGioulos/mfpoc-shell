import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import federation from '@originjs/vite-plugin-federation'
import { mfes } from './src/mfe.config'

const remotes = Object.fromEntries(mfes.map(m => [m.key, m.remoteUrl]))

export default defineConfig({
  plugins: [
    react(),
    federation({
      name: 'shell',
      remotes,
      shared: ['react', 'react-dom', 'react-router-dom'],
    }),
  ],
  server: {
    port: 5000,
  },
})
