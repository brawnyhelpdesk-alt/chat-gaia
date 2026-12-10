const buckets = new Map();
const WINDOW_MS = 60000;
const MAX_BUCKETS = 2048;

// Fast per-instance protection. Cloudflare edge rules are needed across instances.
export function allowRequest(request, action, limit) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const key = `${action}:${ip}`;
  const now = Date.now();
  const bucket = buckets.get(key);
  if (bucket && bucket.until > now) {
    if (bucket.count >= limit) return false;
    bucket.count++;
    return true;
  }
  buckets.delete(key);
  if (buckets.size >= MAX_BUCKETS) buckets.delete(buckets.keys().next().value);
  buckets.set(key, { count: 1, until: now + WINDOW_MS });
  return true;
}
