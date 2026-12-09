import type { Builtin } from './builtins.js';

// apiUrl is where the bot fetches /schedule/next.json (in production, Starfold
// by its compose service name); pageUrl is the public /schedule link for chat.
export type ScheduleDeps = {
  apiUrl: string;
  pageUrl: string;
  fetch?: typeof fetch;
  now?: () => number;
  onError: (err: unknown) => void;
};

// Starfold's /schedule/next.json; stream is null when nothing is scheduled.
type NextStream = {
  live: boolean;
  date: string; // yyyy-MM-dd, Central
  weekday: string;
  startCentral: string; // HH:mm
  startUtc: string;
  series: string | null;
  topic: string | null;
  guestName: string | null;
};

const TIMEOUT_MS = 5000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "19:00" -> "7 PM", "19:30" -> "7:30 PM"
function clock(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}

function until(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'}`;
  const days = Math.round(hours / 24);
  return `${days} days`;
}

// "Series: Topic, with Guest", leaving out whatever is empty.
function describe(s: NextStream): string {
  const title = [s.series, s.topic].filter(Boolean).join(': ');
  return [title, s.guestName && `with ${s.guestName}`].filter(Boolean).join(', ');
}

function answer(s: NextStream | null, pageUrl: string, now: number): string {
  if (!s) return `Nothing is on the schedule yet. Keep an eye on ${pageUrl}`;
  const what = describe(s);
  if (s.live) return `Live now${what ? `: ${what}` : ''}! Full schedule: ${pageUrl}`;
  const [, month = 1, day = 1] = s.date.split('-').map(Number);
  const when = `${s.weekday}, ${MONTHS[month - 1]} ${day} at ${clock(s.startCentral)} CT`;
  const start = Date.parse(s.startUtc);
  const soon = Number.isNaN(start) ? '' : ` (in ${until(start - now)})`;
  return `Next stream: ${when}${soon}${what ? `: ${what}` : ''}. Full schedule: ${pageUrl}`;
}

export const scheduleBuiltins: Record<string, Builtin> = {
  schedule: {
    permission: 'everyone',
    cooldownS: 10,
    usage: '!schedule',
    description: "Shows the next stream (or what's live now), with a link to the full schedule.",
    async run({ schedule }) {
      if (!schedule) return null;
      const { pageUrl, onError } = schedule;
      try {
        const res = await (schedule.fetch ?? fetch)(`${schedule.apiUrl}/schedule/next.json`, {
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok) throw new Error(`next.json answered ${res.status}`);
        const { stream } = (await res.json()) as { stream: NextStream | null };
        return answer(stream, pageUrl, (schedule.now ?? Date.now)());
      } catch (err) {
        onError(err);
        return `The schedule is at ${pageUrl}`;
      }
    },
  },
};
