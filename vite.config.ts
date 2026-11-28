import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { getRequestListener } from '@hono/node-server';
import { getDevApp, closeDevApp } from './src/server/dev_server';

/**
 * Blocks any direct HTTP access to database files, backup archives, tombstones,
 * environment secrets, migrations, or internal server scripts on the Vite dev server.
 */
export function isBlockedDevRequestPath(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  let clean = rawUrl.split('?')[0].split('#')[0];
  try {
    clean = decodeURIComponent(clean);
  } catch {
    return true;
  }
  const normalized = clean.replace(/\\/g, '/').toLowerCase();
  if (normalized.includes('..')) return true;

  const blockedPrefixes = [
    '/data/',
    '/backups/',
    '/migrations/',
    '/scripts/',
    '/.git/',
    '/.env',
    '/src/server/',
  ];
  const blockedExact = ['/data', '/backups', '/migrations', '/scripts', '/.git'];
  if (blockedExact.includes(normalized)) return true;
  if (blockedPrefixes.some((p) => normalized.startsWith(p) || normalized.includes(`/@fs${p}`) || normalized.includes(p))) {
    if (!normalized.startsWith('/api/')) {
      return true;
    }
  }

  if (!normalized.startsWith('/api/')) {
    if (
      /\.(db|db-wal|db-shm|db-journal|sqlite|sqlite3|enc|key|pem|tombstones)(\.[a-z0-9]+)?$/i.test(normalized) ||
      normalized.endsWith('.enc.json') ||
      normalized.endsWith('.tombstones.json') ||
      /(^|\/)\.env(\.|$)/i.test(normalized)
    ) {
      return true;
    }
  }

  return false;
}

function devApiPlugin(): Plugin {
  return {
    name: 'dev-api-server',
    async configureServer(server) {
      const app = await getDevApp();
      const listener = getRequestListener(app.fetch);
      server.httpServer?.once('close', () => {
        closeDevApp();
      });
      server.middlewares.use((req, res, next) => {
        if (isBlockedDevRequestPath(req.url)) {
          res.statusCode = 403;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify({ error: 'FORBIDDEN_PATH: Truy cập tệp nội bộ bị từ chối', status: 403 }));
          return;
        }
        if (req.url && (req.url.startsWith('/api/') || req.url === '/api')) {
          listener(req, res);
        } else {
          next();
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    devApiPlugin(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          if (id.includes('src/client/i18n/dict_')) {
            return 'i18n-dicts';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    host: '127.0.0.1',
    allowedHosts: ['localhost', '127.0.0.1', '[::1]'],
    fs: {
      strict: true,
      deny: [
        '.env',
        '.env.*',
        '*.db',
        '*.db-*',
        '*.sqlite*',
        '*.enc*',
        '*.tombstones*',
        '*.key',
        '*.pem',
        '**/data/**',
        '**/backups/**',
        '**/migrations/**',
        '**/scripts/**',
      ],
    },
  },
});
