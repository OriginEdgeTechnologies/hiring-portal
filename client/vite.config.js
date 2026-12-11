import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// VITE_BASE=/hiring/ builds the app to live at https://yoursite.com/hiring/
export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:5001' },
  },
});
