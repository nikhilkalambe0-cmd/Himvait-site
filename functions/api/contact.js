import { J, db, notify, human, profileOf } from '../_lib.js';
const c = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch (e) { return J({ error: 'Invalid request.' }, 400); }
  if (b.website) return J({ ok: true });
  if (!(await profileOf(env, request).catch(() => null)) && !(await human(env, b.cf, request))) return J({ error: 'Please complete the security check.' }, 400);
  const name = c(b.name, 100), mobile = c(b.mobile, 15).replace(/\D/g, '').slice(-10), message = c(b.message, 1500);
  if (name.length < 2 || mobile.length !== 10 || message.length < 3) return J({ error: 'Please enter your name, a 10-digit mobile number and your message.' }, 400);
  try {
    await db(env)('contact_messages', { method: 'POST', body: { name, mobile, message } });
    await notify(env, 'New website message from ' + name + ' (' + mobile + '): ' + message.slice(0, 200), 'New website message');
    return J({ ok: true });
  } catch (e) { console.error(e); return J({ error: 'Could not send your message. Please try again.' }, 500); }
}
