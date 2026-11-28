// Unified Runtime Environment Helper supporting Cloudflare Workers `env` bindings AND Node `process.env`.

export interface RuntimeEnv {
  APP_ENV?: string;
  NODE_ENV?: string;
  TIMEZONE?: string;
  TRUST_PROXY?: string;
  COOKIE_SECURE?: string;
  ALLOWED_ORIGINS?: string;
  APP_ENCRYPTION_KEY?: string;
  BACKUP_KEY?: string;
  BACKUP_ENCRYPTION_KEY?: string;
  GOOGLE_SHEETS_API_KEY?: string;
  GOOGLE_API_KEY?: string;
  GOOGLE_SHEETS_ID?: string;
  GOOGLE_SHEETS_RANGE?: string;
  GOOGLE_SHEETS_CSV_URL?: string;
  TKC_TOMBSTONES_PATH?: string;
  CF_WORKER?: string;
  VITEST?: string;
  [key: string]: unknown;
}

export function getProcessEnvSafe(): Record<string, string | undefined> {
  if (typeof process !== 'undefined' && process && process.env) {
    return process.env;
  }
  return {};
}

export function resolveRuntimeEnv(overrides?: Partial<RuntimeEnv>): RuntimeEnv {
  const proc = getProcessEnvSafe();
  return {
    ...proc,
    ...(overrides || {}),
  };
}

export function readEnvString(env: RuntimeEnv | undefined, ...keys: string[]): string {
  const proc = getProcessEnvSafe();
  for (const key of keys) {
    const fromOverride = env?.[key];
    if (typeof fromOverride === 'string' && fromOverride.trim().length > 0) {
      return fromOverride.trim();
    }
    const fromProc = proc[key];
    if (typeof fromProc === 'string' && fromProc.trim().length > 0) {
      return fromProc.trim();
    }
  }
  return '';
}

export function isProductionRuntime(env?: RuntimeEnv): boolean {
  const appEnv = readEnvString(env, 'APP_ENV').toLowerCase();
  const nodeEnv = readEnvString(env, 'NODE_ENV').toLowerCase();
  return appEnv === 'production' || appEnv === 'staging' || nodeEnv === 'production';
}
