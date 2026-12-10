/**
 * The only way user-owned rows are read or written (plan "Per-user data model").
 * Every statement must filter on `user_id = ?1`; the signed-in user's id is always bound as ?1,
 * so a route cannot forget the filter or pass another user's id.
 */
export function forUser(db: D1Database, userId: string) {
  return {
    prepare(sql: string, ...params: unknown[]) {
      if (!/\buser_id\s*=\s*\?1\b/i.test(sql)) throw new Error("user-scoped SQL must filter on user_id = ?1");
      return db.prepare(sql).bind(userId, ...params);
    },
  };
}
