import { execSync } from 'node:child_process'
import { env } from 'node:process'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

/** The commit that is built: Cloudflare names it, and everywhere else Git knows it. */
function findCommit(): string {
  if (env.WORKERS_CI_COMMIT_SHA) return env.WORKERS_CI_COMMIT_SHA
  try {
    return execSync('git rev-parse HEAD', { encoding: 'utf8', stdio: 'pipe' }).trim()
  } catch {
    // Without Git or outside of a repository, e.g. in a downloaded archive.
    return 'unknown'
  }
}

export default defineConfig({
  // Part of the code, so it is about the version that runs, also offline.
  define: { __BUILD__: { commit: findCommit(), time: Date.now() } },
  // Vitest empties style files by default, but the test of the themes reads them.
  test: { css: true },
  plugins: [
    VitePWA({
      // Ask before updating, so a running game is never reloaded.
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: '/',
        name: 'Mini Games',
        short_name: 'Mini Games',
        description: 'A collection of mobile mini games that work offline.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#1e1b4b',
        background_color: '#1e1b4b',
        categories: ['games', 'entertainment'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2}'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
