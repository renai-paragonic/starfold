import { beforeEach, describe, expect, it } from 'vitest';
import { createAlertHub } from '../src/core/alerts/alerts.js';
import type { ChatMessage } from '../src/core/chat.js';
import { createCommandHandler } from '../src/core/commands/registry.js';
import type { LiveData } from '../src/core/commands/templates.js';
import { openDb } from '../src/db/index.js';

const PAGE = 'https://example.test/schedule';
const NOW = Date.parse('2026-12-09T18:00:00Z'); // noon Central

const stream = (over: object = {}) => ({
  live: false,
  date: '2026-12-09',
  weekday: 'Wednesday',
  startCentral: '19:00',
  startUtc: '2026-12-10T01:00:00Z',
  endUtc: '2026-12-10T04:00:00Z',
  series: 'Word Wednesday',
  topic: 'Romans 8',
  guestName: null,
  guestUrl: null,
  ...over,
});

let requested: string[];
let errors: unknown[];
let respond: () => Promise<Response>;

async function chat(text: string): Promise<string[]> {
  const handle = createCommandHandler({
    db: openDb(':memory:'),
    live: {} as LiveData,
    alerts: { hub: createAlertHub(), mediaExists: () => false },
    schedule: {
      apiUrl: 'http://starfold:8080',
      pageUrl: PAGE,
      fetch: async (url) => {
        requested.push(String(url));
        return respond();
      },
      now: () => NOW,
      onError: (err) => errors.push(err),
    },
  });
  const msg: ChatMessage = {
    id: 'm',
    text,
    userId: 'u1',
    userLogin: 'viewer',
    userDisplayName: 'Viewer',
    badges: {},
    channel: 'Streamer',
  };
  const replies: string[] = [];
  await handle(msg, (t) => replies.push(t));
  return replies;
}

const json = (body: unknown) => async () => Response.json(body);

beforeEach(() => {
  requested = [];
  errors = [];
});

describe('!schedule', () => {
  it('gives the next stream in Central time, how soon, and the link', async () => {
    respond = json({ stream: stream() });
    expect(await chat('!schedule')).toEqual([
      `Next stream: Wednesday, Dec 9 at 7 PM CT (in 7 hours): Word Wednesday: Romans 8. Full schedule: ${PAGE}`,
    ]);
    expect(requested).toEqual(['http://starfold:8080/schedule/next.json']);
  });

  it('names a guest and leaves out an empty series', async () => {
    respond = json({
      stream: stream({ series: null, guestName: 'Talmy', startCentral: '09:30', startUtc: '2026-12-12T15:30:00Z' }),
    });
    expect(await chat('!schedule')).toEqual([
      `Next stream: Wednesday, Dec 9 at 9:30 AM CT (in 3 days): Romans 8, with Talmy. Full schedule: ${PAGE}`,
    ]);
  });

  it('counts minutes when the stream is under an hour away', async () => {
    respond = json({ stream: stream({ series: null, topic: null, startUtc: '2026-12-09T18:25:00Z' }) });
    expect(await chat('!schedule')).toEqual([
      `Next stream: Wednesday, Dec 9 at 7 PM CT (in 25 minutes). Full schedule: ${PAGE}`,
    ]);
  });

  it('says when the stream is live now', async () => {
    respond = json({ stream: stream({ live: true }) });
    expect(await chat('!schedule')).toEqual([`Live now: Word Wednesday: Romans 8! Full schedule: ${PAGE}`]);
  });

  it('says when nothing is scheduled', async () => {
    respond = json({ stream: null });
    expect(await chat('!schedule')).toEqual([`Nothing is on the schedule yet. Keep an eye on ${PAGE}`]);
    expect(errors).toEqual([]);
  });

  it('falls back to the link when the site is down', async () => {
    respond = () => Promise.reject(new TypeError('fetch failed'));
    expect(await chat('!schedule')).toEqual([`The schedule is at ${PAGE}`]);
    expect(errors).toHaveLength(1);
  });

  it('falls back to the link on an error status', async () => {
    respond = async () => new Response('oops', { status: 500 });
    expect(await chat('!schedule')).toEqual([`The schedule is at ${PAGE}`]);
    expect(errors).toHaveLength(1);
  });
});
