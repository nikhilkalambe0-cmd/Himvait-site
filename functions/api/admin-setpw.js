import { J, db } from '../_lib.js';
export async function onRequestPost({ request, env }) {
  const t = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''), pk = request.headers.get('x-pk');
  if (!t || !pk) return J({ error: 'unauthorized' }, 401);
  const a = await fetch(env.SUPABASE_URL + '/rest/v1/rpc/is_admin', { method: 'POST', headers: { apikey: pk, authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: '{}' });
  if (!a.ok || (await a.json()) !== true) return J({ error: 'forbidden' }, 403);
  let b; try { b = await request.json(); } catch (e) { return J({ error: 'Invalid request.' }, 400); }
  const m = String(b.mobile || '').replace(/\D/g, '').slice(-10), pw = String(b.password || '');
  if (m.length !== 10 || pw.length < 6) return J({ error: 'Invalid request.' }, 400);
  const q = db(env), p = await q('profiles?mobile=eq.' + m + '&select=id');
  if (!p.length) return J({ error: 'Customer not found.' }, 404);
  const r = await fetch(env.SUPABASE_URL + '/auth/v1/admin/users/' + p[0].id, { method: 'PUT', headers: { apikey: env.SUPABASE_SERVICE_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ password: pw }) });
  if (!r.ok) return J({ error: 'Could not set the password.' }, 500);
  await q('password_requests?mobile=eq.' + m + '&status=eq.open', { method: 'PATCH', body: { status: 'done' } }).catch(() => 0);
  return J({ ok: true });
}
