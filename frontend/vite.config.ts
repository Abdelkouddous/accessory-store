/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

// Link previews and search engines read the static page, so the English-first demo gets English metadata.
const demoHtml = {
  name: 'demo-html',
  transformIndexHtml: (html: string) => (process.env.VITE_DEMO_MODE !== 'true' ? html : html
    .replace('<html lang="ar" dir="rtl">', '<html lang="en" dir="ltr">')
    .replace(/<title>.*<\/title>/, '<title>Accessory Store: cash-on-delivery shop demo</title>')
    .replace(/(<meta name="description" content=")[^"]*/, '$1Interactive demo of an Algerian phone-accessories store: English, French and Arabic, delivery to 69 wilayas, cash on delivery and an admin dashboard.')),
};

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), demoHtml],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
    },
  };
});
