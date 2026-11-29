// POST /api/order – prices, quantity prices, MOQ, stock, GST, delivery PIN and shipping are all decided here on the server
import { J, db, profileOf, notify, checkCoupon } from '../_lib.js';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const r2 = (x) => Math.round(x * 100) / 100;
const c = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
export async function onRequestPost({ request, env }) {
  const p = await profileOf(env, request);
  if (!p) return J({ error: 'Please log in to place an order.' }, 401);
  if (!p.approved) return J({ error: 'Your account is awaiting approval.' }, 403);
  let b; try { b = await request.json(); } catch (e) { return J({ error: 'Invalid request.' }, 400); }
  const dealer = p.customer_type === 'dealer', flag = dealer ? 'show_dealer' : 'show_retail', ptab = dealer ? 'prices_dealer' : 'prices_retail';
  const rzOn = !dealer && !!(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
  const wantPay = b.payment === 'upi' ? 'upi' : (b.payment === 'razorpay' && rzOn ? 'razorpay' : 'cod');
  const s = b.ship_to || {};
  const ship = { name: c(s.name, 100), mobile: c(s.mobile, 15).replace(/\D/g, '').slice(-10), address: c(s.address, 300), pin: c(s.pin, 6).replace(/\D/g, ''), state: c(s.state, 60), city: c(s.city, 60) };
  if (!ship.name || ship.mobile.length !== 10 || !ship.address || ship.pin.length !== 6 || !ship.state || !ship.city)
    return J({ error: 'Please complete the delivery address: name, 10-digit mobile, address, 6-digit PIN code, state and city.' }, 400);
  const want = {};
  (Array.isArray(b.items) ? b.items : []).slice(0, 60).forEach(i => { const id = String(i.vid || ''), n = parseInt(i.q); if (UUID.test(id) && n > 0 && n <= 1000) want[id] = (want[id] || 0) + n; });
  const ids = Object.keys(want);
  if (!ids.length) return J({ error: 'Your cart is empty.' }, 400);
  const q = db(env), list = '(' + ids.join(',') + ')', done = [];
  const restore = async () => { for (const l of done) await q('rpc/decrement_stock', { method: 'POST', body: { vid: l.variation_id, q: -l.qty } }).catch(() => 0); };
  let order = null, walDone = 0;
  const fail = async (msg, code) => { if (walDone > 0) await q('rpc/wallet_server', { method: 'POST', body: { uid: p.id, amt: walDone, note: 'Refund: order not placed', oid: order ? order.id : null } }).catch(() => 0); if (order) await q('orders?id=eq.' + order.id, { method: 'DELETE' }).catch(() => 0); await restore(); return J({ error: msg }, code); };
  try {
    const [vs, pr, sl, sts] = await Promise.all([
      q('variations?id=in.' + list + '&select=id,label,sku,stock,gst_rate,products(id,name,active,' + flag + ',gst_rate,gst_inclusive,moq)'),
      q(ptab + '?variation_id=in.' + list + '&select=variation_id,price'),
      dealer ? q('price_slabs?variation_id=in.' + list + '&select=variation_id,min_qty,price').catch(() => []) : Promise.resolve([]),
      q('settings?key=in.(public_delivery,public_rules,public_payment)&select=key,value').catch(() => [])
    ]);
    const S = {}; sts.forEach(x => { S[x.key] = x.value || {}; });
    const blocked = String(((S.public_delivery || {}).blocked) || '').split(',').map(x => x.trim()).filter(Boolean);
    if (blocked.some(x => ship.pin.startsWith(x))) return J({ error: 'Sorry, we do not deliver to this PIN code yet.' }, 400);
    const price = {}; pr.forEach(x => { price[x.variation_id] = Number(x.price); });
    const dd = dealer ? (Number(p.dealer_discount) || 0) : 0;
    let sub = 0, gx = 0, gi = 0; const lines = [], pq = {}, pm = {};
    for (const id of ids) {
      const v = vs.find(x => x.id === id), pd = v && v.products, qty = want[id];
      if (!v || !pd || !pd.active || !pd[flag] || price[id] == null) return J({ error: 'Some items in your cart are no longer available. Please review your cart.' }, 400);
      if (v.stock < qty) return J({ error: 'Only ' + v.stock + ' of "' + pd.name + '" (' + v.label + ') available.' }, 400);
      pq[pd.id] = (pq[pd.id] || 0) + qty; pm[pd.id] = pd;
      let unit = price[id];
      sl.filter(x => x.variation_id === id && qty >= x.min_qty).sort((a, z) => z.min_qty - a.min_qty).slice(0, 1).forEach(x => { unit = Number(x.price); });
      if (dd) unit = r2(unit * (1 - dd / 100));
      const rate = v.gst_rate != null ? Number(v.gst_rate) : (pd.gst_rate != null ? Number(pd.gst_rate) : 0), inc = pd.gst_inclusive !== false, line = unit * qty;
      sub += line; if (rate) { if (inc) gi += line * rate / (100 + rate); else gx += line * rate / 100; }
      lines.push({ product_id: pd.id, variation_id: id, name: pd.name + ' – ' + v.label, sku: v.sku, qty, unit_price: unit, gst_rate: rate || null, gst_inclusive: inc });
    }
    if (dealer) for (const id in pq) if ((pm[id].moq || 1) > pq[id]) return J({ error: 'Minimum order quantity for "' + pm[id].name + '" is ' + pm[id].moq + '.' }, 400);
    const rules = S.public_rules || {}, minOrder = Number(dealer ? rules.min_order_dealer : rules.min_order_retail) || 0;
    if (minOrder && sub < minOrder) return J({ error: 'The minimum order value is Rs ' + minOrder + '.' }, 400);
    const total0 = r2(sub + gx);
    let disc = 0, code = null;
    if (b.coupon) { const cp = await checkCoupon(q, b.coupon, p.id, total0, p.customer_type); if (cp.error) return J({ error: cp.error }, 400); disc = cp.discount; code = cp.code; }
    const total = r2(total0 - disc), wal = b.use_wallet ? r2(Math.min(Number(p.wallet) || 0, total)) : 0, due = r2(total - wal);
    const cod = Number(rules.cod_limit) || 0;
    if (wantPay === 'cod' && due > 0 && cod && due > cod) return J({ error: 'Cash on Delivery is available for orders up to Rs ' + cod + '. Please choose UPI or online payment.' }, 400);
    const pay = due === 0 ? 'wallet' : wantPay;
    for (const l of lines) {
      const ok = await q('rpc/decrement_stock', { method: 'POST', body: { vid: l.variation_id, q: l.qty } });
      if (ok !== true) { await restore(); return J({ error: 'Sorry, an item just went out of stock. Please review your cart.' }, 409); }
      done.push(l);
    }
    order = (await q('orders', { method: 'POST', body: { user_id: p.id, catalogue: p.customer_type, payment_method: pay, subtotal: r2(sub), shipping: 0, gst_total: r2(gx + gi), total, wallet_used: wal, coupon_code: code, coupon_discount: disc, payment_status: due === 0 ? 'paid' : 'unpaid', ship_to: ship, shipping_pending: dealer, note: c(b.note, 500) || null } }))[0];
    await q('order_items', { method: 'POST', body: lines.map(l => ({ order_id: order.id, ...l })) });
    if (wal > 0) { const ok = await q('rpc/wallet_server', { method: 'POST', body: { uid: p.id, amt: -wal, note: 'Used on order #' + order.order_no, oid: order.id } }); if (ok !== true) return await fail('Your wallet balance has changed. Please try again.', 409); walDone = wal; }
    if (code) { const ok = await q('rpc/coupon_take', { method: 'POST', body: { c: code, uid: p.id, oid: order.id } }); if (ok !== true) return await fail('This coupon is no longer available.', 409); }
    if (pay === 'razorpay') {
      const rz = await fetch('https://api.razorpay.com/v1/orders', { method: 'POST', headers: { authorization: 'Basic ' + btoa(env.RAZORPAY_KEY_ID + ':' + env.RAZORPAY_KEY_SECRET), 'content-type': 'application/json' },
        body: JSON.stringify({ amount: Math.round(due * 100), currency: 'INR', receipt: 'HV' + order.order_no }) });
      const rj = await rz.json().catch(() => ({}));
      if (!rz.ok || !rj.id) return await fail('Online payment is not available right now. Please choose another payment method.', 502);
      await q('orders?id=eq.' + order.id, { method: 'PATCH', body: { payment_ref: rj.id } });
      return J({ ok: true, order_no: order.order_no, total, due, wallet_used: wal, discount: disc, shipping_pending: false, payment: pay, rzp: { key: env.RAZORPAY_KEY_ID, order_id: rj.id, amount: Math.round(due * 100) } });
    }
    let upi = null;
    if (pay === 'upi') upi = (S.public_payment || {}).upi_id || null;
    await notify(env, 'New ' + p.customer_type + ' order #' + order.order_no + ' – Rs ' + total + (dealer ? ' + shipping' : '') + (wal ? ' (wallet Rs ' + wal + ')' : '') + ' – ' + p.name + ' (' + p.mobile + ') – ' + pay.toUpperCase(), 'New order #' + order.order_no);
    return J({ ok: true, order_no: order.order_no, total, due, wallet_used: wal, discount: disc, shipping_pending: dealer, payment: pay, upi });
  } catch (e) { console.error(e); return await fail('Could not place the order. Please try again.', 500); }
}
