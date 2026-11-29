// Shared helpers for all server functions (no route is created from this file)
export const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function db(env) {
  const base = { apikey: env.SUPABASE_SERVICE_KEY, 'content-type': 'application/json' };
  return async function (path, o = {}) {
    const r = await fetch(env.SUPABASE_URL + '/rest/v1/' + path, {
      method: o.method || 'GET',
      headers: { ...base, Prefer: 'return=representation', ...(o.headers || {}) },
      body: o.body !== undefined ? JSON.stringify(o.body) : undefined
    });
    const t = await r.text();
    if (!r.ok) throw new Error(path.split('?')[0] + ' ' + r.status + ' ' + t);
    return t ? JSON.parse(t) : null;
  };
}

// Verifies the logged-in customer from the Bearer token (the public key travels in x-pk)
export async function getUser(env, req) {
  const t = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const pk = req.headers.get('x-pk');
  if (!t || !pk) return null;
  const r = await fetch(env.SUPABASE_URL + '/auth/v1/user', { headers: { apikey: pk, authorization: 'Bearer ' + t } });
  return r.ok ? r.json() : null;
}

export async function profileOf(env, req) {
  const u = await getUser(env, req);
  if (!u) return null;
  const p = await db(env)('profiles?id=eq.' + u.id + '&select=*');
  return p && p[0] ? p[0] : null;
}

// Spam protection (Cloudflare Turnstile). If TURNSTILE_SECRET is not set, the check is skipped.
export async function human(env, token, req) {
  if (!env.TURNSTILE_SECRET) return true;
  if (!token) return false;
  const f = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: String(token) });
  const ip = req.headers.get('CF-Connecting-IP'); if (ip) f.set('remoteip', ip);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: f });
  const j = await r.json().catch(() => ({}));
  return !!j.success;
}

// Owner alerts: Telegram, WhatsApp (CallMeBot) and/or email (Resend). Each is used only if its settings exist.
export async function notify(env, text, subject) {
  const jobs = [];
  if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID)
    jobs.push(fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage?chat_id=' + encodeURIComponent(env.TELEGRAM_CHAT_ID) + '&text=' + encodeURIComponent(text)).catch(() => 0));
  if (env.CALLMEBOT_PHONE && env.CALLMEBOT_KEY)
    jobs.push(fetch('https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(env.CALLMEBOT_PHONE) + '&text=' + encodeURIComponent(text) + '&apikey=' + encodeURIComponent(env.CALLMEBOT_KEY)).catch(() => 0));
  if (env.RESEND_API_KEY && env.NOTIFY_EMAIL)
    jobs.push(fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM || 'Himvait <onboarding@resend.dev>', to: [env.NOTIFY_EMAIL], subject: subject || 'Himvait notification', text }) }).catch(() => 0));
  await Promise.all(jobs);
}

// Link preview page for WhatsApp / social sharing: /retail/p/<id> and /dealer/p/<id>
export async function ogPage(env, request, type, id) {
  const ok = UUID.test(id), origin = new URL(request.url).origin;
  let name = 'Himvait', desc = 'Bringing Style to Your Space', img = '';
  if (ok) {
    try {
      const flag = type === 'dealer' ? 'show_dealer' : 'show_retail';
      const r = await db(env)('products?id=eq.' + id + '&active=eq.true&' + flag + '=eq.true&select=name,short_desc,images');
      if (r[0]) { name = r[0].name; desc = r[0].short_desc || desc; img = (r[0].images || [])[0] || ''; }
    } catch (e) { /* show the generic preview */ }
  }
  const e = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const to = '/' + type + '/' + (ok ? '#pr-' + id : '');
  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + e(name) + ' – Himvait</title><meta property="og:title" content="' + e(name) + '"><meta property="og:description" content="' + e(desc.slice(0, 160)) + '"><meta property="og:type" content="product">' + (img ? '<meta property="og:image" content="' + e(img) + '">' : '') + '<meta property="og:url" content="' + e(origin + '/' + type + '/p/' + id) + '"><meta name="twitter:card" content="summary_large_image"><meta http-equiv="refresh" content="0;url=' + e(to) + '"></head><body><script>location.replace(' + JSON.stringify(to) + ')</script><a href="' + e(to) + '">Open product</a></body></html>';
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}

// Coupon check shared by the order and coupon functions. Returns { error } or { code, discount }.
export async function checkCoupon(q, codeRaw, uid, amount, type) {
  const code = String(codeRaw || '').trim().toUpperCase().slice(0, 30);
  const bad = { error: 'This coupon code is not valid.' };
  if (!/^[A-Z0-9_-]{2,30}$/.test(code)) return bad;
  const c = (await q('coupons?code=eq.' + code + '&select=*'))[0];
  if (!c || !c.active) return bad;
  if (c.audience && c.audience !== 'all' && c.audience !== type) return bad;
  if (c.valid_until && new Date(c.valid_until + 'T23:59:59+05:30') < new Date()) return { error: 'This coupon has expired.' };
  if (c.max_uses != null && c.used >= c.max_uses) return { error: 'This coupon has been fully used.' };
  if (Number(c.min_order) > 0 && amount < Number(c.min_order)) return { error: 'This coupon needs a minimum order of Rs ' + c.min_order + '.' };
  if (c.one_per_customer && uid) { const u = await q('coupon_uses?code=eq.' + code + '&user_id=eq.' + uid + '&select=order_id&limit=1'); if (u.length) return { error: 'You have already used this coupon.' }; }
  let d = c.kind === 'percent' ? amount * Number(c.value) / 100 : Number(c.value);
  if (c.kind === 'percent' && c.max_discount != null) d = Math.min(d, Number(c.max_discount));
  return { code, discount: Math.round(Math.min(d, amount) * 100) / 100 };
}
