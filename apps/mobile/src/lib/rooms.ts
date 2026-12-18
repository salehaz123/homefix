// Rooms of the home, made from the "room" written on each appliance. Plain functions, easy to test.

import type { Appliance } from './appliances';
import type { Repair } from './repairs';
import { dueStatus, todayYmd } from './schedule';
import type { Task } from './tasks';
import { warrantyStatus } from './warranty';

export type RoomStatus = 'alert' | 'warn' | 'ok';

export type Room = {
  key: string; // the room name as written, or "" for appliances with no room
  name: string;
  appliances: Appliance[];
  status: RoomStatus;
  icon: string; // MaterialCommunityIcons name
};

/** Same room even if typed with different spaces or capitals ("Living room" = "living  room"). */
export const roomKey = (room: string | null) => (room ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

/** Words that hint which room it is, in English, Arabic and Hebrew. */
const ROOM_ICONS: [RegExp, string][] = [
  [/kitchen|مطبخ|מטבח/, 'silverware-fork-knife'],
  [/bath|toilet|wc|shower|حمام|حمّام|مرحاض|אמבט|שירותים|מקלחת/, 'shower'],
  [/bed|sleep|نوم|שינה/, 'bed-outline'],
  [/living|salon|lounge|صالون|صالة|قعدة|סלון/, 'sofa-outline'],
  [/mamad|shelter|safe room|ممد|ملجأ|ממ"ד|ממד|מקלט/, 'shield-home-outline'],
  [/laundry|غسيل|כביסה/, 'tshirt-crew-outline'],
  [/balcony|porch|برندة|بلكون|شرفة|מרפסת/, 'balcony'],
  [/office|study|مكتب|משרד|חדר עבודה/, 'desk'],
  [/kids|child|أولاد|اطفال|أطفال|ילדים/, 'teddy-bear'],
  [/garden|yard|حديقة|גינה|חצר/, 'flower-outline'],
  [/roof|سطح|גג/, 'home-roof'],
  [/garage|موقف|חניה/, 'garage'],
];

export function roomIcon(name: string): string {
  const n = name.toLocaleLowerCase();
  return ROOM_ICONS.find(([re]) => re.test(n))?.[1] ?? 'door';
}

/**
 * alert = late maintenance or a fault not fixed yet; warn = warranty ending or maintenance due this week; ok = all good.
 */
export function applianceStatus(
  appliance: Pick<Appliance, 'id' | 'warrantyUntil'>,
  tasks: Pick<Task, 'nextDueAt' | 'appliance'>[],
  repairs: Pick<Repair, 'status' | 'appliance'>[],
  today = todayYmd(),
): RoomStatus {
  const own = tasks.filter((t) => t.appliance?.id === appliance.id).map((t) => dueStatus(t.nextDueAt, today).status);
  const openFault = repairs.some((r) => r.appliance.id === appliance.id && r.status !== 'FIXED');
  if (openFault || own.includes('overdue')) return 'alert';
  const expiring = warrantyStatus(appliance.warrantyUntil, new Date(`${today}T12:00:00`)).status === 'expiring';
  if (expiring || own.includes('today') || own.includes('soon')) return 'warn';
  return 'ok';
}

const WORST: RoomStatus[] = ['alert', 'warn', 'ok'];

/** Rooms with their appliances, rooms needing attention first, "no room" last. */
export function groupRooms(
  appliances: Appliance[],
  tasks: Pick<Task, 'nextDueAt' | 'appliance'>[],
  repairs: Pick<Repair, 'status' | 'appliance'>[],
  today = todayYmd(),
): Room[] {
  const byKey = new Map<string, Room>();
  for (const a of appliances) {
    const key = roomKey(a.room);
    const room = byKey.get(key) ?? { key, name: (a.room ?? '').trim(), appliances: [], status: 'ok', icon: roomIcon(a.room ?? '') };
    room.appliances.push(a);
    const s = applianceStatus(a, tasks, repairs, today);
    if (WORST.indexOf(s) < WORST.indexOf(room.status)) room.status = s;
    byKey.set(key, room);
  }
  return [...byKey.values()].sort((a, b) => {
    if (!a.key !== !b.key) return a.key ? -1 : 1; // "no room" at the end
    return WORST.indexOf(a.status) - WORST.indexOf(b.status) || a.name.localeCompare(b.name);
  });
}
