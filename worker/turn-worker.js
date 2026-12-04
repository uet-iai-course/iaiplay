/**
 * Cloudflare Worker: cấp thông tin ICE (STUN/TURN) ngắn hạn cho IAI Playground.
 *
 * Vì sao cần Worker? API token của Cloudflare TURN là bí mật – không được đặt trong JS phía trình duyệt.
 * Worker giữ token, gọi API của Cloudflare và trả về `{ iceServers: [...] }` cho trang web.
 *
 * Biến cấu hình (xem wrangler.toml):
 *   TURN_KEY_ID      – "Turn Token ID" của TURN app (không bí mật)
 *   TURN_API_TOKEN   – API token (BÍ MẬT, đặt bằng: npx wrangler secret put TURN_API_TOKEN)
 *   ALLOWED_ORIGINS  – danh sách origin được phép gọi, ngăn cách bằng dấu phẩy
 */

const CRED_TTL_SECONDS = 6 * 60 * 60; // credential sống 6 giờ
const CACHE_SECONDS = 60 * 60; // tái sử dụng kết quả 1 giờ để không gọi API Cloudflare liên tục

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const originOk = allowed.includes('*') || allowed.includes(origin);

    const cors = {
      'Access-Control-Allow-Origin': originOk ? origin || '*' : allowed[0] || 'null',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405, cors);
    if (origin && !originOk) return json({ error: 'Origin not allowed' }, 403, cors);
    if (!env.TURN_KEY_ID || !env.TURN_API_TOKEN) return json({ error: 'Worker chưa cấu hình TURN' }, 500, cors);

    // Dùng cache của Cloudflare để nhiều người chơi chung 1 lần sinh credential
    const cache = caches.default;
    const cacheKey = new Request('https://iai-turn.internal/ice/' + env.TURN_KEY_ID);
    let cached = await cache.match(cacheKey);
    if (!cached) {
      const r = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.TURN_API_TOKEN}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ttl: CRED_TTL_SECONDS }),
        }
      );
      if (!r.ok) return json({ error: 'Cloudflare TURN error', status: r.status }, 502, cors);
      const data = await r.json();
      const iceServers = Array.isArray(data) ? data : data.iceServers || [];
      cached = new Response(JSON.stringify({ iceServers }), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${CACHE_SECONDS}` },
      });
      ctx.waitUntil(cache.put(cacheKey, cached.clone()));
    }

    const headers = new Headers(cached.headers);
    for (const [k, v] of Object.entries(cors)) headers.set(k, v);
    headers.set('Cache-Control', 'no-store'); // trình duyệt tự cache trong sessionStorage
    return new Response(cached.body, { status: 200, headers });
  },
};

function json(obj, status, extra = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...extra } });
}
