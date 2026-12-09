import { z } from 'zod';

const envSchema = z.object({
  TWITCH_CLIENT_ID: z.string().min(1),
  TWITCH_CLIENT_SECRET: z.string().min(1),
  TWITCH_CHANNEL: z.string().min(1).transform((s) => s.toLowerCase()),
  DB_PATH: z.string().min(1).default('./data/paraclete.db'),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  CHAT_RATE_LIMIT: z.coerce.number().int().positive().default(20),
  OVERLAY_HOST: z.string().min(1).default('127.0.0.1'),
  OVERLAY_PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  OVERLAY_KEY: z.string().min(32, 'OVERLAY_KEY must be at least 32 characters (openssl rand -hex 32)'),
  MEDIA_DIR: z.string().min(1).default('./media'),
  EZRA_URL: z.url().default('https://renaiparagonic.live/ezra'),
  EZRA_DB_PATH: z.string().min(1).optional(),
  STARFOLD_URL: z.url().default('https://renaiparagonic.live'),
});

export type Config = {
  clientId: string;
  clientSecret: string;
  channel: string;
  dbPath: string;
  logLevel: z.infer<typeof envSchema>['LOG_LEVEL'];
  chatRateLimit: number;
  overlayHost: string; // 0.0.0.0 in the container, which compose publishes on the host's loopback
  overlayPort: number;
  overlayKey: string;
  mediaDir: string;
  ezraUrl: string; // no trailing slash
  ezraDbPath: string; // read-only; defaults to dbPath (the shared file in production)
  starfoldUrl: string; // where the bot fetches /schedule/next.json; no trailing slash
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  }
  const e = result.data;
  return {
    clientId: e.TWITCH_CLIENT_ID,
    clientSecret: e.TWITCH_CLIENT_SECRET,
    channel: e.TWITCH_CHANNEL,
    dbPath: e.DB_PATH,
    logLevel: e.LOG_LEVEL,
    chatRateLimit: e.CHAT_RATE_LIMIT,
    overlayHost: e.OVERLAY_HOST,
    overlayPort: e.OVERLAY_PORT,
    overlayKey: e.OVERLAY_KEY,
    mediaDir: e.MEDIA_DIR,
    ezraUrl: e.EZRA_URL.replace(/\/+$/, ''),
    ezraDbPath: e.EZRA_DB_PATH ?? e.DB_PATH,
    starfoldUrl: e.STARFOLD_URL.replace(/\/+$/, ''),
  };
}
