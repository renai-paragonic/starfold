import type { Db } from '../../db/index.js';
import { addCommand, deleteCommand, listCommands, updateCommand } from '../../db/commands.js';
import { getEventResponse, setEventEnabled, setEventTemplate } from '../../db/events.js';
import { deleteAlert, getAlert, listAlerts, setAlert } from '../../db/alerts.js';
import { mediaKind, type AlertDeps } from '../alerts/alerts.js';
import type { ChatMessage } from '../chat.js';
import { EVENT_TYPES, type EventType } from '../events/handlers.js';
import { allows, parsePermission, type Permission } from './permissions.js';

export type BuiltinContext = { db: Db; msg: ChatMessage; args: string[]; level: Permission; alerts: AlertDeps };

export type Builtin = {
  permission: Permission;
  cooldownS: number;
  run(ctx: BuiltinContext): string | null;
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

export const builtins: Record<string, Builtin> = {
  ping: { permission: 'everyone', cooldownS: 5, run: () => 'pong' },

  addcmd: {
    permission: 'moderator',
    cooldownS: 0,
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
    run({ db, args, alerts }) {
      let volume = 100;
      let durationMs = 5000;
      let i = 0;
      for (; i < args.length && /^-\w/.test(args[i]!); i++) {
        const [key, value = ''] = args[i]!.slice(1).split('=', 2);
        if (key === 'vol' && /^\d+$/.test(value) && Number(value) <= 100) volume = Number(value);
        else if (key === 'ms' && /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= MAX_ALERT_MS) {
          durationMs = Number(value);
        } else return `Unknown option ${args[i]}. Options: -vol=0-100 -ms=1-${MAX_ALERT_MS}`;
      }
      const [imageArg, soundArg, ...titleWords] = args.slice(i);
      const rewardTitle = titleWords.join(' ');
      if (!imageArg || !soundArg || !rewardTitle) return ALERT_USAGE;
      if (imageArg === '-' && soundArg === '-') return 'An alert needs an image, a sound, or both.';
      const image = checkMedia(imageArg, 'image', alerts);
      if (image.error) return image.error;
      const sound = checkMedia(soundArg, 'sound', alerts);
      if (sound.error) return sound.error;
      const replaced = setAlert(db, { rewardTitle, image: image.name, sound: sound.name, volume, durationMs });
      return `${replaced ? 'Updated' : 'Added'} the alert for ${rewardTitle}.`;
    },
  },

  delalert: {
    permission: 'moderator',
    cooldownS: 0,
    run({ db, args }) {
      const rewardTitle = args.join(' ');
      if (!rewardTitle) return 'Usage: !delalert Reward Title';
      return deleteAlert(db, rewardTitle) ? `Deleted the alert for ${rewardTitle}.` : `No alert for ${rewardTitle}.`;
    },
  },

  alerts: {
    permission: 'moderator',
    cooldownS: 0,
    run({ db }) {
      const all = listAlerts(db);
      if (all.length === 0) return 'No alerts yet. Add one with !setalert.';
      const describe = (a: (typeof all)[number]) =>
        `${a.rewardTitle} (${[a.image, a.sound].filter(Boolean).join(' + ')}, vol ${a.volume}${a.sound ? '' : `, ${a.durationMs}ms`})`;
      return `Alerts: ${all.map(describe).join('; ')}`;
    },
  },

  // Plays an alert on the overlays without a redeem, for tuning volume and timing.
  testalert: {
    permission: 'moderator',
    cooldownS: 0,
    run({ db, args, alerts }) {
      const rewardTitle = args.join(' ');
      if (!rewardTitle) return 'Usage: !testalert Reward Title';
      const alert = getAlert(db, rewardTitle);
      if (!alert) return `No alert for ${rewardTitle}.`;
      const reached = alerts.hub.broadcast(alert);
      return reached === 0
        ? `No overlay is connected, so the ${alert.rewardTitle} alert went nowhere.`
        : `Playing the ${alert.rewardTitle} alert on ${reached} overlay${reached === 1 ? '' : 's'}.`;
    },
  },

  commands: {
    permission: 'everyone',
    cooldownS: 5,
    run({ db, level }) {
      const names = [
        ...Object.entries(builtins)
          .filter(([, b]) => allows(level, b.permission))
          .map(([name]) => name),
        ...listCommands(db)
          .filter((c) => c.enabled && allows(level, c.permission))
          .map((c) => c.name),
      ].sort();
      return `Commands: ${names.map((n) => `!${n}`).join(' ')}`;
    },
  },
};
