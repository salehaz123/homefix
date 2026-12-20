import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';

import { canEdit, getOrCreateHome } from '../lib/homes.js';
import { prisma } from '../lib/prisma.js';
import { REPORT_TEXT, type ReportLanguage } from '../lib/reportText.js';
import { requireAuth } from '../middleware/requireAuth.js';

/**
 * Taking the home's records out of the app:
 * - a maintenance history report to print or save as PDF (useful when selling or renting out the home),
 * - the same as a CSV file for Excel,
 * - a backup file of everything, which can be loaded back (restore).
 *
 * The report and files open in the browser, which can't send the login header,
 * so the app first asks for a short-lived signed link (like document files).
 */
export const exportRouter = Router();

const LINK_MINUTES = 10;
const KINDS = ['report', 'csv', 'backup'] as const;
type Kind = (typeof KINDS)[number];
type Link = { uid: string; home: string; kind: Kind; lang: ReportLanguage };

// POST /api/export/link — { kind, language } → { url } valid for 10 minutes
exportRouter.post('/link', requireAuth, async (req, res) => {
  const parsed = z
    .object({ kind: z.enum(KINDS), language: z.enum(['en', 'ar', 'he']).catch('en') })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT' });
    return;
  }
  const home = await getOrCreateHome(req.userId!);
  const payload: Link = { uid: req.userId!, home: home.id, kind: parsed.data.kind, lang: parsed.data.language };
  const sig = jwt.sign(payload, process.env.JWT_SECRET as string, { expiresIn: `${LINK_MINUTES}m`, audience: 'export' });
  res.json({ url: `/api/export/${parsed.data.kind}?sig=${sig}` });
});

/** Checks a signed link and that the person is still in the home. */
async function openLink(sig: unknown, kind: Kind): Promise<Link | null> {
  try {
    const payload = jwt.verify(String(sig ?? ''), process.env.JWT_SECRET as string, { audience: 'export' }) as Link;
    if (payload.kind !== kind) return null;
    const member = await prisma.homeMember.findUnique({ where: { homeId_userId: { homeId: payload.home, userId: payload.uid } } });
    return member ? payload : null;
  } catch {
    return null;
  }
}

/** Everything recorded for one home. */
async function homeRecords(homeId: string) {
  const [home, appliances, tasks, repairs] = await Promise.all([
    prisma.home.findUniqueOrThrow({ where: { id: homeId } }),
    prisma.appliance.findMany({ where: { homeId }, orderBy: [{ room: 'asc' }, { name: 'asc' }] }),
    prisma.maintenanceTask.findMany({
      where: { homeId },
      orderBy: { createdAt: 'asc' },
      include: {
        appliance: { select: { id: true, name: true } },
        logs: { orderBy: { doneAt: 'desc' }, include: { doneBy: { select: { name: true } } } },
      },
    }),
    prisma.repair.findMany({
      where: { appliance: { homeId } },
      orderBy: { reportedAt: 'desc' },
      include: { appliance: { select: { id: true, name: true } } },
    }),
  ]);
  return { home, appliances, tasks, repairs };
}

const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : '');
const money = (n: number) => `₪${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

function taskName(task: { title: string; templateKey: string | null }, lang: ReportLanguage) {
  const templates = REPORT_TEXT[lang].templates as Record<string, string>;
  return (task.templateKey && templates[task.templateKey]) || task.title;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

// GET /api/export/report?sig=... — the printable report (Print → Save as PDF)
exportRouter.get('/report', async (req, res) => {
  const link = await openLink(req.query.sig, 'report');
  if (!link) {
    res.status(403).send('This link has expired. Open the report again from the app.');
    return;
  }
  const { home, appliances, tasks, repairs } = await homeRecords(link.home);
  const T = REPORT_TEXT[link.lang];
  const categories = T.categories as Record<string, string>;
  const statuses = T.statuses as Record<string, string>;
  const rtl = link.lang !== 'en';
  const e = escapeHtml;
  const d = (date: Date | null | undefined) => (date ? `<span dir="ltr">${day(date)}</span>` : '—');
  const nameOf = (a: { name: string } | null, archived = false) =>
    a ? `${e(a.name)}${archived ? ` <small>${e(T.deleted)}</small>` : ''}` : e(T.whole);
  const archivedIds = new Set(appliances.filter((a) => a.archivedAt).map((a) => a.id));

  const logs = tasks
    .flatMap((task) => task.logs.map((log) => ({ task, log })))
    .sort((a, b) => b.log.doneAt.getTime() - a.log.doneAt.getTime());
  const totalCost = repairs.reduce((sum, r) => sum + Number(r.cost ?? 0), 0);

  const table = (head: string[], rows: string[][]) =>
    rows.length === 0
      ? `<p class="none">${e(T.none)}</p>`
      : `<table><thead><tr>${head.map((h) => `<th>${e(h)}</th>`).join('')}</tr></thead><tbody>${rows
          .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`;

  const html = `<!DOCTYPE html>
<html lang="${link.lang}" dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(T.title)} · ${e(home.name)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, "Segoe UI", Arial, sans-serif; color: #111827; margin: 0; background: #f3f5f9; }
  main { max-width: 980px; margin: 0 auto; padding: 28px 24px 48px; background: #fff; }
  header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 3px solid #1e40af; padding-bottom: 14px; }
  .brand { color: #1e40af; font-weight: 800; font-size: 15px; letter-spacing: .3px; }
  h1 { margin: 4px 0 2px; font-size: 26px; }
  .meta { color: #4b5563; font-size: 14px; }
  button { background: #1e40af; color: #fff; border: 0; border-radius: 10px; padding: 10px 18px; font-size: 15px; font-weight: 700; cursor: pointer; }
  .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 18px 0 6px; }
  .card { background: #eef2ff; border-radius: 12px; padding: 12px; }
  .card b { display: block; font-size: 22px; color: #1e3a8a; }
  .card span { font-size: 13px; color: #374151; }
  h2 { font-size: 18px; margin: 26px 0 8px; color: #1e3a8a; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { background: #f1f5f9; text-align: start; padding: 7px 8px; border-bottom: 1px solid #cbd5e1; }
  td { padding: 7px 8px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
  small { color: #6b7280; }
  .none { color: #6b7280; }
  .total { text-align: end; font-weight: 800; margin-top: 8px; }
  footer { margin-top: 30px; color: #6b7280; font-size: 12px; text-align: center; }
  @media print { body { background: #fff; } main { padding: 0; } button { display: none; } tr { break-inside: avoid; } }
  @media (max-width: 640px) { .cards { grid-template-columns: repeat(2, 1fr); } table { font-size: 12px; } }
</style></head>
<body><main>
<header>
  <div><div class="brand">HomeFix</div><h1>${e(T.title)}</h1>
  <div class="meta">${e(T.home)}: ${e(home.name)} · ${e(T.generated)} ${d(new Date())}</div></div>
  <button onclick="window.print()">${e(T.print)}</button>
</header>
<section class="cards">
  <div class="card"><b>${appliances.filter((a) => !a.archivedAt).length}</b><span>${e(T.appliances)}</span></div>
  <div class="card"><b>${logs.length}</b><span>${e(T.tasksDone)}</span></div>
  <div class="card"><b>${repairs.length}</b><span>${e(T.repairsCount)}</span></div>
  <div class="card"><b dir="ltr">${money(totalCost)}</b><span>${e(T.total)}</span></div>
</section>

<h2>${e(T.appliances)}</h2>
${table(
  [T.name, T.type, T.brandModel, T.room, T.serial, T.purchased, T.warranty],
  appliances.map((a) => [
    nameOf(a, Boolean(a.archivedAt)),
    e(categories[a.category] ?? a.category),
    e([a.brand, a.model].filter(Boolean).join(' ') || '—'),
    e(a.room ?? '—'),
    a.serialNumber ? `<span dir="ltr">${e(a.serialNumber)}</span>` : '—',
    d(a.purchaseDate),
    d(a.warrantyUntil),
  ]),
)}

<h2>${e(T.maintenance)}</h2>
${table(
  [T.date, T.task, T.appliance, T.doneBy, T.notes],
  logs.map(({ task, log }) => [
    d(log.doneAt),
    e(taskName(task, link.lang)),
    nameOf(task.appliance, Boolean(task.appliance && archivedIds.has(task.appliance.id))),
    e(log.doneBy?.name ?? '—'),
    e(log.notes ?? ''),
  ]),
)}

<h2>${e(T.repairs)}</h2>
${table(
  [T.reported, T.appliance, T.name, T.status, T.fixed, T.cost, T.technician],
  repairs.map((r) => [
    d(r.reportedAt),
    nameOf(r.appliance, archivedIds.has(r.appliance.id)),
    e(r.title) + (r.description ? `<br><small>${e(r.description)}</small>` : ''),
    e(statuses[r.status] ?? r.status),
    d(r.fixedAt),
    r.cost != null ? `<span dir="ltr">${money(Number(r.cost))}</span>` : '—',
    e([r.technicianName, r.company].filter(Boolean).join(' · ') || '—') +
      (r.technicianPhone ? `<br><small dir="ltr">${e(r.technicianPhone)}</small>` : ''),
  ]),
)}
<p class="total">${e(T.total)}: <span dir="ltr">${money(totalCost)}</span></p>

<h2>${e(T.tasks)}</h2>
${table(
  [T.task, T.appliance, T.every, T.next],
  tasks
    .filter((t) => t.isActive)
    .map((t) => [
      e(taskName(t, link.lang)),
      nameOf(t.appliance),
      t.triggerType === 'USAGE'
        ? e(`${t.usageInterval} ${(T.units as Record<string, string>)[t.usageUnit ?? 'USES'] ?? ''} (${T.byUse})`)
        : e(`${t.intervalDays} ${T.days}`),
      d(t.nextDueAt),
    ]),
)}
<footer>${e(T.footer)}</footer>
</main></body></html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(html);
});

/** A CSV cell that opens safely in Excel (no formulas from user text). */
function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// GET /api/export/csv?sig=... — the same history as a CSV file for Excel
exportRouter.get('/csv', async (req, res) => {
  const link = await openLink(req.query.sig, 'csv');
  if (!link) {
    res.status(403).send('This link has expired. Open it again from the app.');
    return;
  }
  const { home, appliances, tasks, repairs } = await homeRecords(link.home);
  const T = REPORT_TEXT[link.lang];
  const categories = T.categories as Record<string, string>;
  const statuses = T.statuses as Record<string, string>;
  const rows: unknown[][] = [];
  const section = (title: string, head: string[], body: unknown[][]) => {
    rows.push([title], head, ...body, []);
  };
  section(
    T.appliances,
    [T.name, T.type, T.brandModel, T.room, T.serial, T.purchased, T.warranty],
    appliances.map((a) => [
      a.name + (a.archivedAt ? ` ${T.deleted}` : ''),
      categories[a.category] ?? a.category,
      [a.brand, a.model].filter(Boolean).join(' '),
      a.room ?? '',
      a.serialNumber ?? '',
      day(a.purchaseDate),
      day(a.warrantyUntil),
    ]),
  );
  section(
    T.maintenance,
    [T.date, T.task, T.appliance, T.doneBy, T.notes],
    tasks
      .flatMap((task) => task.logs.map((log) => ({ task, log })))
      .sort((a, b) => b.log.doneAt.getTime() - a.log.doneAt.getTime())
      .map(({ task, log }) => [day(log.doneAt), taskName(task, link.lang), task.appliance?.name ?? T.whole, log.doneBy?.name ?? '', log.notes ?? '']),
  );
  section(
    T.repairs,
    [T.reported, T.appliance, T.name, T.status, T.fixed, T.cost, T.technician],
    repairs.map((r) => [
      day(r.reportedAt),
      r.appliance.name,
      r.title,
      statuses[r.status] ?? r.status,
      day(r.fixedAt),
      r.cost != null ? Number(r.cost) : '',
      [r.technicianName, r.technicianPhone, r.company].filter(Boolean).join(' · '),
    ]),
  );
  const csv = '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'); // BOM: Excel shows Arabic/Hebrew right
  const fileName = `HomeFix-${home.name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${day(new Date())}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  res.send(csv);
});

// ---------- Backup and restore ----------

const BACKUP_VERSION = 1;

// GET /api/export/backup?sig=... — everything in the home as one file
exportRouter.get('/backup', async (req, res) => {
  const link = await openLink(req.query.sig, 'backup');
  if (!link) {
    res.status(403).send('This link has expired. Open it again from the app.');
    return;
  }
  const { home, appliances, tasks, repairs } = await homeRecords(link.home);
  const backup = {
    app: 'HomeFix',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    home: { name: home.name },
    appliances: appliances.map((a) => ({
      ref: a.id,
      category: a.category,
      name: a.name,
      brand: a.brand,
      model: a.model,
      serialNumber: a.serialNumber,
      room: a.room,
      purchaseDate: day(a.purchaseDate) || null,
      warrantyUntil: day(a.warrantyUntil) || null,
      notes: a.notes,
      archived: Boolean(a.archivedAt),
    })),
    tasks: tasks.map((t) => ({
      applianceRef: t.appliance?.id ?? null,
      title: t.title,
      description: t.description,
      templateKey: t.templateKey,
      triggerType: t.triggerType,
      intervalDays: t.intervalDays,
      nextDueAt: day(t.nextDueAt) || null,
      usageUnit: t.usageUnit,
      usageInterval: t.usageInterval,
      currentUsage: t.currentUsage,
      lastDoneAt: day(t.lastDoneAt) || null,
      isActive: t.isActive,
      logs: t.logs.map((l) => ({ doneAt: day(l.doneAt), notes: l.notes })),
    })),
    repairs: repairs.map((r) => ({
      applianceRef: r.appliance.id,
      title: r.title,
      description: r.description,
      status: r.status,
      reportedAt: day(r.reportedAt),
      fixedAt: day(r.fixedAt) || null,
      cost: r.cost != null ? Number(r.cost) : null,
      technicianName: r.technicianName,
      technicianPhone: r.technicianPhone,
      company: r.company,
    })),
  };
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="HomeFix-backup-${day(new Date())}.json"`);
  res.send(JSON.stringify(backup, null, 2));
});

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = (max: number) => z.string().max(max).nullable().optional();
const backupSchema = z.object({
  app: z.literal('HomeFix'),
  version: z.literal(BACKUP_VERSION),
  appliances: z
    .array(
      z.object({
        ref: z.string().max(64),
        category: z.string().max(40),
        name: z.string().trim().min(1).max(80),
        brand: text(80),
        model: text(80),
        serialNumber: text(80),
        room: text(60),
        purchaseDate: ymd.nullable().optional(),
        warrantyUntil: ymd.nullable().optional(),
        notes: text(2000),
        archived: z.boolean().optional(),
      }),
    )
    .max(500),
  tasks: z
    .array(
      z.object({
        applianceRef: z.string().max(64).nullable().optional(),
        title: z.string().trim().min(1).max(120),
        description: text(1000),
        templateKey: text(50),
        triggerType: z.enum(['TIME', 'USAGE']).default('TIME'),
        intervalDays: z.number().int().min(1).max(3650).nullable().optional(),
        nextDueAt: ymd.nullable().optional(),
        usageUnit: z.enum(['CYCLES', 'HOURS', 'USES']).nullable().optional(),
        usageInterval: z.number().int().min(1).max(100_000).nullable().optional(),
        currentUsage: z.number().int().min(0).max(1_000_000).optional(),
        lastDoneAt: ymd.nullable().optional(),
        isActive: z.boolean().optional(),
        logs: z.array(z.object({ doneAt: ymd, notes: text(1000) })).max(1000).default([]),
      }),
    )
    .max(1000),
  repairs: z
    .array(
      z.object({
        applianceRef: z.string().max(64),
        title: z.string().trim().min(1).max(120),
        description: text(2000),
        status: z.enum(['OPEN', 'IN_PROGRESS', 'FIXED']),
        reportedAt: ymd,
        fixedAt: ymd.nullable().optional(),
        cost: z.number().min(0).max(1_000_000).nullable().optional(),
        technicianName: text(80),
        technicianPhone: text(20),
        company: text(80),
      }),
    )
    .max(2000),
});

const CATEGORY_NAMES = Object.keys(REPORT_TEXT.en.categories);
const asDate = (value: string | null | undefined) => (value ? new Date(`${value}T00:00:00.000Z`) : null);

// POST /api/export/restore — load a backup file into my home (adds to what is there; nothing is deleted)
exportRouter.post('/restore', requireAuth, async (req, res) => {
  const parsed = backupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_BACKUP' });
    return;
  }
  const userId = req.userId!;
  const home = await getOrCreateHome(userId);
  if (!(await canEdit(res, userId, home.id))) return;
  const backup = parsed.data;

  const counts = await prisma.$transaction(
    async (tx) => {
      const ids = new Map<string, string>(); // the backup's appliance refs → the new appliances
      for (const a of backup.appliances) {
        const created = await tx.appliance.create({
          data: {
            homeId: home.id,
            category: (CATEGORY_NAMES.includes(a.category) ? a.category : 'OTHER') as never,
            name: a.name,
            brand: a.brand ?? null,
            model: a.model ?? null,
            serialNumber: a.serialNumber ?? null,
            room: a.room ?? null,
            purchaseDate: asDate(a.purchaseDate),
            warrantyUntil: asDate(a.warrantyUntil),
            notes: a.notes ?? null,
            archivedAt: a.archived ? new Date() : null,
          },
        });
        ids.set(a.ref, created.id);
      }
      let logs = 0;
      for (const t of backup.tasks) {
        const usage = t.triggerType === 'USAGE';
        await tx.maintenanceTask.create({
          data: {
            homeId: home.id,
            applianceId: t.applianceRef ? (ids.get(t.applianceRef) ?? null) : null,
            title: t.title,
            description: t.description ?? null,
            templateKey: t.templateKey ?? null,
            triggerType: t.triggerType,
            intervalDays: usage ? null : (t.intervalDays ?? 30),
            nextDueAt: asDate(t.nextDueAt),
            usageUnit: usage ? (t.usageUnit ?? 'USES') : null,
            usageInterval: usage ? (t.usageInterval ?? 10) : null,
            currentUsage: usage ? (t.currentUsage ?? 0) : 0,
            lastDoneAt: asDate(t.lastDoneAt),
            isActive: t.isActive ?? true,
            logs: { create: t.logs.map((l) => ({ doneAt: asDate(l.doneAt)!, notes: l.notes ?? null })) },
          },
        });
        logs += t.logs.length;
      }
      let repairs = 0;
      for (const r of backup.repairs) {
        const applianceId = ids.get(r.applianceRef);
        if (!applianceId) continue; // a repair must belong to an appliance in the file
        await tx.repair.create({
          data: {
            applianceId,
            title: r.title,
            description: r.description ?? null,
            status: r.status,
            reportedAt: asDate(r.reportedAt)!,
            fixedAt: r.status === 'FIXED' ? asDate(r.fixedAt) : null,
            cost: r.cost ?? null,
            technicianName: r.technicianName ?? null,
            technicianPhone: r.technicianPhone ?? null,
            company: r.company ?? null,
            reportedById: userId,
          },
        });
        repairs++;
      }
      return { appliances: backup.appliances.length, tasks: backup.tasks.length, logs, repairs };
    },
    { timeout: 60_000 },
  );
  res.json({ restored: counts });
});
