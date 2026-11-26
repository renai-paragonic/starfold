import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAlertHub } from '../src/core/alerts/alerts.js';
import { createLogger } from '../src/logger.js';
import { createOverlayServer } from '../src/overlay/server.js';

const KEY = 'k'.repeat(64);

let dir: string;
let hub: ReturnType<typeof createAlertHub>;
let server: ReturnType<typeof createOverlayServer>;
let base: string;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'paraclete-media-'));
  writeFileSync(join(dir, 'dance.gif'), 'GIF89a');
  writeFileSync(join(dir, 'secret.txt'), 'no');
  mkdirSync(join(dir, 'folder.gif'));
  hub = createAlertHub();
  server = createOverlayServer({ key: KEY, mediaDir: dir, hub, log: createLogger('silent') });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  rmSync(dir, { recursive: true, force: true });
});

const get = (path: string, init?: RequestInit) => fetch(base + path, init);

describe('overlay server', () => {
  it('serves the page with the key, with safe headers', async () => {
    const res = await get(`/overlay?key=${KEY}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(await res.text()).toContain("new EventSource('overlay/events' + q)");
  });

  it('answers a plain 404 to everything without the right key', async () => {
    for (const path of [
      '/overlay',
      '/overlay?key=',
      `/overlay?key=${KEY}x`,
      `/overlay?key=${KEY.slice(1)}`,
      '/overlay/events',
      '/overlay/media/dance.gif',
      `/?key=${KEY}`,
      `/overlay/?key=${KEY}`,
      `/other?key=${KEY}`,
    ]) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      expect(await res.text()).toBe('Not Found');
    }
    expect((await get(`/overlay?key=${KEY}`, { method: 'POST' })).status).toBe(404);
  });

  it('serves media files by bare name only', async () => {
    const ok = await get(`/overlay/media/dance.gif?key=${KEY}`);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toBe('image/gif');
    expect(await ok.text()).toBe('GIF89a');
    for (const name of ['missing.gif', 'secret.txt', 'folder.gif', '..%2Fdance.gif', '%2e%2e%2fsecret.txt', '.%2Fdance.gif']) {
      expect((await get(`/overlay/media/${name}?key=${KEY}`)).status, name).toBe(404);
    }
  });

  it('streams alerts as Server-Sent Events, and stops when the overlay leaves', async () => {
    const res = await get(`/overlay/events?key=${KEY}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/event-stream');
    expect(res.headers.get('x-accel-buffering')).toBe('no');
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let text = '';
    const readUntil = async (marker: string) => {
      while (!text.includes(marker)) text += decoder.decode((await reader.read()).value);
    };

    await readUntil('retry: 3000');
    expect(hub.broadcast({ image: 'dance.gif', sound: null, volume: 70, durationMs: 4000 })).toBe(1);
    await readUntil('\n\ndata: ');
    await readUntil('}\n\n');
    expect(text).toContain('data: {"image":"dance.gif","sound":null,"volume":70,"durationMs":4000}\n\n');

    await reader.cancel();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(hub.broadcast({ image: 'dance.gif', sound: null, volume: 70, durationMs: 4000 })).toBe(0);
  });
});
