import tailwindcss from '@tailwindcss/vite';
import legacy from '@vitejs/plugin-legacy';
import react from '@vitejs/plugin-react';
import postcssCascadeLayers from '@csstools/postcss-cascade-layers';
import postcssIsPseudoClass from '@csstools/postcss-is-pseudo-class';
import path from 'path';
import postcssLogical, {type DirectionFlow} from 'postcss-logical';
import postcssPresetEnv from 'postcss-preset-env';
import {defineConfig, type CSSOptions} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {chrome80TailwindCompat} from './postcss-chrome80-compat.ts';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      legacy({
        targets: ['chrome >= 80'],
      }),
      VitePWA({
        registerType: 'autoUpdate',
        useCredentials: true,
        includeAssets: [
          'clinic-icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'دكتورى — إدارة العيادات',
          short_name: 'دكتورى',
          description:
            'منصة متكاملة لأطباء الأسنان لعرض شركات توريد الخامات الطبية، شركات صيانة الأجهزة، المعامل الفنية، وتنظيم حجوزات المرضى.',
          lang: 'ar',
          dir: 'rtl',
          theme_color: '#0F766E',
          background_color: '#F8FAFC',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff,woff2}'],
          navigateFallbackDenylist: [/^\/api\//, /^\/uploads\//],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'classic',
        },
      }),
    ],
    css: {
      postcss: {
        plugins: [
          postcssCascadeLayers(),
          postcssLogical({
            blockDirection: 'top-to-bottom' as DirectionFlow,
            inlineDirection: 'right-to-left' as DirectionFlow,
          }),
          chrome80TailwindCompat(),
          postcssIsPseudoClass(),
          postcssPresetEnv({
            browsers: 'chrome >= 80',
            stage: 2,
            features: {
              'cascade-layers': false,
              'logical-properties-and-values': false,
              'is-pseudo-class': false,
            },
          }),
        ] as unknown as NonNullable<Exclude<CSSOptions['postcss'], string | undefined>['plugins']>,
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
