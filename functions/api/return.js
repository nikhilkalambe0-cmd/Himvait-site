// POST /api/return – return / replacement request (only for delivered orders, inside the time window)
import { J, db, profileOf, notify } from '../_lib.js';
const ALL = ['Damaged product received', 'Product not as shown', 'Wrong product received', 'Missing item', 'Other'];
const OURS = ['Damaged product received', 'Product not as shown', 'Wrong product received', 'Missing item'];
export async function onRequestPost({ request, env }) {
  const p = await profileOf(env, request);
  if (!p) return J({ error: 'Please log in.' }, 401);
  let b; try { b = await request.json(); } catch (e) { return J({ error: 'Invalid request.' }, 400); }
  const dealer = p.customer_type === 'dealer', REASONS = dealer ? ['Damaged product received', 'Wrong product received'] : ALL;
  const kind = (dealer || b.kind === 'replacement') ? 'replacement' : 'return', reason = String(b.reason || ''), text = String(b.reason_text || '').trim().slice(0, 500);
  if (!REASONS.includes(reason)) return J({ error: 'Please select a reason.' }, 400);
  if (reason === 'Other' && text.length < 3) return J({ error: 'Please describe the reason.' }, 400);
  if (b.unused !== true) return J({ error: 'Please confirm that the product is unused and in its original packing.' }, 400);
  const q = db(env);
  try {
    const o = (await q('orders?order_no=eq.' + (parseInt(b.order_no) || 0) + '&user_id=eq.' + p.id + '&select=id,order_no,status,delivered_at,order_items(id,name,qty)'))[0];
    if (!o) return J({ error: 'Order not found.' }, 404);
    if (o.status !== 'delivered' || !o.delivered_at) return J({ error: 'A return or replacement can be requested only after the order is delivered. Please contact us if you need help.' }, 400);
    const st = await q('settings?key=eq.public_returns&select=value').catch(() => []);
    const hours = Number(st[0] && st[0].value && st[0].value.hours) || 36;
    if (Date.now() - new Date(o.delivered_at).getTime() > hours * 3600000) return J({ error: 'Sorry, the ' + hours + '-hour window for return or replacement has ended.' }, 400);
    const ex = await q('return_requests?order_id=eq.' + o.id + '&status=neq.rejected&select=id');
    if (ex.length) return J({ error: 'A request for this order already exists. We will contact you soon.' }, 409);
    const items = [];
    (Array.isArray(b.items) ? b.items : []).forEach(i => { const it = o.order_items.find(x => x.id === String(i.item_id)), n = parseInt(i.qty); if (it && n > 0) items.push({ item_id: it.id, name: it.name, qty: Math.min(n, it.qty) }); });
    const pre0 = env.SUPABASE_URL + '/storage/v1/object/public/media/returns/' + p.id + '/', vid = String(b.video || '');
    const video = vid.startsWith(pre0) && vid.length < 300 && !vid.includes('..') && /\.(mp4|webm|mov)$/i.test(vid) ? vid : null;
    if (!items.length) return J({ error: 'Please select at least one item.' }, 400);
    const pre = env.SUPABASE_URL + '/storage/v1/object/public/media/returns/' + p.id + '/';
    const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, 3).map(String).filter(u => u.startsWith(pre) && u.length < 300 && !u.includes('..'));
    if ((reason === 'Damaged product received' || reason === 'Wrong product received') && !photos.length && !video) return J({ error: 'Please upload clear photos or a video of the product and its packing.' }, 400);
    await q('return_requests', { method: 'POST', body: { order_id: o.id, user_id: p.id, kind, reason, reason_text: text || null, items, photos, video_url: video, unused: true, ship_by: OURS.includes(reason) ? 'us' : 'customer' } });
    await notify(env, (kind === 'replacement' ? 'Replacement' : 'Return') + ' request for order #' + o.order_no + ' – ' + reason + ' – ' + p.name + ' (' + p.mobile + ')', 'Return request #' + o.order_no);
    return J({ ok: true, hours });
  } catch (e) { console.error(e); return J({ error: 'Could not save your request. Please try again.' }, 500); }
}
