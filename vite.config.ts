import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  // Pages serves the site from /<repo>/, not the domain root — but the dev
  // server should stay at /, so this applies to builds only.
  base: command === 'build' ? '/macro-planner/' : '/',
  plugins: [react()],
}))
