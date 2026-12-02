import { defineConfig, loadEnv, Plugin } from 'vite'
import devServer from '@hono/vite-dev-server'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

function figmaAssetPlugin(): Plugin {
  return {
    name: 'figma-asset-resolver',
    resolveId(id) {
      if (id.startsWith('figma:asset/')) {
        const filename = id.replace('figma:asset/', '')
        return path.resolve(__dirname, 'src/assets', filename)
      }
    },
  }
}

export default defineConfig(({ mode }) => {
  // Make server-side secrets from .env.local (DATABASE_URL, BETTER_AUTH_SECRET, …)
  // available to the API while running `npm run dev`. On Vercel they come from
  // the project's Environment Variables instead.
  // Values we set are remembered, so editing .env.local takes effect when Vite restarts;
  // variables set in your shell are never overridden.
  const env = loadEnv(mode, process.cwd(), '')
  const g = globalThis as { __tbInjectedEnv?: Set<string> }
  const injected = (g.__tbInjectedEnv ??= new Set<string>())
  for (const [key, value] of Object.entries(env)) {
    if (key.startsWith('VITE_')) continue
    if (process.env[key] === undefined || injected.has(key)) {
      process.env[key] = value
      injected.add(key)
    }
  }

  return {
  plugins: [
    figmaAssetPlugin(),
    // Serve the API (server/app.ts) at /api/* during local development.
    devServer({
      entry: './server/dev-entry.ts',
      injectClientScript: false,
      exclude: [/^(?!\/api(\/|\?|$)).*/],
    }),
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // Registered from src/main.tsx (registerSW) so updates reload the page automatically.
      injectRegister: false,
      // Pre-cache all built JS/CSS/font assets so repeat visits load instantly
      workbox: {
        // Activate a new version immediately instead of waiting until every tab is closed;
        // registerSW() in main.tsx then reloads the page once onto the new version.
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,woff,woff2,ttf,svg,png,ico}'],
        // Don't cache API calls
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            // Cache Google Fonts
            urlPattern: /^https:\/\/fonts\.googleapis\.com\//,
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
        ],
      },
      manifest: {
        name: 'TrolleyBee',
        short_name: 'TrolleyBee',
        description: 'Smart family grocery lists in 6 Indian languages',
        theme_color: '#327F39',
        background_color: '#EDF0E7',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        categories: ['shopping', 'food', 'productivity'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'My Lists', url: '/lists', description: 'Open grocery lists' },
          { name: 'Scan Receipt', url: '/receipt', description: 'Scan a grocery receipt' },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],

  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // Core React runtime — loaded on every page
          'vendor-react': ['react', 'react-dom', 'react-router'],
          // Charting library — only needed on /analytics
          'vendor-recharts': ['recharts'],
          // Animation — used across many components but separable from React core
          'vendor-motion': ['motion'],
          // Radix primitives — large collection of UI components
          'vendor-radix': [
            '@radix-ui/react-accordion',
            '@radix-ui/react-alert-dialog',
            '@radix-ui/react-aspect-ratio',
            '@radix-ui/react-avatar',
            '@radix-ui/react-checkbox',
            '@radix-ui/react-collapsible',
            '@radix-ui/react-context-menu',
            '@radix-ui/react-dialog',
            '@radix-ui/react-dropdown-menu',
            '@radix-ui/react-hover-card',
            '@radix-ui/react-label',
            '@radix-ui/react-menubar',
            '@radix-ui/react-navigation-menu',
            '@radix-ui/react-popover',
            '@radix-ui/react-progress',
            '@radix-ui/react-radio-group',
            '@radix-ui/react-scroll-area',
            '@radix-ui/react-select',
            '@radix-ui/react-separator',
            '@radix-ui/react-slider',
            '@radix-ui/react-slot',
            '@radix-ui/react-switch',
            '@radix-ui/react-tabs',
            '@radix-ui/react-toggle',
            '@radix-ui/react-toggle-group',
            '@radix-ui/react-tooltip',
          ],
        },
      },
    },
  },
}
})
