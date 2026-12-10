/** Fixed-window counter in D1. Returns seconds to wait, or 0 if allowed. */
export async function hit(db: D1Database, key: string, limit: number, windowSec: number, now = Date.now()): Promise<number> {
  const windowMs = windowSec * 1000;
  const row = await db.prepare("SELECT window_start, count FROM rate_limits WHERE key = ?1").bind(key).first<{ window_start: number; count: number }>();
  if (!row || now - row.window_start >= windowMs) {
    await db.prepare("INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1) ON CONFLICT(key) DO UPDATE SET window_start = ?2, count = 1").bind(key, now).run();
    return 0;
  }
  if (row.count >= limit) return Math.ceil((row.window_start + windowMs - now) / 1000);
  await db.prepare("UPDATE rate_limits SET count = count + 1 WHERE key = ?1").bind(key).run();
  return 0;
}
