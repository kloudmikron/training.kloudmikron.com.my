/** Checks that each URL answers 200 after redirects. Network only; used by the CLI. */
export async function checkLinks(urls: string[], concurrency = 6, timeoutMs = 20000): Promise<Map<string, string | null>> {
  const results = new Map<string, string | null>();
  const queue = [...new Set(urls)];
  async function worker() {
    for (let url = queue.shift(); url; url = queue.shift()) {
      try {
        const res = await fetch(url, {
          method: "GET",
          redirect: "follow",
          signal: AbortSignal.timeout(timeoutMs),
          headers: { "user-agent": "training-kloudmikron-com-my-content-check/0.1" },
        });
        results.set(url, res.status === 200 ? null : `HTTP ${res.status}`);
        await res.body?.cancel();
      } catch (e) {
        results.set(url, (e as Error).name === "TimeoutError" ? "timeout" : (e as Error).message);
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}
