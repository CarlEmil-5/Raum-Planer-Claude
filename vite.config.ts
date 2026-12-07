import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative Pfade, damit der Build auch in einem Unterordner läuft (Vorschau-Link)
  base: './',
  plugins: [react()],
  // Das 3D-Modul (Three.js) ist bewusst ein eigenes, nachgeladenes Paket von knapp 1 MB
  build: { chunkSizeWarningLimit: 1400 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
})
