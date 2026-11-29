import { beforeEach, describe, expect, it } from 'vitest';
import { createAlertHandler, createAlertHub, mediaKind, type Alert } from '../src/core/alerts/alerts.js';
import type { ChatMessage } from '../src/core/chat.js';
import { createCommandHandler } from '../src/core/commands/registry.js';
import type { LiveData } from '../src/core/commands/templates.js';
import {
  deleteAlert,
  deleteEventAlert,
  getAlert,
  getEventAlert,
  listAlerts,
  listEventAlerts,
  setAlert,
  setEventAlert,
} from '../src/db/alerts.js';
import { openDb, type Db } from '../src/db/index.js';

const live = {} as LiveData; // the alert commands never render templates

const MOD = { moderator: '1' };
const VIEWER = {};
const FILES = new Set(['dance.gif', 'airhorn.mp3', 'chime.ogg']);

let db: Db;
let hub: ReturnType<typeof createAlertHub>;
let played: Alert[];
let chat: (text: string, badges?: Record<string, string>) => Promise<string[]>;

beforeEach(() => {
  db = openDb(':memory:');
  hub = createAlertHub();
  played = [];
  const handle = createCommandHandler({ db, live, alerts: { hub, mediaExists: (n) => FILES.has(n) } });
  chat = async (text, badges = MOD) => {
    const msg: ChatMessage = {
      id: 'm',
      text,
      userId: 'u1',
      userLogin: 'mod',
      userDisplayName: 'Mod',
      badges,
      channel: 'Streamer',
    };
    const replies: string[] = [];
    await handle(msg, (t) => replies.push(t));
    return replies;
  };
});

const listen = () => hub.subscribe((a) => played.push(a));

describe('alerts repo', () => {
  const hydrate = { rewardTitle: 'Hydrate', image: 'dance.gif', sound: null, volume: 80, durationMs: 4000 };

  it('stores, finds case-insensitively, replaces and deletes', () => {
    expect(setAlert(db, hydrate)).toBe(false);
    expect(getAlert(db, 'hYDRATE')).toEqual(hydrate);
    expect(setAlert(db, { ...hydrate, rewardTitle: 'HYDRATE', volume: 50 })).toBe(true);
    expect(listAlerts(db)).toEqual([{ ...hydrate, rewardTitle: 'HYDRATE', volume: 50 }]);
    expect(deleteAlert(db, 'hydrate')).toBe(true);
    expect(deleteAlert(db, 'hydrate')).toBe(false);
    expect(listAlerts(db)).toEqual([]);
  });

  it('needs an image or a sound, and a volume of 0-100', () => {
    expect(() => setAlert(db, { ...hydrate, image: null })).toThrow(/CHECK/);
    expect(() => setAlert(db, { ...hydrate, volume: 101 })).toThrow(/CHECK/);
  });
});

describe('mediaKind', () => {
  it('knows images and sounds by extension', () => {
    expect(mediaKind('dance.GIF')).toBe('image');
    expect(mediaKind('a.png')).toBe('image');
    expect(mediaKind('a.webp')).toBe('image');
    expect(mediaKind('a.apng')).toBe('image');
    expect(mediaKind('air-horn_2.mp3')).toBe('sound');
    expect(mediaKind('a.ogg')).toBe('sound');
    expect(mediaKind('a.wav')).toBe('sound');
    expect(mediaKind('a.exe')).toBeNull();
  });

  it('accepts bare file names only', () => {
    for (const name of ['../a.gif', 'sub/a.gif', 'sub\\a.gif', '.a.gif', '%2e%2e%2fa.gif', 'a b.gif', '']) {
      expect(mediaKind(name)).toBeNull();
    }
  });
});

describe('!setalert', () => {
  it('adds an alert with defaults, keeping the title as typed', async () => {
    expect(await chat('!setalert dance.gif airhorn.mp3 Hydrate Now')).toEqual(['Added the alert for Hydrate Now.']);
    expect(getAlert(db, 'hydrate now')).toEqual({
      rewardTitle: 'Hydrate Now',
      image: 'dance.gif',
      sound: 'airhorn.mp3',
      volume: 100,
      durationMs: 5000,
    });
  });

  it('takes options, and - for a missing image or sound', async () => {
    expect(await chat('!setalert -vol=40 - chime.ogg Stretch')).toEqual(['Added the alert for Stretch.']);
    expect(await chat('!setalert -ms=3000 dance.gif - stretch')).toEqual(['Updated the alert for stretch.']);
    expect(getAlert(db, 'Stretch')).toEqual({
      rewardTitle: 'stretch',
      image: 'dance.gif',
      sound: null,
      volume: 100,
      durationMs: 3000,
    });
  });

  it('rejects bad input', async () => {
    const usage =
      'Usage: !setalert [-vol=0-100] [-ms=milliseconds] image|- sound|- Reward Title (- for none; the title goes last)';
    expect(await chat('!setalert')).toEqual([usage]);
    expect(await chat('!setalert dance.gif airhorn.mp3')).toEqual([usage]);
    expect(await chat('!setalert - - Hydrate')).toEqual(['An alert needs an image, a sound, or both.']);
    expect(await chat('!setalert -vol=101 dance.gif - Hydrate')).toEqual([
      'Unknown option -vol=101. Options: -vol=0-100 -ms=1-60000',
    ]);
    expect(await chat('!setalert -ms=0 dance.gif - Hydrate')).toHaveLength(1);
    expect(await chat('!setalert airhorn.mp3 - Hydrate')).toEqual([
      "airhorn.mp3 isn't an image (.gif .png .webp .apng).",
    ]);
    expect(await chat('!setalert - dance.gif Hydrate')).toEqual(["dance.gif isn't a sound (.mp3 .ogg .wav)."]);
    expect(await chat('!setalert ../dance.gif - Hydrate')).toEqual([
      "../dance.gif isn't an image (.gif .png .webp .apng).",
    ]);
    expect(await chat('!setalert missing.gif - Hydrate')).toEqual(["missing.gif isn't in the media folder."]);
    expect(listAlerts(db)).toEqual([]);
  });

  it('is mod-only', async () => {
    expect(await chat('!setalert dance.gif - Hydrate', VIEWER)).toEqual([]);
    expect(await chat('!alerts', VIEWER)).toEqual([]);
    expect(await chat('!testalert Hydrate', VIEWER)).toEqual([]);
    expect(await chat('!delalert Hydrate', VIEWER)).toEqual([]);
  });
});

describe('!alerts, !delalert and !testalert', () => {
  it('lists the alerts', async () => {
    expect(await chat('!alerts')).toEqual(['No alerts yet. Add one with !setalert or !seteventalert.']);
    await chat('!setalert -vol=80 dance.gif airhorn.mp3 Hydrate');
    await chat('!setalert -ms=3000 dance.gif - Stretch');
    expect(await chat('!alerts')).toEqual([
      'Redeem alerts: Hydrate (dance.gif + airhorn.mp3, vol 80); Stretch (dance.gif, vol 100, 3000ms).',
    ]);
    await chat('!seteventalert raid - airhorn.mp3');
    await chat('!seteventalert follow -vol=60 dance.gif chime.ogg');
    expect(await chat('!alerts')).toEqual([
      'Event alerts: follow (dance.gif + chime.ogg, vol 60); raid (airhorn.mp3, vol 100). ' +
        'Redeem alerts: Hydrate (dance.gif + airhorn.mp3, vol 80); Stretch (dance.gif, vol 100, 3000ms).',
    ]);
  });

  it('deletes by title, case-insensitively', async () => {
    await chat('!setalert dance.gif - Big Hydrate');
    expect(await chat('!delalert')).toEqual(['Usage: !delalert Reward Title']);
    expect(await chat('!delalert big hydrate')).toEqual(['Deleted the alert for big hydrate.']);
    expect(await chat('!delalert big hydrate')).toEqual(['No alert for big hydrate.']);
  });

  it('plays an alert on the connected overlays', async () => {
    await chat('!setalert -vol=30 dance.gif airhorn.mp3 Hydrate');
    expect(await chat('!testalert Hydrate')).toEqual(['No overlay is connected, so the Hydrate alert went nowhere.']);
    listen();
    expect(await chat('!testalert hydrate')).toEqual(['Playing the Hydrate alert on 1 overlay.']);
    listen();
    expect(await chat('!testalert hydrate')).toEqual(['Playing the Hydrate alert on 2 overlays.']);
    expect(played).toHaveLength(3);
    expect(played[0]).toMatchObject({ image: 'dance.gif', sound: 'airhorn.mp3', volume: 30, durationMs: 5000 });
    expect(await chat('!testalert Nope')).toEqual(['No alert for Nope.']);
    expect(await chat('!testalert')).toEqual([
      'Usage: !testalert <follow|sub|resub|gift|raid> or !testalert Reward Title',
    ]);
  });

  it('plays an event alert by event name, ahead of a reward with that title', async () => {
    await chat('!setalert dance.gif - Follow');
    expect(await chat('!testalert follow')).toEqual(['No follow alert.']);
    await chat('!seteventalert follow - chime.ogg');
    listen();
    expect(await chat('!testalert FOLLOW')).toEqual(['Playing the follow alert on 1 overlay.']);
    expect(played[0]).toMatchObject({ image: null, sound: 'chime.ogg' });
  });
});

describe('event alerts repo', () => {
  const follow = { eventType: 'follow' as const, image: 'dance.gif', sound: null, volume: 80, durationMs: 4000 };

  it('stores, replaces, lists in event order and deletes', () => {
    expect(setEventAlert(db, { ...follow, eventType: 'raid' })).toBe(false);
    expect(setEventAlert(db, follow)).toBe(false);
    expect(setEventAlert(db, { ...follow, volume: 50 })).toBe(true);
    expect(getEventAlert(db, 'follow')).toEqual({ ...follow, volume: 50 });
    expect(listEventAlerts(db).map((a) => a.eventType)).toEqual(['follow', 'raid']);
    expect(deleteEventAlert(db, 'follow')).toBe(true);
    expect(deleteEventAlert(db, 'follow')).toBe(false);
    expect(getEventAlert(db, 'follow')).toBeUndefined();
  });

  it('needs a known event type, an image or a sound, and a volume of 0-100', () => {
    expect(() => setEventAlert(db, { ...follow, eventType: 'redeem' as 'follow' })).toThrow(/CHECK/);
    expect(() => setEventAlert(db, { ...follow, image: null })).toThrow(/CHECK/);
    expect(() => setEventAlert(db, { ...follow, volume: 101 })).toThrow(/CHECK/);
  });
});

describe('!seteventalert and !deleventalert', () => {
  const usage =
    'Usage: !seteventalert <follow|sub|resub|gift|raid> [-vol=0-100] [-ms=milliseconds] image|- sound|- (- for none)';

  it('adds and replaces an event alert', async () => {
    expect(await chat('!seteventalert Sub dance.gif airhorn.mp3')).toEqual(['Added the sub alert.']);
    expect(await chat('!seteventalert sub -vol=40 -ms=3000 dance.gif -')).toEqual(['Updated the sub alert.']);
    expect(getEventAlert(db, 'sub')).toEqual({
      eventType: 'sub',
      image: 'dance.gif',
      sound: null,
      volume: 40,
      durationMs: 3000,
    });
  });

  it('rejects bad input', async () => {
    expect(await chat('!seteventalert')).toEqual([usage]);
    expect(await chat('!seteventalert redeem dance.gif -')).toEqual([usage]);
    expect(await chat('!seteventalert follow dance.gif')).toEqual([usage]);
    expect(await chat('!seteventalert follow dance.gif - extra')).toEqual([usage]);
    expect(await chat('!seteventalert follow - -')).toEqual(['An alert needs an image, a sound, or both.']);
    expect(await chat('!seteventalert follow -vol=101 dance.gif -')).toEqual([
      'Unknown option -vol=101. Options: -vol=0-100 -ms=1-60000',
    ]);
    expect(await chat('!seteventalert follow missing.gif -')).toEqual(["missing.gif isn't in the media folder."]);
    expect(listEventAlerts(db)).toEqual([]);
  });

  it('deletes an event alert', async () => {
    await chat('!seteventalert gift dance.gif -');
    expect(await chat('!deleventalert')).toEqual(['Usage: !deleventalert <follow|sub|resub|gift|raid>']);
    expect(await chat('!deleventalert GIFT')).toEqual(['Deleted the gift alert.']);
    expect(await chat('!deleventalert gift')).toEqual(['No gift alert.']);
  });

  it('is mod-only', async () => {
    expect(await chat('!seteventalert follow dance.gif -', VIEWER)).toEqual([]);
    expect(await chat('!deleventalert follow', VIEWER)).toEqual([]);
    expect(listEventAlerts(db)).toEqual([]);
  });
});

describe('redeem alerts', () => {
  const redeem = (reward: string) => ({
    type: 'redeem' as const,
    user: { login: 'alice', displayName: 'Alice' },
    reward,
    channel: 'Streamer',
  });

  it('plays the alert for a matching reward title', async () => {
    await chat('!setalert dance.gif - Hydrate');
    listen();
    const handle = createAlertHandler({ db, hub });
    handle(redeem('HYDRATE'));
    handle(redeem('Something else'));
    handle({ type: 'follow', user: { login: 'bob', displayName: 'Bob' }, channel: 'Streamer' });
    expect(played).toHaveLength(1);
    expect(played[0]).toMatchObject({ image: 'dance.gif', sound: null });
  });

  it('plays the alert for each stream event that has one', async () => {
    await chat('!seteventalert follow dance.gif -');
    await chat('!seteventalert raid - airhorn.mp3');
    listen();
    const handle = createAlertHandler({ db, hub });
    const user = { login: 'bob', displayName: 'Bob' };
    handle({ type: 'follow', user, channel: 'Streamer' });
    handle({ type: 'sub', user, channel: 'Streamer' }); // no sub alert set
    handle({ type: 'gift', user: null, count: 5, channel: 'Streamer' }); // nor a gift alert
    handle({ type: 'raid', user, viewers: 12, channel: 'Streamer' });
    handle(redeem('follow')); // a redeem never plays an event alert
    expect(played).toHaveLength(2);
    expect(played[0]).toMatchObject({ image: 'dance.gif', sound: null });
    expect(played[1]).toMatchObject({ image: null, sound: 'airhorn.mp3' });
  });

  it('stops reaching an overlay once it unsubscribes', () => {
    const unsubscribe = listen();
    unsubscribe();
    expect(hub.broadcast({ image: 'a.gif', sound: null, volume: 100, durationMs: 1 })).toBe(0);
    expect(played).toEqual([]);
  });
});
