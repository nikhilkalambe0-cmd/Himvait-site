// POST /api/coupon – preview of a coupon discount (the order function checks it again)
import { J, db, profileOf, checkCoupon } from '../_lib.js';
export async function onRequestPost({ request, env }) {
  const p = await profileOf(env, request);
  if (!p) return J({ error: 'Please log in first.' }, 401);
  let b; try { b = await request.json(); } catch (e) { return J({ error: 'Invalid request.' }, 400); }
  try {
    const r = await checkCoupon(db(env), b.code, p.id, Math.max(0, Number(b.amount) || 0), p.customer_type);
    return r.error ? J({ error: r.error }, 400) : J({ ok: true, code: r.code, discount: r.discount });
  } catch (e) { console.error(e); return J({ error: 'Could not check the coupon.' }, 500); }
}
