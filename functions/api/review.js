import { J, db, profileOf } from '../_lib.js';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function onRequestPost({ request, env }) {
  const p = await profileOf(env, request);
  if (!p) return J({ error: 'Please log in to write a review.' }, 401);
  let b; try { b = await request.json(); } catch (e) { return J({ error: 'Invalid request.' }, 400); }
  const pid = String(b.product_id || ''), rating = parseInt(b.rating), body = String(b.body || '').trim().slice(0, 1000);
  if (!UUID.test(pid) || !(rating >= 1 && rating <= 5)) return J({ error: 'Please choose a star rating.' }, 400);
  const ph = String(b.photo || ''), pre = env.SUPABASE_URL + '/storage/v1/object/public/media/reviews/' + p.id + '/';
  if (ph && (!ph.startsWith(pre) || ph.length > 300 || ph.includes('..'))) return J({ error: 'Invalid photo.' }, 400);
  const q = db(env);
  try {
    const ok = await q('order_items?product_id=eq.' + pid + '&select=id,orders!inner(user_id,status)&orders.user_id=eq.' + p.id + '&orders.status=eq.delivered&limit=1');
    if (!ok.length) return J({ error: 'You can review a product only after it has been delivered to you.' }, 403);
    await q('reviews', { method: 'POST', body: { product_id: pid, user_id: p.id, rating, body: body || null, customer_name: p.name.split(' ')[0], photo_url: ph || null, status: 'pending' } });
    return J({ ok: true });
  } catch (e) {
    if (/23505|duplicate/i.test(String(e.message))) return J({ error: 'You have already reviewed this product.' }, 409);
    console.error(e); return J({ error: 'Could not save your review.' }, 500);
  }
}
