import { AFTER_SPORT_NO_HEAVY_LOWER_HOURS } from "./constants.ts";
import type { Reason, TemplateKey } from "./domain.ts";
import { TEMPLATES } from "./templates.ts";
import { hoursBetween } from "./time.ts";

/**
 * Next session in the template's cycle, counted from `cycleSlotKey` (the last session done in turn;
 * a substitute session carrying `sport.no_heavy_lower` does not advance the cycle, the caller passes
 * the slot it replaced from). Within 24h of a heavy sport session a lower-body slot is swapped for
 * the nearest non-lower slot ahead in the cycle; a full-body slot stays, under the same reason, and
 * is built without its leg lifts. An unknown `cycleSlotKey` restarts the cycle.
 */
export function nextSlotKey(x: {
  templateKey: TemplateKey;
  cycleSlotKey: string | null;
  lastHeavySportEndedAt: Date | null;
  now: Date;
}): { slotKey: string; reasons: Reason[] } {
  const { slots } = TEMPLATES[x.templateKey];
  const at = slots.findIndex((s) => s.key === x.cycleSlotKey);
  const nextIndex = (at + 1) % slots.length; // at = -1 (null or foreign key) lands on the first slot
  const next = slots[nextIndex];

  const sportHours = x.lastHeavySportEndedAt ? hoursBetween(x.lastHeavySportEndedAt, x.now) : null;
  if (!next.lowerBody || sportHours === null || sportHours >= AFTER_SPORT_NO_HEAVY_LOWER_HOURS) {
    return { slotKey: next.key, reasons: [] };
  }

  const reasons: Reason[] = [
    {
      ruleId: "sport.no_heavy_lower",
      // Floor: never "24 giờ" while still inside the 24-hour block.
      params: { skipped: next.key, hours: Math.floor(sportHours) },
    },
  ];
  for (let step = 1; step < slots.length; step++) {
    const candidate = slots[(nextIndex + step) % slots.length];
    if (!candidate.lowerBody) return { slotKey: candidate.key, reasons };
  }
  // A full-body programme has no upper day: the session stays and the builder leaves its leg lifts
  // out (legsRest). The same reason, so it keeps its turn as a moved lower day does.
  return { slotKey: next.key, reasons: next.fullBody ? reasons : [] };
}
