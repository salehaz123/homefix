import { Router } from 'express';
import { z } from 'zod';

import { isNightCheckDone, NIGHT_ITEMS } from '../lib/notifications.js';
import { prisma } from '../lib/prisma.js';
import { addDays, dateString } from '../lib/validation.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { getSettings, userClock } from './notifications.js';

/**
 * The evening safety check: fridge door closed, gas off, water heater off,
 * washing machine not running, front door locked...
 */
export const nightCheckRouter = Router();
nightCheckRouter.use(requireAuth);

export const HISTORY_DAYS = 14;

const DAY = 86_400_000;

/** Days in a row the check was done, counting back from today (or from yesterday if today is not done yet). */
export function streak(doneDays: Set<string>, today: string): number {
  let day = Date.parse(today);
  if (!doneDays.has(today)) day -= DAY;
  let count = 0;
  while (doneDays.has(new Date(day).toISOString().slice(0, 10))) {
    count++;
    day -= DAY;
  }
  return count;
}

/**
 * Was a night's check complete? Each night is judged by the items the user had chosen that night,
 * so changing the settings later doesn't change old results. Today (still open) uses the current choice,
 * and so do nights saved before we kept the choice.
 */
export function nightDone(check: { items: string[]; required: string[] }, chosen: string[], isToday: boolean) {
  const required = isToday || check.required.length === 0 ? chosen : check.required;
  return isNightCheckDone(check.items, required);
}

/** Today's check, the chosen items, the last two weeks, and the streak. */
async function summary(userId: string, date: Date) {
  const today = date.toISOString().slice(0, 10);
  const [settings, checks] = await Promise.all([
    getSettings(userId),
    // All nights (one small row per night), so a long streak is counted in full.
    prisma.nightCheck.findMany({
      where: { userId, date: { lte: date } },
      select: { date: true, items: true, required: true },
      orderBy: { date: 'desc' },
    }),
  ]);
  const chosen = settings.nightItems;
  const doneDays = new Set(
    checks
      .filter((c) => nightDone(c, chosen, c.date.toISOString().slice(0, 10) === today))
      .map((c) => c.date.toISOString().slice(0, 10)),
  );
  const todays = checks.find((c) => c.date.toISOString().slice(0, 10) === today);

  const history = Array.from({ length: HISTORY_DAYS }, (_, i) => {
    const day = addDays(date, -i).toISOString().slice(0, 10);
    return { date: day, done: doneDays.has(day) };
  });

  return {
    date: today,
    items: todays?.items ?? [],
    chosen,
    done: doneDays.has(today),
    streak: streak(doneDays, today),
    history,
  };
}

// GET /api/night-check?today=YYYY-MM-DD
nightCheckRouter.get('/', async (req, res) => {
  res.json(await summary(req.userId!, userClock(req).date));
});

const saveSchema = z.object({
  date: dateString,
  items: z.array(z.enum(NIGHT_ITEMS)).transform((items) => [...new Set(items)]),
});

// PUT /api/night-check — save which items are checked for a day
nightCheckRouter.put('/', async (req, res) => {
  const parsed = saveSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT', details: parsed.error.issues });
    return;
  }
  const userId = req.userId!;
  const { date, items } = parsed.data;
  const required = (await getSettings(userId)).nightItems; // what counted as "all done" that night
  await prisma.nightCheck.upsert({
    where: { userId_date: { userId, date } },
    create: { userId, date, items, required },
    update: { items, required },
  });
  res.json(await summary(userId, date));
});
