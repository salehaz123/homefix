import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';

import { getOrCreateHome } from './homes.js';
import { prisma } from './prisma.js';

/**
 * The AI home assistant: answers "can I fix this myself, or do I need a technician?",
 * using what HomeFix knows about the user's home. It can also suggest buttons
 * (report a fault, add a reminder, open a page). Nothing changes unless the user taps one.
 */

export const DEFAULT_MODEL = 'claude-sonnet-5-5';
export const LEVELS = ['DIY', 'CAREFUL', 'PRO', 'EMERGENCY'] as const;
export type Level = (typeof LEVELS)[number];

const LANGUAGE_NAMES = { en: 'English', ar: 'Arabic (simple, everyday Levantine/Palestinian style)', he: 'Hebrew' } as const;
export type AppLanguage = keyof typeof LANGUAGE_NAMES;

/** How many earlier messages the assistant sees (older ones are left out to keep it fast and cheap). */
export const HISTORY_MESSAGES = 20;
const MAX_TOOL_ROUNDS = 3;

// ---------- the AI service (replaceable in tests) ----------

type CreateMessage = (params: Anthropic.MessageCreateParamsNonStreaming) => Promise<Anthropic.Message>;

let testClient: CreateMessage | null = null;
let client: Anthropic | null = null;

/** Tests use a pretend AI so they run without a key and without cost. */
export function setAiForTests(fake: CreateMessage | null) {
  testClient = fake;
}

/** The assistant works only when the server has an API key (ANTHROPIC_API_KEY in .env). */
export function aiEnabled(): boolean {
  return Boolean(testClient || process.env.ANTHROPIC_API_KEY);
}

/** One call to the AI (the pretend one in tests). Also used to read appliance labels. */
export function createMessage(params: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message> {
  if (testClient) return testClient(params);
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 60_000, maxRetries: 1 });
  return client.messages.create(params);
}

// ---------- what the assistant knows about the home ----------

const DAY = 86_400_000;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const daysFrom = (today: string, d: Date) => Math.round((Date.parse(ymd(d)) - Date.parse(today)) / DAY);

export type HomeContext = {
  text: string;
  applianceIds: Set<string>;
  repairIds: Set<string>;
  taskIds: Set<string>;
};

/** A short, plain summary of the home for the assistant, plus the ids it may link to. */
export async function buildHomeContext(userId: string, today: string): Promise<HomeContext> {
  const homeIds = [(await getOrCreateHome(userId)).id]; // the home the user is looking at
  const [appliances, repairs, tasks] = await Promise.all([
    prisma.appliance.findMany({ where: { homeId: { in: homeIds }, archivedAt: null }, orderBy: { createdAt: 'asc' }, take: 60 }),
    prisma.repair.findMany({
      where: { appliance: { homeId: { in: homeIds } } },
      include: { appliance: { select: { name: true } } },
      orderBy: { reportedAt: 'desc' },
      take: 30,
    }),
    prisma.maintenanceTask.findMany({
      where: { homeId: { in: homeIds }, isActive: true },
      include: { appliance: { select: { name: true } } },
      orderBy: { nextDueAt: 'asc' },
      take: 60,
    }),
  ]);

  const lines: string[] = [];
  lines.push(`APPLIANCES (${appliances.length}):`);
  if (appliances.length === 0) lines.push('- none yet');
  for (const a of appliances) {
    const parts = [`[id=${a.id}] ${a.name} (${a.category})`];
    const make = [a.brand, a.model].filter(Boolean).join(' ');
    if (make) parts.push(make);
    if (a.room) parts.push(`room: ${a.room}`);
    if (a.purchaseDate) parts.push(`bought ${ymd(a.purchaseDate)}`);
    if (a.warrantyUntil) {
      const left = daysFrom(today, a.warrantyUntil);
      parts.push(
        left >= 0
          ? `UNDER WARRANTY until ${ymd(a.warrantyUntil)} (${left} days left)`
          : `warranty ended ${ymd(a.warrantyUntil)}`,
      );
    } else parts.push('warranty: unknown');
    lines.push(`- ${parts.join(' · ')}`);
  }

  const year = today.slice(0, 4);
  const spentThisYear = repairs
    .filter((r) => r.cost != null && ymd(r.fixedAt ?? r.reportedAt).startsWith(year))
    .reduce((sum, r) => sum + Number(r.cost), 0);
  lines.push('', `REPAIRS (latest ${repairs.length}; spent on repairs in ${year}: ₪${spentThisYear.toFixed(2)}):`);
  if (repairs.length === 0) lines.push('- none yet');
  for (const r of repairs) {
    const parts = [`[id=${r.id}] ${r.title}`, `on ${r.appliance.name}`, r.status, `reported ${ymd(r.reportedAt)}`];
    if (r.fixedAt) parts.push(`fixed ${ymd(r.fixedAt)}`);
    if (r.cost != null) parts.push(`₪${Number(r.cost).toFixed(2)}`);
    const who = [r.technicianName, r.company].filter(Boolean).join(', ');
    if (who) parts.push(`technician: ${who}`);
    if (r.description) parts.push(`notes: ${r.description.slice(0, 200)}`);
    lines.push(`- ${parts.join(' · ')}`);
  }

  lines.push('', `MAINTENANCE TASKS (${tasks.length}):`);
  if (tasks.length === 0) lines.push('- none yet');
  for (const task of tasks) {
    const parts = [`[id=${task.id}] ${task.title}`];
    if (task.appliance) parts.push(`for ${task.appliance.name}`);
    if (task.intervalDays) parts.push(`every ${task.intervalDays} days`);
    if (task.nextDueAt) {
      const d = daysFrom(today, task.nextDueAt);
      parts.push(d < 0 ? `OVERDUE by ${-d} days (was due ${ymd(task.nextDueAt)})` : `next ${ymd(task.nextDueAt)}`);
    }
    lines.push(`- ${parts.join(' · ')}`);
  }

  return {
    text: lines.join('\n'),
    applianceIds: new Set(appliances.map((a) => a.id)),
    repairIds: new Set(repairs.map((r) => r.id)),
    taskIds: new Set(tasks.map((t) => t.id)),
  };
}

// ---------- instructions ----------

export function systemPrompt(language: AppLanguage, today: string, home: string): string {
  return `You are the HomeFix home assistant, inside an app that helps people look after their home and appliances (in Israel).
Today is ${today}. The app is set to ${LANGUAGE_NAMES[language]}: answer in that language, unless the user writes in another language, then answer in theirs.

YOUR JOB
- Help the user decide: can they safely fix it themselves, or do they need a technician (or emergency help)?
- If they can do it: give short, numbered, practical steps a non-expert can follow, with the tools they need.
- If it needs a professional: say so clearly and say what kind (electrician, plumber, AC technician, the brand's service center...).
- Use the user's home data below. Refer to their appliances by name. If an appliance is UNDER WARRANTY, tell them to contact the manufacturer/service center first, because the repair should be free and opening it themselves may cancel the warranty.
- You can also answer questions about their own data (spending, warranties, what is due) and general home-care questions.

SAFETY RULES (never break them)
- Smell of gas: tell them right away to not switch anything on or off, not light a flame, open windows, close the gas valve if safe, leave, and call the fire and rescue service at 102 (or the gas company). Level EMERGENCY.
- Burning smell, smoke, sparks, a hot or scorched socket, or a breaker that trips again and again: switch off the power at the electrical panel and call a licensed electrician (103 = Israel Electric for power outages). Fire: 102. Level EMERGENCY or PRO.
- Never give steps that open the electrical panel, change wiring, work on gas appliances or gas pipes, handle AC refrigerant, open a microwave, or work inside a water heater. These are always PRO.
- A big water leak: close the main water valve, switch off electricity near the water, then call a plumber.
- Always tell them to unplug the appliance or switch off its power before checking anything inside it.
- If someone may be hurt: medical emergency 101.
- When unsure, choose the safer level.

HOW TO ANSWER
- Short and clear: usually under 150 words. Plain text only, no markdown, no ** or #. Use "1." "2." for steps and "•" for lists.
- Ask one short question if you really need more details (for example the error code shown on the display, or a photo).
- If the user sends a photo, describe what you see that matters, then help.
- Stay on home topics (home, appliances, repairs, maintenance, safety). Politely decline other topics.
- Never invent facts about their home that are not in the data below.

TOOLS (they add buttons under your answer; nothing happens unless the user taps them)
- set_level: call it once for every answer about a problem or repair.
- suggest_report_fault: when there is a real fault to record, especially when a technician is needed.
- suggest_reminder: when a recurring maintenance task would prevent the problem (for example cleaning a filter every 90 days).
- suggest_open: to link to one of their appliances, repairs or tasks, or to the night check, troubleshooting guides or notifications.
Only use ids that appear in the home data. Write tool titles in the same language as your answer.

THE USER'S HOME
${home}`;
}

const TOOLS: Anthropic.Tool[] = [
  {
    name: 'set_level',
    description: 'How safe it is for the user to handle this themselves. Call once for every answer about a problem.',
    input_schema: {
      type: 'object',
      properties: {
        level: {
          type: 'string',
          enum: [...LEVELS],
          description:
            'DIY = safe to do yourself; CAREFUL = can do it yourself with care; PRO = needs a technician; EMERGENCY = danger now (gas, fire, electricity, flood)',
        },
      },
      required: ['level'],
    },
  },
  {
    name: 'suggest_report_fault',
    description: 'Adds a button that opens the "report a fault" form, already filled in.',
    input_schema: {
      type: 'object',
      properties: {
        applianceId: { type: 'string', description: 'id of the appliance from the home data, if known' },
        title: { type: 'string', description: 'short name of the fault, max 120 characters' },
        details: { type: 'string', description: 'what happened, max 500 characters' },
      },
      required: ['title'],
    },
  },
  {
    name: 'suggest_reminder',
    description: 'Adds a button that creates a recurring maintenance reminder when tapped.',
    input_schema: {
      type: 'object',
      properties: {
        applianceId: { type: 'string', description: 'id of the appliance from the home data, if any' },
        title: { type: 'string', description: 'what to do, max 120 characters' },
        intervalDays: { type: 'integer', description: 'repeat every N days (1–3650)' },
        firstDate: { type: 'string', description: 'first date, YYYY-MM-DD, today or later' },
      },
      required: ['title', 'intervalDays', 'firstDate'],
    },
  },
  {
    name: 'suggest_open',
    description: 'Adds a button that opens a page of the app.',
    input_schema: {
      type: 'object',
      properties: {
        page: {
          type: 'string',
          enum: ['APPLIANCE', 'REPAIR', 'TASK', 'NIGHT_CHECK', 'TROUBLESHOOTING', 'NOTIFICATIONS'],
        },
        id: { type: 'string', description: 'id from the home data (needed for APPLIANCE, REPAIR and TASK)' },
      },
      required: ['page'],
    },
  },
];

// ---------- buttons the assistant may suggest ----------

export type AssistantAction =
  | { type: 'REPORT_FAULT'; applianceId: string | null; title: string; details: string | null }
  | { type: 'ADD_REMINDER'; applianceId: string | null; title: string; intervalDays: number; firstDate: string }
  | { type: 'OPEN'; page: 'APPLIANCE' | 'REPAIR' | 'TASK' | 'NIGHT_CHECK' | 'TROUBLESHOOTING' | 'NOTIFICATIONS'; id: string | null };

const text = (max: number) => z.string().trim().min(1).transform((s) => s.slice(0, max));
const reportInput = z.object({ applianceId: z.string().optional(), title: text(120), details: z.string().trim().optional() });
const reminderInput = z.object({
  applianceId: z.string().optional(),
  title: text(120),
  intervalDays: z.coerce.number().int().min(1).max(3650),
  firstDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
const openInput = z.object({
  page: z.enum(['APPLIANCE', 'REPAIR', 'TASK', 'NIGHT_CHECK', 'TROUBLESHOOTING', 'NOTIFICATIONS']),
  id: z.string().optional(),
});

/**
 * Turns one tool call into a button, or null when it is not valid
 * (unknown tool, bad values, or an id that is not in the user's home).
 */
export function toAction(name: string, input: unknown, home: HomeContext, today: string): AssistantAction | Level | null {
  if (name === 'set_level') {
    const level = (input as { level?: unknown } | null)?.level;
    return LEVELS.includes(level as Level) ? (level as Level) : null;
  }
  const knownAppliance = (id: string | undefined) => (id && home.applianceIds.has(id) ? id : null);

  if (name === 'suggest_report_fault') {
    const r = reportInput.safeParse(input);
    if (!r.success) return null;
    return {
      type: 'REPORT_FAULT',
      applianceId: knownAppliance(r.data.applianceId),
      title: r.data.title,
      details: r.data.details ? r.data.details.slice(0, 500) : null,
    };
  }
  if (name === 'suggest_reminder') {
    const r = reminderInput.safeParse(input);
    if (!r.success || Number.isNaN(Date.parse(r.data.firstDate))) return null;
    return {
      type: 'ADD_REMINDER',
      applianceId: knownAppliance(r.data.applianceId),
      title: r.data.title,
      intervalDays: r.data.intervalDays,
      firstDate: r.data.firstDate < today ? today : r.data.firstDate,
    };
  }
  if (name === 'suggest_open') {
    const r = openInput.safeParse(input);
    if (!r.success) return null;
    const { page, id } = r.data;
    const ids = { APPLIANCE: home.applianceIds, REPAIR: home.repairIds, TASK: home.taskIds } as const;
    if (page === 'APPLIANCE' || page === 'REPAIR' || page === 'TASK') {
      return id && ids[page].has(id) ? { type: 'OPEN', page, id } : null;
    }
    return { type: 'OPEN', page, id: null };
  }
  return null;
}

// ---------- one turn of the conversation ----------

export type HistoryMessage = { role: 'USER' | 'ASSISTANT'; text: string; hadImage: boolean };

/** Earlier messages in the shape the AI expects: starting with the user, alternating, text only. */
export function historyForAi(history: HistoryMessage[]): Anthropic.MessageParam[] {
  const out: Anthropic.MessageParam[] = [];
  for (const m of history.slice(-HISTORY_MESSAGES)) {
    const role = m.role === 'USER' ? 'user' : 'assistant';
    if (out.length === 0 && role === 'assistant') continue;
    const content = (m.hadImage ? '[The user sent a photo here.]\n' : '') + m.text.slice(0, 2000);
    const last = out[out.length - 1];
    if (last && last.role === role) last.content = `${last.content as string}\n\n${content}`;
    else out.push({ role, content });
  }
  // The new question is added after this, so the history must end with an answer.
  if (out.length && out[out.length - 1].role === 'user') out.pop();
  return out;
}

export type AssistantReply = {
  text: string;
  level: Level | null;
  actions: AssistantAction[];
  /** What the answer used, for the admin dashboard. */
  usage: { model: string; inputTokens: number; outputTokens: number };
};

export async function askAssistant(options: {
  language: AppLanguage;
  today: string;
  home: HomeContext;
  history: HistoryMessage[];
  question: string;
  image?: { data: Buffer; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' };
}): Promise<AssistantReply> {
  const { language, today, home } = options;
  const userContent: Anthropic.ContentBlockParam[] = [];
  if (options.image) {
    userContent.push({
      type: 'image',
      source: { type: 'base64', media_type: options.image.mediaType, data: options.image.data.toString('base64') },
    });
  }
  userContent.push({ type: 'text', text: options.question });

  const messages: Anthropic.MessageParam[] = [...historyForAi(options.history), { role: 'user', content: userContent }];
  const texts: string[] = [];
  const actions: AssistantAction[] = [];
  let level: Level | null = null;
  const model = process.env.AI_MODEL || DEFAULT_MODEL;
  const usage = { model, inputTokens: 0, outputTokens: 0 };

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const response = await createMessage({
      model,
      max_tokens: 1024,
      system: systemPrompt(language, today, home.text),
      tools: TOOLS,
      messages,
    });

    usage.inputTokens += response.usage?.input_tokens ?? 0;
    usage.outputTokens += response.usage?.output_tokens ?? 0;

    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of response.content) {
      if (block.type === 'text' && block.text.trim()) texts.push(block.text.trim());
      if (block.type === 'tool_use') {
        const result = toAction(block.name, block.input, home, today);
        if (typeof result === 'string') level = result;
        else if (result && actions.length < 4) actions.push(result);
        results.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: result ? 'Done: the button is shown under your answer.' : 'Not shown: invalid values or unknown id.',
          is_error: !result,
        });
      }
    }

    if (response.stop_reason !== 'tool_use') break;
    messages.push({ role: 'assistant', content: response.content });
    messages.push({ role: 'user', content: results });
  }

  return { text: texts.join('\n\n').replace(/\*\*/g, '').trim(), level, actions, usage };
}
