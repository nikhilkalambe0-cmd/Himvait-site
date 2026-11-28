// GET /api/catalogue?type=retail|dealer   (Cloudflare Pages Function)
// Server par secret key se chalta hai. Sirf maanga hua type ka price bhejta hai.
export async function onRequestGet({ request, env }) {
  const type = new URL(request.url).searchParams.get('type');
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': s === 200 ? 'public, max-age=10' : 'no-store' } });
  if (type !== 'retail' && type !== 'dealer') return json({ error: 'bad type' }, 400);
  const base = env.SUPABASE_URL + '/rest/v1/';
  const get = async (path) => {
    const r = await fetch(base + path, { headers: { apikey: env.SUPABASE_SERVICE_KEY } });
    if (!r.ok) throw new Error(path + ' ' + r.status);
    return r.json();
  };
  try {
    const flag = type === 'retail' ? 'show_retail' : 'show_dealer';
    const table = type === 'retail' ? 'prices_retail' : 'prices_dealer';
    const [categories, prods, banners, sets, pages, pr] = await Promise.all([
      get('categories?select=id,name&order=sort.asc,name.asc'),
      get('products?select=id,category_id,name,short_desc,full_desc,features,benefits,uses,specs,images,video_url,hsn,gst_rate,gst_inclusive,variations(id,label,sku,mrp,stock,hsn,gst_rate)&active=eq.true&' + flag + '=eq.true&order=created_at.desc'),
      get('banners?select=heading,description,image_url,link&active=eq.true&order=sort.asc'),
      get('settings?select=key,value&key=like.public_*'),
      get('pages?select=slug,title,body'),
      get(table + '?select=variation_id,price&limit=1000')
    ]);
    const price = {};
    pr.forEach(x => { price[x.variation_id] = Number(x.price); });
    const products = prods
      .map(p => ({ ...p, variations: p.variations.filter(v => price[v.id] != null).map(v => ({ ...v, price: price[v.id] })) }))
      .filter(p => p.variations.length);
    const settings = {};
    sets.forEach(x => { settings[x.key] = x.value; });
    return json({ categories, products, banners, settings, pages });
  } catch (e) {
    console.error(e);
    return json({ error: 'server error' }, 500);
  }
}
