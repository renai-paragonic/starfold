import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

const base = {
  TWITCH_CLIENT_ID: 'id',
  TWITCH_CLIENT_SECRET: 'secret',
  TWITCH_CHANNEL: 'MyChannel',
  OVERLAY_KEY: 'k'.repeat(32),
};

describe('loadConfig', () => {
  it('applies defaults and normalizes the channel', () => {
    expect(loadConfig(base)).toEqual({
      clientId: 'id',
      clientSecret: 'secret',
      channel: 'mychannel',
      dbPath: './data/paraclete.db',
      logLevel: 'info',
      chatRateLimit: 20,
      overlayHost: '127.0.0.1',
      overlayPort: 8787,
      overlayKey: 'k'.repeat(32),
      mediaDir: './media',
      ezraUrl: 'https://renaiparagonic.live/ezra',
      ezraDbPath: './data/paraclete.db',
      starfoldUrl: 'https://renaiparagonic.live',
    });
  });

  it('respects overrides', () => {
    const cfg = loadConfig({ ...base, DB_PATH: '/data/paraclete.db', LOG_LEVEL: 'debug', CHAT_RATE_LIMIT: '100' });
    expect(cfg.dbPath).toBe('/data/paraclete.db');
    expect(cfg.logLevel).toBe('debug');
    expect(cfg.chatRateLimit).toBe(100);
  });

  it('defaults the Ezra database to DB_PATH and trims the Ezra URL', () => {
    expect(loadConfig({ ...base, DB_PATH: '/data/starfold.db' }).ezraDbPath).toBe('/data/starfold.db');
    const cfg = loadConfig({ ...base, EZRA_DB_PATH: '../App_Data/starfold.db', EZRA_URL: 'http://localhost:5021/ezra/' });
    expect(cfg.ezraDbPath).toBe('../App_Data/starfold.db');
    expect(cfg.ezraUrl).toBe('http://localhost:5021/ezra');
    expect(() => loadConfig({ ...base, EZRA_URL: 'not a url' })).toThrow(/EZRA_URL/);
  });

  it('names missing variables in the error', () => {
    expect(() => loadConfig({ TWITCH_CLIENT_ID: 'id' })).toThrow(/TWITCH_CLIENT_SECRET/);
  });

  it('requires a long overlay key', () => {
    const { OVERLAY_KEY: _, ...noKey } = base;
    expect(() => loadConfig(noKey)).toThrow(/OVERLAY_KEY/);
    expect(() => loadConfig({ ...base, OVERLAY_KEY: 'short' })).toThrow(/at least 32/);
  });

  it('rejects an unknown log level', () => {
    expect(() => loadConfig({ ...base, LOG_LEVEL: 'loud' })).toThrow(/LOG_LEVEL/);
  });
});
