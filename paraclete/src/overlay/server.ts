import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { MEDIA_TYPES, mediaKind, type Alert, type AlertHub } from '../core/alerts/alerts.js';
import type { Logger } from '../logger.js';
import { PAGE } from './page.js';

export const HEARTBEAT_MS = 25_000;

// Headers on every response: keep it out of search engines and referrers.
const COMMON = { 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' };

const digest = (s: string) => createHash('sha256').update(s).digest();

// The OBS overlay: GET /overlay (the page), /overlay/events (Server-Sent
// Events), and /overlay/media/<file>. Every route needs ?key=OVERLAY_KEY.
// Anything else gets the same plain 404, so the overlay looks like it isn't
// there. Never log request URLs: they carry the key.
export function createOverlayServer(opts: { key: string; mediaDir: string; hub: AlertHub; log: Logger }) {
  const keyDigest = digest(opts.key);
  // Hashing first gives equal lengths, so the comparison is constant time.
  const keyMatches = (given: string | null) => given !== null && timingSafeEqual(digest(given), keyDigest);

  function notFound(res: ServerResponse) {
    res.writeHead(404, { ...COMMON, 'Content-Type': 'text/plain; charset=utf-8' }).end('Not Found');
  }

  return createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://overlay');
    if (req.method !== 'GET' || !keyMatches(url.searchParams.get('key'))) {
      return notFound(res);
    }

    if (url.pathname === '/overlay') {
      res.writeHead(200, {
        ...COMMON,
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'",
      });
      return res.end(PAGE);
    }

    if (url.pathname === '/overlay/events') {
      res.writeHead(200, {
        ...COMMON,
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-store',
        'X-Accel-Buffering': 'no', // nginx: stream, don't buffer
      });
      res.write('retry: 3000\n\n');
      const unsubscribe = opts.hub.subscribe((a: Alert) => {
        const data = { image: a.image, sound: a.sound, volume: a.volume, durationMs: a.durationMs };
        res.write(`data: ${JSON.stringify(data)}\n\n`);
      });
      const heartbeat = setInterval(() => res.write(': keep-alive\n\n'), HEARTBEAT_MS);
      opts.log.info('overlay connected');
      req.on('close', () => {
        clearInterval(heartbeat);
        unsubscribe();
        opts.log.info('overlay disconnected');
      });
      return;
    }

    // Not URL-decoded: a valid name never needs escaping, so %2F and the like are refused.
    const name = url.pathname.startsWith('/overlay/media/') ? url.pathname.slice('/overlay/media/'.length) : '';
    if (mediaKind(name)) {
      const path = join(opts.mediaDir, name);
      let size: number;
      try {
        const stat = statSync(path);
        if (!stat.isFile()) return notFound(res);
        size = stat.size;
      } catch {
        return notFound(res);
      }
      res.writeHead(200, {
        ...COMMON,
        'Content-Type': MEDIA_TYPES[name.split('.').pop()!.toLowerCase()]!,
        'Content-Length': size,
        'Cache-Control': 'no-store',
      });
      createReadStream(path)
        .on('error', (err) => {
          opts.log.error({ err, file: name }, 'overlay media read failed');
          res.destroy();
        })
        .pipe(res);
      return;
    }

    notFound(res);
  });
}
