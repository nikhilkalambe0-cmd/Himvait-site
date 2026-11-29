// POST /api/pay-verify – confirms a Razorpay payment using the secret key (signature check)
import { J, db, profileOf, notify } from '../_lib.js';
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg));
  return [...new Uint8Array(s)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export async function onRequestPost({ request, env }) {
  const p = await profileOf(env, request);
  if (!p || !env.RAZORPAY_KEY_SECRET) return J({ error: 'unauthorized' }, 401);
  let b; try { b = await request.json(); } catch (e) { return J({ error: 'Invalid request.' }, 400); }
  const oid = String(b.razorpay_order_id || ''), pid = String(b.razorpay_payment_id || ''), sig = String(b.razorpay_signature || '');
  const q = db(env);
  try {
    const o = await q('orders?order_no=eq.' + (parseInt(b.order_no) || 0) + '&user_id=eq.' + p.id + '&select=id,order_no,total,payment_ref');
    if (!o.length || o[0].payment_ref !== oid) return J({ error: 'Order not found.' }, 404);
    if ((await hmac(env.RAZORPAY_KEY_SECRET, oid + '|' + pid)) !== sig) return J({ error: 'Payment could not be verified.' }, 400);
    await q('orders?id=eq.' + o[0].id, { method: 'PATCH', body: { payment_status: 'paid', payment_ref: pid } });
    await notify(env, 'Online payment received for order #' + o[0].order_no + ' – Rs ' + o[0].total + ' – ' + p.name + ' (' + p.mobile + ')', 'Payment received #' + o[0].order_no);
    return J({ ok: true });
  } catch (e) { console.error(e); return J({ error: 'server error' }, 500); }
}
