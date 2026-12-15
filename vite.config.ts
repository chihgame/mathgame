import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  const rawBase = process.env.VITE_BASE_PATH || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
            // If built with a sub-path base (e.g. /mathgame/), also mirror to sub-path
            const cleanSub = base.replace(/^\/+|\/+$/g, '');
            if (cleanSub) {
              const subDir = path.resolve(distDir, cleanSub, 'src/assets');
              fs.mkdirSync(path.dirname(subDir), {recursive: true});
              fs.cpSync(srcAssets, subDir, {recursive: true, force: true});
            }
          }
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(path.join(distDir, '.nojekyll'), '');
          }
        },
      },
      {
        name: 'resolve-social-share-og-url',
        transformIndexHtml(html: string): string {
          const siteRaw = (process.env.VITE_SITE_URL || process.env.APP_URL || '').trim();
          if (!siteRaw) return html;
          let origin = '';
          try {
            origin = new URL(siteRaw).origin;
          } catch {
            origin = siteRaw.replace(/\/+$/, '');
          }
          if (!origin) return html;
          const thumbPath = `${base}src/assets/images/app_share_thumbnail_1797316887424.jpg`;
          const absoluteThumbUrl = `${origin}${thumbPath}`;
          const absolutePageUrl = `${origin}${base}`;
          let updated = html
            .replace(/%BASE_URL%src\/assets\/images\/app_share_thumbnail_1797316887424\.jpg/g, absoluteThumbUrl)
            .replace(
              new RegExp(`${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}src/assets/images/app_share_thumbnail_1797316887424\\.jpg`, 'g'),
              absoluteThumbUrl,
            );
          if (!updated.includes('property="og:url"')) {
            updated = updated.replace(
              '<meta property="og:type" content="website" />',
              `<meta property="og:type" content="website" />\n    <meta property="og:url" content="${absolutePageUrl}" />`,
            );
          }
          return updated;
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
