import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { federation } from '@module-federation/vite'
import { mfes } from './src/mfe.config'

const remotes = Object.fromEntries(
  mfes.map(m => [
    m.key,
    {
      type: 'module' as const,
      name: m.key,
      entry: m.remoteUrl,
    },
  ]),
)

export default defineConfig({
  plugins: [
    react(),
    federation({
      name: 'shell',
      remotes,
      dts: false,
      shared: {
        react: { singleton: true, requiredVersion: '^19.0.0' },
        'react-dom': { singleton: true, requiredVersion: '^19.0.0' },
        'react-router-dom': { singleton: true, requiredVersion: '^7.0.0' },
      },
    }),
  ],
  server: {
    port: 5000,
  },
})
