// POST /api/cancel – customer cancels an order before it is shipped (Pending or Packed)
import { J, db, profileOf, notify } from '../_lib.js';
export async function onRequestPost({ request, env }) {
  const p = await profileOf(env, request);
  if (!p) return J({ error: 'Please log in.' }, 401);
  let b; try { b = await request.json(); } catch (e) { return J({ error: 'Invalid request.' }, 400); }
  const reason = String(b.reason || '').trim().slice(0, 200);
  if (!reason) return J({ error: 'Please select a reason.' }, 400);
  const q = db(env), no = parseInt(b.order_no) || 0;
  try {
    const o = (await q('orders?order_no=eq.' + no + '&user_id=eq.' + p.id + '&select=id,order_no,status,payment_status,payment_method,total,wallet_used,order_items(variation_id,qty)'))[0];
    if (!o) return J({ error: 'Order not found.' }, 404);
    const late = { error: 'This order can no longer be cancelled because it is already ' + o.status + '. Please contact us for help.' };
    if (o.status !== 'pending' && o.status !== 'packed') return J(late, 400);
    const u = await q('orders?id=eq.' + o.id + '&status=in.(pending,packed)', { method: 'PATCH', body: { status: 'cancelled', cancel_reason: reason, cancelled_by: 'customer' } });
    if (!u || !u.length) return J(late, 409);
    for (const i of o.order_items) await q('rpc/decrement_stock', { method: 'POST', body: { vid: i.variation_id, q: -i.qty } }).catch(() => 0);
    if (Number(o.wallet_used) > 0) await q('rpc/wallet_server', { method: 'POST', body: { uid: p.id, amt: Number(o.wallet_used), note: 'Refund: order #' + o.order_no + ' cancelled', oid: o.id } }).catch(() => 0);
    const paid = o.payment_status === 'paid' && Number(o.total) > Number(o.wallet_used || 0);
    await notify(env, 'Order #' + o.order_no + ' cancelled by customer – ' + p.name + ' (' + p.mobile + ') – ' + reason + (paid ? ' – PAID, refund needed (Rs ' + o.total + ')' : ''), 'Order #' + o.order_no + ' cancelled');
    return J({ ok: true, paid });
  } catch (e) { console.error(e); return J({ error: 'Could not cancel the order. Please try again.' }, 500); }
}
