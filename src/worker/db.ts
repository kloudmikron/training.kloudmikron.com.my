/**
 * The only way user-owned rows are read or written (plan "Per-user data model").
 * Every statement must filter on `user_id = ?1`, or be an INSERT whose first column is user_id
 * and whose first value is ?1. The signed-in user's id is always bound as ?1, so a route cannot
 * forget the filter or pass another user's id.
 */
const SCOPED = /\buser_id\s*=\s*\?1\b/i;
const SCOPED_INSERT = /^\s*INSERT\s+(OR\s+\w+\s+)?INTO\s+\w+\s*\(\s*user_id\s*,[^)]*\)\s*VALUES\s*\(\s*\?1\s*[,)]/i;

export function forUser(db: D1Database, userId: string) {
  return {
    prepare(sql: string, ...params: unknown[]) {
      if (!SCOPED.test(sql) && !SCOPED_INSERT.test(sql)) throw new Error("user-scoped SQL must filter on user_id = ?1");
      return db.prepare(sql).bind(userId, ...params);
    },
  };
}
