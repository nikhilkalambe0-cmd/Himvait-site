// Shared helpers for all server functions (no route is created from this file)
export const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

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

// Owner notifications: WhatsApp (CallMeBot) and/or email (Resend). Each is used only if its settings exist.
export async function notify(env, text, subject) {
  const jobs = [];
  if (env.CALLMEBOT_PHONE && env.CALLMEBOT_KEY)
    jobs.push(fetch('https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(env.CALLMEBOT_PHONE) + '&text=' + encodeURIComponent(text) + '&apikey=' + encodeURIComponent(env.CALLMEBOT_KEY)).catch(() => 0));
  if (env.RESEND_API_KEY && env.NOTIFY_EMAIL)
    jobs.push(fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM || 'Himvait <onboarding@resend.dev>', to: [env.NOTIFY_EMAIL], subject: subject || 'Himvait notification', text }) }).catch(() => 0));
  await Promise.all(jobs);
}
