import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function createBuildId(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(
    now.getUTCHours()
  )}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
}

function resolvePublicOrigin(raw: string | undefined): string {
  const value = raw?.trim();
  if (!value || value === 'MY_APP_URL') return '';
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

export default defineConfig(({command, mode}) => {
  const appBuildId = command === 'build' ? createBuildId() : 'dev';
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const publicOrigin = resolvePublicOrigin(env.VITE_APP_URL ?? process.env.VITE_APP_URL);

  const pwaManifest = {
    id: '/',
    name: 'Ever New EV Group',
    short_name: 'Ever New EV',
    description:
      'Electric Vehicle (EV) taxi seat booking and whole-car charter across Myanmar.',
    theme_color: '#FFD302',
    background_color: '#FFFFFF',
    display: 'standalone' as const,
    orientation: 'portrait' as const,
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
  };

  return {
    define: {
      __APP_BUILD_ID__: JSON.stringify(appBuildId),
    },
    plugins: [
      react(),
      tailwindcss(),
      // In dev/AI Studio preview (where HMR is disabled), neutralize any cached /@vite-plugin-pwa/pwa-entry-point-loaded
      // HMR calls, clean up stale preview SWs, and serve manifest.webmanifest directly without SendBeforeConnectError.
      {
        name: 'evernew-dev-pwa-compat',
        apply: 'serve',
        enforce: 'pre',
        transformIndexHtml(html: string) {
          if (html.includes('rel="manifest"')) return html;
          return html.replace(
            '</head>',
            '    <link rel="manifest" href="/manifest.webmanifest" />\n  </head>'
          );
        },
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url ?? '').split('?')[0];
            if (urlPath === '/@vite-plugin-pwa/pwa-entry-point-loaded') {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store');
              res.end('export default function registerDevSW() {}\n');
              return;
            }
            if (urlPath === '/manifest.webmanifest') {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
              res.end(JSON.stringify(pwaManifest, null, 2));
              return;
            }
            if (urlPath === '/dev-sw.js' || urlPath === '/sw.js') {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store');
              res.end(
                `self.addEventListener('install', () => self.skipWaiting());\n` +
                  `self.addEventListener('activate', (event) => {\n` +
                  `  event.waitUntil((async () => {\n` +
                  `    const keys = await caches.keys();\n` +
                  `    await Promise.all(keys.map((k) => caches.delete(k)));\n` +
                  `    await self.registration.unregister();\n` +
                  `  })());\n` +
                  `});\n`
              );
              return;
            }
            next();
          });
        },
      },
      VitePWA({
        disable: command === 'serve',
        registerType: 'autoUpdate',
        injectRegister: null,
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: pwaManifest,
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          // Disable cache-first NavigationRoute so online users always fetch the newest index.html first.
          navigateFallback: null,
          ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^__ev_v$/],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          // Keep install precache strictly to hashed JS/CSS + fonts (never index.html or unhashed images),
          // so precacheAndRoute never shadows our NetworkFirst HTML navigation strategy.
          globPatterns: ['**/*.{js,css,woff,woff2}'],
          globIgnores: [
            '**/index.html',
            '**/version.json',
            '**/assets/aistudio/**',
            '**/assets/aistudio/1247883-full_*',
            '**/assets/aistudio/taxi-booking-app-ui-kit*',
            '**/assets/aistudio/01-Preview_Image*',
            '**/assets/aistudio/1000300793_*',
          ],
          runtimeCaching: [
            {
              // Never cache version.json so devices always detect new deploys immediately.
              urlPattern: ({url}) => url.pathname === '/version.json',
              handler: 'NetworkOnly',
            },
            {
              // Always ask network first for app HTML navigations (never intercept Firebase reserved /__/ paths).
              urlPattern: ({request, url}) =>
                request.mode === 'navigate' && !url.pathname.startsWith('/__/'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'evernew-html-shell',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 5,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              // Unhashed media assets load fast from cache and silently refresh in background when updated.
              urlPattern: ({url}) =>
                url.pathname.startsWith('/assets/aistudio/') ||
                /\.(?:png|jpg|jpeg|svg|webp)$/i.test(url.pathname),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'evernew-media-assets',
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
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
          type: 'module',
        },
      }),
      // Emit /version.json into dist/ so running apps & installed PWAs can verify deploy freshness.
      {
        name: 'emit-app-version-json',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(import.meta.dirname, 'dist');
          if (!fs.existsSync(distDir)) return;
          const payload = JSON.stringify(
            {
              buildId: appBuildId,
              builtAt: new Date().toISOString(),
            },
            null,
            2
          );
          fs.writeFileSync(path.resolve(distDir, 'version.json'), payload, 'utf-8');
        },
      },
      // Inject subdomain-safe canonical/OG/Twitter tags and emit robots.txt/sitemap.xml (defaulting to evernew.astronerd.me).
      {
        name: 'emit-subdomain-seo-files',
        transformIndexHtml(html) {
          const effectiveOrigin = publicOrigin || 'https://evernew.astronerd.me';
          if (effectiveOrigin === 'https://evernew.astronerd.me') return html;
          return html.replaceAll('https://evernew.astronerd.me', effectiveOrigin);
        },
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(import.meta.dirname, 'dist');
          if (!fs.existsSync(distDir)) return;
          const effectiveOrigin = publicOrigin || 'https://evernew.astronerd.me';
          const sitemapUrl = `${effectiveOrigin}/sitemap.xml`;
          const robotsLines = [
            'User-agent: *',
            'Allow: /',
            `Sitemap: ${sitemapUrl}`,
          ];
          const sitemapXml = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
            '  <url>',
            `    <loc>${effectiveOrigin}/</loc>`,
            '    <changefreq>daily</changefreq>',
            '    <priority>1.0</priority>',
            '  </url>',
            '</urlset>',
            '',
          ].join('\n');
          fs.writeFileSync(path.resolve(distDir, 'sitemap.xml'), sitemapXml, 'utf-8');
          fs.writeFileSync(
            path.resolve(distDir, 'robots.txt'),
            `${robotsLines.join('\n')}\n`,
            'utf-8'
          );
        },
      },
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
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-firebase',
                test: /node_modules[\\/](@?firebase)[\\/]/,
                priority: 25,
              },
              {
                name: 'vendor-icons',
                test: /node_modules[\\/]lucide-react[\\/]/,
                priority: 20,
              },
            ],
          },
        },
      },
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
      exclude: ['maplibre-gl'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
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
