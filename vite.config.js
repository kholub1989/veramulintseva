import { defineConfig } from 'vite';

export default defineConfig({
  // Missing files return a 404 locally, like on Netlify, instead of the homepage
  appType: 'mpa',
});
