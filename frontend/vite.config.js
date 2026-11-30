import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { sentryVitePlugin } from '@sentry/vite-plugin'
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'fs'
import { join } from 'path'
import { resolveSentryReleaseName } from './src/lib/sentryReleaseName.js'

function gitShortSha() {
  try {
    return execSync('git rev-parse --short HEAD', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return ''
  }
}

const sentryRelease = resolveSentryReleaseName({
  viteRelease: process.env.VITE_SENTRY_RELEASE,
  sentryRelease: process.env.SENTRY_RELEASE,
  gitSha: gitShortSha(),
})

/** Sur les pages publiques (/ats, /faq, etc.) servir le HTML statique au lieu de index.html (SPA). */
const STATIC_ROUTES = ['/ats', '/score-ats', '/faq', '/guide-cv', '/modeles-cv', '/erreurs-cv', '/cv-par-metier', '/cv-adapte-chaque-offre', '/ats-en-france', '/lettre-de-motivation', '/cv-reconversion-sans-experience', '/mentions-legales', '/confidentialite', '/cgu', '/a-propos']

/** En dev, /login reste sur index.html (bundle + injection CSS). En preview, servir dist/login.html comme en prod. */
const PREVIEW_STATIC_ROUTES = [...STATIC_ROUTES, '/login', '/inscription', '/mot-de-passe-oublie']

function staticPagesPlugin() {
  return {
    name: 'static-pages',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.method !== 'GET' || !req.url) return next()
        const path = req.url.split('?')[0].replace(/%24/g, '$')
        if (!STATIC_ROUTES.includes(path)) return next()
        const file = path.slice(1) + '.html'
        const filePath = join(process.cwd(), 'public', file)
        if (!existsSync(filePath)) return next()
        try {
          const html = readFileSync(filePath, 'utf-8')
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(html)
        } catch {
          next()
        }
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.method !== 'GET' || !req.url) return next()
        const path = req.url.split('?')[0].replace(/%24/g, '$')
        if (!PREVIEW_STATIC_ROUTES.includes(path)) return next()
        const file = path === '/login' ? 'login.html' : `${path.slice(1)}.html`
        const filePath = join(process.cwd(), 'dist', file)
        if (!existsSync(filePath)) return next()
        try {
          const html = readFileSync(filePath, 'utf-8')
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(html)
        } catch {
          next()
        }
      })
    },
  }
}

/** Rendre le CSS des chunks non bloquant après build (LCP). Le CSS principal reste bloquant. */
function cssNonBlockingPlugin() {
  let outDir = 'dist'
  return {
    name: 'css-non-blocking',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      const indexPath = join(process.cwd(), outDir, 'index.html')
      const assetsDir = join(process.cwd(), outDir, 'assets')
      try {
        let html = readFileSync(indexPath, 'utf-8')
        html = html.replace(
          /<link([^>]*rel="stylesheet"[^>]*)href="([^"]+\.css)"([^>]*)>/gi,
          (match, before, href, after) => {
            if (match.includes('media=') || match.includes('fonts.googleapis')) return match
            if (/\/index-[^/]+\.css$/i.test(href) || /landing-static\.css/i.test(href)) return match
            return `<link${before}href="${href}" media="print" onload="this.media='all'"${after}>`
          }
        )
        // Remplir __APP_CSS_FILENAME__ pour que /login et /app chargent le CSS de l'app
        let appCssFilename = ''
        if (existsSync(assetsDir)) {
          const files = readdirSync(assetsDir)
          const mainCss = files.find((f) => /^main-.+\.css$/.test(f)) || files.find((f) => /^index-.+\.css$/.test(f))
          const anyCss = files.find((f) => /\.css$/.test(f))
          if (mainCss) appCssFilename = mainCss
          else if (anyCss) appCssFilename = anyCss
        }
        html = html.replace(/__APP_CSS_FILENAME__/g, appCssFilename)
        writeFileSync(indexPath, html)
      } catch {
        /* ignore malformed index.html */
      }

      // ID GTM inline dans chaque page (AXE-1139) : plus de requête analytics-config.js en cache 1 an.
      const gtmLiteral = JSON.stringify((process.env.VITE_AXEL_GTM_ID || '').trim())
      const distDir = join(process.cwd(), outDir)
      for (const file of readdirSync(distDir).filter((f) => f.endsWith('.html'))) {
        const htmlPath = join(distDir, file)
        const html = readFileSync(htmlPath, 'utf-8')
        if (html.includes('"%AXEL_GTM_ID%"')) {
          writeFileSync(htmlPath, html.replaceAll('"%AXEL_GTM_ID%"', gtmLiteral))
        }
      }
    },
  }
}

function sentrySourceMapsPlugin(release) {
  const token = (process.env.SENTRY_AUTH_TOKEN || '').trim()
  return [
    {
      name: 'sentry-release',
      config() {
        const upload = token ? 'oui' : 'non (SENTRY_AUTH_TOKEN absent)'
        console.info(`[sentry] release=${release || '(aucune)'} upload=${upload}`)
      },
    },
    sentryVitePlugin({
      org: 'axel-project',
      project: 'axel-job-frontend',
      authToken: token || undefined,
      disable: !token,
      telemetry: false,
      sourcemaps: {
        filesToDeleteAfterUpload: ['./dist/**/*.map'],
      },
      release: {
        name: release,
      },
    }),
  ]
}

// https://vite.dev/config/
export default defineConfig({
  define: sentryRelease
    ? { 'import.meta.env.VITE_SENTRY_RELEASE': JSON.stringify(sentryRelease) }
    : undefined,
  plugins: [react(), staticPagesPlugin(), cssNonBlockingPlugin(), ...sentrySourceMapsPlugin(sentryRelease)],
  build: {
    sourcemap: true,
    rollupOptions: {
      output: {
        // Nom fixe pour l'entrée : les pages statiques (public/*.html) chargent ce fichier en prod
        entryFileNames: 'assets/main.js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('react-router')) return 'react-router'
          if (id.includes('react-dom')) return 'react-dom'
          if (id.includes('/react/')) return 'react-core'
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
