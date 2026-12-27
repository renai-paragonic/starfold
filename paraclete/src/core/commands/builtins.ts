import type { Db } from '../../db/index.js';
import { addCommand, deleteCommand, listCommands, updateCommand } from '../../db/commands.js';
import { getEventResponse, setEventEnabled, setEventTemplate } from '../../db/events.js';
import {
  deleteAlert,
  deleteEventAlert,
  getAlert,
  getEventAlert,
  listAlerts,
  listEventAlerts,
  setAlert,
  setEventAlert,
} from '../../db/alerts.js';
import { ALERT_EVENTS, mediaKind, type Alert, type AlertDeps, type AlertEventType } from '../alerts/alerts.js';
import type { ChatMessage } from '../chat.js';
import { ezraBuiltins, type EzraDeps } from './ezra.js';
import { scheduleBuiltins, type ScheduleDeps } from './schedule.js';
import { EVENT_TYPES, type EventType } from '../events/handlers.js';
import { allows, parsePermission, type Permission } from './permissions.js';

export type BuiltinContext = {
  db: Db;
  msg: ChatMessage;
  args: string[];
  level: Permission;
  alerts: AlertDeps;
  ezra: EzraDeps | undefined;
  schedule: ScheduleDeps | undefined;
  commandsPageUrl: string | undefined;
};

// usage and description are for the public commands page (Starfold's /bot),
// which reads them from the builtin_commands table that startup fills.
export type Builtin = {
  permission: Permission;
  cooldownS: number;
  usage: string;
  description: string;
  run(ctx: BuiltinContext): string | null | Promise<string | null>;
};

const NAME = /^[a-z0-9_]{1,32}$/;
const OPTIONS_HELP = 'Options: -perm=everyone|sub|vip|mod|broadcaster -cd=seconds';

type ManageArgs = { name?: string; response?: string; permission?: Permission; cooldownS?: number; error?: string };

// [-perm=X] [-cd=N] [!]name [response...]
function parseManageArgs(args: string[]): ManageArgs {
  const out: ManageArgs = {};
  let i = 0;
  for (; i < args.length && args[i]!.startsWith('-'); i++) {
    const [key, value = ''] = args[i]!.slice(1).split('=', 2);
    if (key === 'perm' && parsePermission(value)) out.permission = parsePermission(value);
    else if (key === 'cd' && /^\d+$/.test(value)) out.cooldownS = Number(value);
    else return { error: `Unknown option ${args[i]}. ${OPTIONS_HELP}` };
  }
  const name = args[i]?.replace(/^!/, '').toLowerCase();
  if (name !== undefined && !NAME.test(name)) return { error: 'Command names use letters, numbers and _ only.' };
  out.name = name;
  const response = args.slice(i + 1).join(' ');
  if (response) out.response = response;
  return out;
}

const isEventType = (s: string | undefined): s is EventType => EVENT_TYPES.includes(s as EventType);

function checkName(name: string): string | null {
  return Object.hasOwn(builtins, name) ? `!${name} is a built-in command.` : null;
}

const ALERT_USAGE =
  'Usage: !setalert [-vol=0-100] [-ms=milliseconds] image|- sound|- Reward Title (- for none; the title goes last)';
const MAX_ALERT_MS = 60_000;

// One media argument: '-' for none, else a bare file name of the right kind
// that is in the media folder.
function checkMedia(arg: string, kind: 'image' | 'sound', alerts: AlertDeps): { name: string | null; error?: string } {
  if (arg === '-') return { name: null };
  const what = kind === 'image' ? 'an image (.gif .png .webp .apng)' : 'a sound (.mp3 .ogg .wav)';
  if (mediaKind(arg) !== kind) return { name: null, error: `${arg} isn't ${what}.` };
  if (!alerts.mediaExists(arg)) return { name: null, error: `${arg} isn't in the media folder.` };
  return { name: arg };
}

// [-vol=N] [-ms=N] image|- sound|- [rest...]. Returns null when the image or
// sound argument is missing, so the caller can answer with its own usage.
function parseAlertArgs(args: string[], alerts: AlertDeps): { alert: Alert; rest: string[] } | { error: string } | null {
  let volume = 100;
  let durationMs = 5000;
  let i = 0;
  for (; i < args.length && /^-\w/.test(args[i]!); i++) {
    const [key, value = ''] = args[i]!.slice(1).split('=', 2);
    if (key === 'vol' && /^\d+$/.test(value) && Number(value) <= 100) volume = Number(value);
    else if (key === 'ms' && /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= MAX_ALERT_MS) {
      durationMs = Number(value);
    } else return { error: `Unknown option ${args[i]}. Options: -vol=0-100 -ms=1-${MAX_ALERT_MS}` };
  }
  const [imageArg, soundArg, ...rest] = args.slice(i);
  if (!imageArg || !soundArg) return null;
  if (imageArg === '-' && soundArg === '-') return { error: 'An alert needs an image, a sound, or both.' };
  const image = checkMedia(imageArg, 'image', alerts);
  if (image.error) return { error: image.error };
  const sound = checkMedia(soundArg, 'sound', alerts);
  if (sound.error) return { error: sound.error };
  return { alert: { image: image.name, sound: sound.name, volume, durationMs }, rest };
}

const isAlertEvent = (s: string | undefined): s is AlertEventType => ALERT_EVENTS.includes(s as AlertEventType);

const describeAlert = (name: string, a: Alert) =>
  `${name} (${[a.image, a.sound].filter(Boolean).join(' + ')}, vol ${a.volume}${a.sound ? '' : `, ${a.durationMs}ms`})`;

function playAlert(alerts: AlertDeps, name: string, alert: Alert): string {
  const reached = alerts.hub.broadcast(alert);
  return reached === 0
    ? `No overlay is connected, so the ${name} alert went nowhere.`
    : `Playing the ${name} alert on ${reached} overlay${reached === 1 ? '' : 's'}.`;
}

export const builtins: Record<string, Builtin> = {
  ping: {
    permission: 'everyone',
    cooldownS: 5,
    usage: '!ping',
    description: 'Checks that the bot is awake: it answers pong.',
    run: () => 'pong',
  },

  addcmd: {
    permission: 'moderator',
    cooldownS: 0,
    usage: '!addcmd [-perm=level] [-cd=seconds] !name response',
    description:
      'Adds a custom command. Level is everyone, sub, vip, mod or broadcaster (everyone if left out); the cooldown is 5 seconds if left out.',
    run({ db, msg, args }) {
      const a = parseManageArgs(args);
      if (a.error) return a.error;
      if (!a.name || !a.response) return `Usage: !addcmd [-perm=X] [-cd=N] !name response. ${OPTIONS_HELP}`;
      const reserved = checkName(a.name);
      if (reserved) return reserved;
      const added = addCommand(db, {
        name: a.name,
        response: a.response,
        permission: a.permission ?? 'everyone',
        cooldownS: a.cooldownS ?? 5,
        createdBy: msg.userLogin,
      });
      return added ? `Added !${a.name}.` : `!${a.name} already exists; use !editcmd.`;
    },
  },

  editcmd: {
    permission: 'moderator',
    cooldownS: 0,
    usage: '!editcmd [-perm=level] [-cd=seconds] !name [new response]',
    description: "Changes a custom command's response, level or cooldown.",
    run({ db, args }) {
      const a = parseManageArgs(args);
      if (a.error) return a.error;
      if (!a.name || (a.response === undefined && a.permission === undefined && a.cooldownS === undefined)) {
        return `Usage: !editcmd [-perm=X] [-cd=N] !name [new response]. ${OPTIONS_HELP}`;
      }
      const reserved = checkName(a.name);
      if (reserved) return reserved;
      const updated = updateCommand(db, a.name, a);
      return updated ? `Updated !${a.name}.` : `!${a.name} doesn't exist.`;
    },
  },

  delcmd: {
    permission: 'moderator',
    cooldownS: 0,
    usage: '!delcmd !name',
    description: 'Deletes a custom command.',
    run({ db, args }) {
      const name = args[0]?.replace(/^!/, '').toLowerCase();
      if (!name) return 'Usage: !delcmd !name';
      const reserved = checkName(name);
      if (reserved) return reserved;
      return deleteCommand(db, name) ? `Deleted !${name}.` : `!${name} doesn't exist.`;
    },
  },

  seteventmsg: {
    permission: 'moderator',
    cooldownS: 0,
    usage: `!seteventmsg ${EVENT_TYPES.join('|')} message`,
    description: 'Sets the chat message the bot sends for a stream event.',
    run({ db, args }) {
      const type = args[0]?.toLowerCase();
      const template = args.slice(1).join(' ');
      if (!isEventType(type) || !template) return `Usage: !seteventmsg <${EVENT_TYPES.join('|')}> message`;
      setEventTemplate(db, type, template);
      return `Updated the ${type} message.`;
    },
  },

  // !eventmsg type shows the message; !eventmsg type on|off toggles it.
  eventmsg: {
    permission: 'moderator',
    cooldownS: 0,
    usage: `!eventmsg ${EVENT_TYPES.join('|')} [on|off]`,
    description: "Shows a stream event's chat message, or turns it on or off.",
    run({ db, args }) {
      const type = args[0]?.toLowerCase();
      const toggle = args[1]?.toLowerCase();
      const usage = `Usage: !eventmsg <${EVENT_TYPES.join('|')}> [on|off]`;
      if (!isEventType(type)) return usage;
      if (toggle === undefined) {
        const { template, enabled } = getEventResponse(db, type);
        return `${type} (${enabled ? 'on' : 'off'}): ${template}`;
      }
      if (toggle !== 'on' && toggle !== 'off') return usage;
      setEventEnabled(db, type, toggle === 'on');
      return `Turned the ${type} message ${toggle}.`;
    },
  },

  // !setalert [-vol=N] [-ms=N] image|- sound|- Reward Title
  setalert: {
    permission: 'moderator',
    cooldownS: 0,
    usage: '!setalert [-vol=0-100] [-ms=milliseconds] image|- sound|- Reward Title',
    description:
      'Sets the overlay alert for a channel point reward. Use - for no image or no sound. -ms is how long an alert without a sound stays up (5000 if left out).',
    run({ db, args, alerts }) {
      const parsed = parseAlertArgs(args, alerts);
      if (parsed && 'error' in parsed) return parsed.error;
      const rewardTitle = parsed?.rest.join(' ');
      if (!parsed || !rewardTitle) return ALERT_USAGE;
      const replaced = setAlert(db, { rewardTitle, ...parsed.alert });
      return `${replaced ? 'Updated' : 'Added'} the alert for ${rewardTitle}.`;
    },
  },

  // !seteventalert type [-vol=N] [-ms=N] image|- sound|-
  seteventalert: {
    permission: 'moderator',
    cooldownS: 0,
    usage: `!seteventalert ${ALERT_EVENTS.join('|')} [-vol=0-100] [-ms=milliseconds] image|- sound|-`,
    description: 'Sets the overlay alert for a stream event. The options work as in !setalert.',
    run({ db, args, alerts }) {
      const type = args[0]?.toLowerCase();
      const usage = `Usage: !seteventalert <${ALERT_EVENTS.join('|')}> [-vol=0-100] [-ms=milliseconds] image|- sound|- (- for none)`;
      if (!isAlertEvent(type)) return usage;
      const parsed = parseAlertArgs(args.slice(1), alerts);
      if (parsed && 'error' in parsed) return parsed.error;
      if (!parsed || parsed.rest.length > 0) return usage;
      const replaced = setEventAlert(db, { eventType: type, ...parsed.alert });
      return `${replaced ? 'Updated' : 'Added'} the ${type} alert.`;
    },
  },

  deleventalert: {
    permission: 'moderator',
    cooldownS: 0,
    usage: `!deleventalert ${ALERT_EVENTS.join('|')}`,
    description: "Deletes a stream event's overlay alert.",
    run({ db, args }) {
      const type = args[0]?.toLowerCase();
      if (!isAlertEvent(type)) return `Usage: !deleventalert <${ALERT_EVENTS.join('|')}>`;
      return deleteEventAlert(db, type) ? `Deleted the ${type} alert.` : `No ${type} alert.`;
    },
  },

  delalert: {
    permission: 'moderator',
    cooldownS: 0,
    usage: '!delalert Reward Title',
    description: "Deletes a channel point reward's overlay alert.",
    run({ db, args }) {
      const rewardTitle = args.join(' ');
      if (!rewardTitle) return 'Usage: !delalert Reward Title';
      return deleteAlert(db, rewardTitle) ? `Deleted the alert for ${rewardTitle}.` : `No alert for ${rewardTitle}.`;
    },
  },

  alerts: {
    permission: 'moderator',
    cooldownS: 0,
    usage: '!alerts',
    description: 'Lists the overlay alerts for stream events and channel point rewards.',
    run({ db }) {
      const events = listEventAlerts(db).map((a) => describeAlert(a.eventType, a));
      const rewards = listAlerts(db).map((a) => describeAlert(a.rewardTitle, a));
      if (events.length === 0 && rewards.length === 0) return 'No alerts yet. Add one with !setalert or !seteventalert.';
      return [
        events.length > 0 ? `Event alerts: ${events.join('; ')}.` : '',
        rewards.length > 0 ? `Redeem alerts: ${rewards.join('; ')}.` : '',
      ]
        .filter(Boolean)
        .join(' ');
    },
  },

  // Plays an alert on the overlays without the event, for tuning volume and timing.
  // A one-word event name means the event alert, even if a reward has that title.
  testalert: {
    permission: 'moderator',
    cooldownS: 0,
    usage: `!testalert ${ALERT_EVENTS.join('|')} or !testalert Reward Title`,
    description: 'Plays an alert on the overlay without the event, for tuning its volume and timing.',
    run({ db, args, alerts }) {
      const name = args.join(' ');
      if (!name) return `Usage: !testalert <${ALERT_EVENTS.join('|')}> or !testalert Reward Title`;
      const type = name.toLowerCase();
      if (isAlertEvent(type)) {
        const alert = getEventAlert(db, type);
        return alert ? playAlert(alerts, type, alert) : `No ${type} alert.`;
      }
      const alert = getAlert(db, name);
      return alert ? playAlert(alerts, alert.rewardTitle, alert) : `No alert for ${name}.`;
    },
  },

  commands: {
    permission: 'everyone',
    cooldownS: 5,
    usage: '!commands',
    description: 'Lists the commands you can use, with a link to this page.',
    run({ db, level, commandsPageUrl }) {
      const names = [
        ...Object.entries(builtins)
          .filter(([, b]) => allows(level, b.permission))
          .map(([name]) => name),
        ...listCommands(db)
          .filter((c) => c.enabled && allows(level, c.permission))
          .map((c) => c.name),
      ].sort();
      const list = `Commands: ${names.map((n) => `!${n}`).join(' ')}`;
      return commandsPageUrl ? `${list} · Details: ${commandsPageUrl}` : list;
    },
  },

  ...ezraBuiltins,
  ...scheduleBuiltins,
};
