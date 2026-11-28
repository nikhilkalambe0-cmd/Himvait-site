import { J, db, profileOf } from '../_lib.js';
export async function onRequestGet({ request, env }) {
  const p = await profileOf(env, request);
  if (!p) return J({ error: 'unauthorized' }, 401);
  const q = db(env);
  try {
    const [orders, rv, mine] = await Promise.all([
      q('orders?user_id=eq.' + p.id + '&select=*,order_items(*)&order=created_at.desc&limit=50'),
      q('reviews?user_id=eq.' + p.id + '&select=product_id'),
      q('reviews?user_id=eq.' + p.id + '&select=rating,body,status,photo_url,created_at,products(name)&order=created_at.desc&limit=50')
    ]);
    return J({ profile: { id: p.id, name: p.name, mobile: p.mobile, type: p.customer_type, approved: p.approved, address: p.address, pin: p.pin, state: p.state, city: p.city }, orders, reviewed: rv.map(x => x.product_id), reviews: mine });
  } catch (e) { console.error(e); return J({ error: 'server error' }, 500); }
}
