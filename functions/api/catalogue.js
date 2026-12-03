// GET /api/catalogue?type=retail|dealer  – returns ONLY the price list (and offers) of the requested type
import { J, db } from '../_lib.js';
// Policy text may contain [[RETAIL]]...[[/RETAIL]] and [[DEALER]]...[[/DEALER]] blocks; each catalogue gets only its own.
const strip = (t, type) => { const other = type === 'dealer' ? 'RETAIL' : 'DEALER', mine = type === 'dealer' ? 'DEALER' : 'RETAIL'; return String(t || '').replace(new RegExp('\\[\\[' + other + '\\]\\][\\s\\S]*?\\[\\[/' + other + '\\]\\]', 'g'), '').replace(new RegExp('\\[\\[/?' + mine + '\\]\\]', 'g'), '').trim(); };
export async function onRequestGet({ request, env }) {
  const type = new URL(request.url).searchParams.get('type');
  if (type !== 'retail' && type !== 'dealer') return J({ error: 'bad type' }, 400);
  const dealer = type === 'dealer', q = db(env), flag = dealer ? 'show_dealer' : 'show_retail', ptab = dealer ? 'prices_dealer' : 'prices_retail';
  const vbase = 'variations(id,label,sku,mrp,stock,hsn,gst_rate)', vext = 'variations(id,label,sku,mrp,stock,hsn,gst_rate,title,images,full_desc,features,benefits,uses,specs,video_url)';
  const cols = (v) => 'id,category_id,name,short_desc,full_desc,features,benefits,uses,specs,images,video_url,hsn,gst_rate,gst_inclusive,' + v;
  const pq = (c) => 'products?select=' + c + '&active=eq.true&' + flag + '=eq.true&order=created_at.desc';
  const rq = (c) => 'reviews?select=' + c + '&status=eq.approved&order=created_at.desc&limit=300';
  try {
    const [categories, prods, banners, sets, pages, pr, reviews, dt, slabs] = await Promise.all([
      q('categories?select=id,name,image_url&order=sort.asc,name.asc').catch(() => q('categories?select=id,name&order=sort.asc,name.asc')),
      q(pq(cols(vext) + ',badge' + (dealer ? ',moq' : ''))).catch(() => q(pq(cols(vbase) + ',badge' + (dealer ? ',moq' : '')))).catch(() => q(pq(cols(vbase)))),
      q('banners?select=heading,description,image_url,link&active=eq.true&order=sort.asc'),
      q('settings?select=key,value&key=like.public_*'),
      q('pages?select=slug,title,body'),
      q(ptab + '?select=variation_id,price&limit=1000'),
      q(rq('product_id,rating,body,customer_name,photo_url')).catch(() => q(rq('product_id,rating,body,customer_name'))).catch(() => []),
      dealer ? q('settings?select=value&key=eq.dealer_ticker') : Promise.resolve([]),
      dealer ? q('price_slabs?select=variation_id,min_qty,price&order=min_qty.asc&limit=1000').catch(() => []) : Promise.resolve([])
    ]);
    const price = {}; pr.forEach(x => { price[x.variation_id] = Number(x.price); });
    const sl = {}; slabs.forEach(x => { (sl[x.variation_id] = sl[x.variation_id] || []).push({ q: x.min_qty, p: Number(x.price) }); });
    const products = prods.map(p => ({ ...p, variations: p.variations.filter(v => price[v.id] != null).map(v => ({ ...v, price: price[v.id], ...(sl[v.id] ? { slabs: sl[v.id] } : {}) })) })).filter(p => p.variations.length);
    const settings = {}; sets.forEach(x => { settings[x.key] = x.value; });
    settings.public_ticker = dealer ? ((dt[0] && dt[0].value) || []) : (settings.public_ticker_retail || []);
    delete settings.public_ticker_retail;
    const payment = { razorpay: !dealer && !!(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) };
    return new Response(JSON.stringify({ categories, products, banners, settings, pages: pages.map(g => ({ ...g, title: strip(g.title, type), body: strip(g.body, type) })), reviews, payment }), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=10' } });
  } catch (e) { console.error(e); return J({ error: 'server error' }, 500); }
}
