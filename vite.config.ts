import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({ base: './', plugins: [react()], build: { target: 'es2022', chunkSizeWarningLimit: 1500 }, server: { host: '127.0.0.1' }, test: { include: ['tests/**/*.test.ts'], testTimeout: 120000 } } as any)
