import { db } from "@workspace/db";
import { walkinSessionsTable, bookingsTable } from "@workspace/db/schema";
import { eq, and, isNull, gt, lte } from "drizzle-orm";

const FIVE_MINUTES_MS = 5 * 60 * 1000;
const CHECK_INTERVAL_MS = 30 * 1000; // every 30 seconds

async function terminateExpiringSessions() {
  const now = new Date();
  const cutoff = new Date(now.getTime() + FIVE_MINUTES_MS);

  // Find all active walkin sessions
  const activeSessions = await db
    .select()
    .from(walkinSessionsTable)
    .where(isNull(walkinSessionsTable.endedAt));

  if (activeSessions.length === 0) return;

  for (const session of activeSessions) {
    // Check if there's a confirmed booking for this room starting within 5 minutes
    const upcoming = await db
      .select()
      .from(bookingsTable)
      .where(
        and(
          eq(bookingsTable.roomId, session.roomId),
          eq(bookingsTable.status, "confirmed"),
          gt(bookingsTable.startTime, now),
          lte(bookingsTable.startTime, cutoff)
        )
      )
      .limit(1);

    if (upcoming.length > 0) {
      await db
        .update(walkinSessionsTable)
        .set({ endedAt: now })
        .where(eq(walkinSessionsTable.id, session.id));

      console.log(
        `[scheduler] Auto-terminated walkin session ${session.id} for room ${session.roomId} ` +
        `(booking starts at ${upcoming[0].startTime.toISOString()})`
      );
    }
  }
}

export function startScheduler() {
  console.log("[scheduler] Started — checking walkin sessions every 30s");
  // Run immediately on start, then on interval
  terminateExpiringSessions().catch(err => console.error("[scheduler] Error:", err));
  setInterval(() => {
    terminateExpiringSessions().catch(err => console.error("[scheduler] Error:", err));
  }, CHECK_INTERVAL_MS);
}
