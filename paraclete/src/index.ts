import { statSync } from 'node:fs';
import { join } from 'node:path';
import { ApiClient } from '@twurple/api';
import { loadConfig } from './config.js';
import { createAlertHandler, createAlertHub } from './core/alerts/alerts.js';
import { builtins } from './core/commands/builtins.js';
import { createCommandHandler } from './core/commands/registry.js';
import { createEventHandler } from './core/events/handlers.js';
import { syncBuiltins } from './db/commands.js';
import { openDb } from './db/index.js';
import { openEzra } from './ezra/db.js';
import { createLogger } from './logger.js';
import { createOverlayServer } from './overlay/server.js';
import { createAuthProvider } from './twitch/auth.js';
import { startEventSub } from './twitch/eventsub.js';
import { createLiveData } from './twitch/live.js';
import { createChatSender } from './twitch/sender.js';

const config = loadConfig();
const log = createLogger(config.logLevel);

log.info({ channel: config.channel, dbPath: config.dbPath }, 'paraclete starting');

const db = openDb(config.dbPath);
syncBuiltins(db, builtins);
log.info('database ready');

const { provider, userIds } = createAuthProvider(db, config, log);
const { bot: botId, broadcaster: broadcasterId } = userIds;
if (!botId || !broadcasterId) {
  for (const role of ['bot', 'broadcaster'] as const) {
    if (!userIds[role]) log.fatal(`no ${role} token; run: npm run auth:setup -- --role ${role}`);
  }
  process.exit(1);
}

const apiClient = new ApiClient({ authProvider: provider });
const ids = { broadcasterId, botId };
const sender = createChatSender(apiClient, ids, config.chatRateLimit, log);
const live = createLiveData(apiClient, broadcasterId);
const hub = createAlertHub();
const mediaExists = (name: string) => statSync(join(config.mediaDir, name), { throwIfNoEntry: false })?.isFile() ?? false;
const ezraDb = openEzra(config.ezraDbPath, log);
if (ezraDb) log.info({ path: config.ezraDbPath }, 'ezra connected (read-only)');
const ezra = { db: ezraDb, url: config.ezraUrl, onError: (err: unknown) => log.error({ err }, 'ezra lookup failed') };
// The chat link is the public site's, from EZRA_URL; the fetch may go to
// Starfold directly (its compose service name in production).
const schedule = {
  apiUrl: config.starfoldUrl,
  pageUrl: new URL('/schedule', config.ezraUrl).href,
  onError: (err: unknown) => log.error({ err }, 'schedule lookup failed'),
};
// Starfold's public commands page (/bot), linked from !commands.
const commandsPageUrl = new URL('/bot', config.ezraUrl).href;
const handleCommand = createCommandHandler({ db, live, alerts: { hub, mediaExists }, ezra, schedule, commandsPageUrl });
const handleEvent = createEventHandler({ db, live });
const handleAlert = createAlertHandler({ db, hub });
const listener = startEventSub(
  apiClient,
  ids,
  (msg) => {
    handleCommand(msg, (text) => sender.push({ text, replyTo: msg.id })).catch((err: unknown) =>
      log.error({ err, text: msg.text }, 'command failed'),
    );
  },
  (event) => {
    try {
      handleAlert(event);
    } catch (err) {
      log.error({ err, event }, 'alert failed');
    }
    handleEvent(event, (text) => sender.push({ text })).catch((err: unknown) =>
      log.error({ err, event }, 'event response failed'),
    );
  },
  log,
);

// Loopback only (in the container, 0.0.0.0, published on the host's
// loopback): nginx proxies /paraclete/ to it.
const overlay = createOverlayServer({ key: config.overlayKey, mediaDir: config.mediaDir, hub, log });
overlay.listen(config.overlayPort, config.overlayHost, () =>
  log.info({ host: config.overlayHost, port: config.overlayPort, mediaDir: config.mediaDir }, 'overlay listening'),
);

function shutdown(signal: NodeJS.Signals) {
  log.info({ signal }, 'shutting down');
  listener.stop();
  overlay.closeAllConnections();
  overlay.close();
  db.close();
  ezraDb?.close();
  process.exit(0);
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
