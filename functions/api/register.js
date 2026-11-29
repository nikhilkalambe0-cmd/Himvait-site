import { J, db, notify, human } from '../_lib.js';
const c = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch (e) { return J({ error: 'Invalid request.' }, 400); }
  const type = b.type;
  if (type !== 'retail' && type !== 'dealer') return J({ error: 'Invalid request.' }, 400);
  if (b.website) return J({ ok: true, approved: false });            // spam trap
  if (!(await human(env, b.cf, request))) return J({ error: 'Please complete the security check.' }, 400);
  const name = c(b.name, 100), mobile = c(b.mobile, 15).replace(/\D/g, '').slice(-10), pw = String(b.password || '').slice(0, 72);
  if (name.length < 2 || mobile.length !== 10 || pw.length < 6) return J({ error: 'Please enter your name, a 10-digit mobile number and a password of at least 6 characters.' }, 400);
  const r = await fetch(env.SUPABASE_URL + '/auth/v1/admin/users', { method: 'POST', headers: { apikey: env.SUPABASE_SERVICE_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'm' + mobile + '@himvait-customers.com', password: pw, email_confirm: true }) });
  const u = await r.json().catch(() => ({}));
  if (!r.ok) return J({ error: /already|registered|exists/i.test(JSON.stringify(u)) ? 'This mobile number is already registered.' : 'Could not create the account. Please try again.' }, 400);
  const approved = type === 'retail';
  try {
    await db(env)('profiles', { method: 'POST', body: { id: u.id, name, mobile, customer_type: type, address: c(b.address, 300), pin: c(b.pin, 6), state: c(b.state, 60), city: c(b.city, 60), approved } });
  } catch (e) {
    await fetch(env.SUPABASE_URL + '/auth/v1/admin/users/' + u.id, { method: 'DELETE', headers: { apikey: env.SUPABASE_SERVICE_KEY } });
    return J({ error: 'Could not create the account. Please try again.' }, 500);
  }
  if (!approved) await notify(env, 'New dealer registration awaiting approval: ' + name + ' (' + mobile + ')', 'Dealer approval needed');
  return J({ ok: true, approved });
}
