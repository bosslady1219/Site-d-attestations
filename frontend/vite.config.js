import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Ports 5174 / 5001 : ils ne gênent pas le projet « Girls' Night » (5173 / 5000).
export default defineConfig({
  plugins: [react()],
  server: { port: 5174, proxy: { '/api': 'http://127.0.0.1:5001' } },
})
