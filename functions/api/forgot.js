import { J, db, notify, human } from '../_lib.js';
export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch (e) { return J({ error: 'Invalid request.' }, 400); }
  const m = String(b.mobile || '').replace(/\D/g, '').slice(-10);
  if (m.length !== 10) return J({ error: 'Please enter a valid 10-digit mobile number.' }, 400);
  if (!(await human(env, b.cf, request))) return J({ error: 'Please complete the security check.' }, 400);
  if (!b.website) {
    try {
      const q = db(env), p = await q('profiles?mobile=eq.' + m + '&select=id'), o = await q('password_requests?mobile=eq.' + m + '&status=eq.open&select=id');
      if (p.length && !o.length) { await q('password_requests', { method: 'POST', body: { mobile: m } }); await notify(env, 'Password reset requested for mobile ' + m, 'Password reset request'); }
    } catch (e) { console.error(e); }
  }
  return J({ ok: true });   // same answer whether or not the number exists
}
