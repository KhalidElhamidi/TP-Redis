import express from 'express';

const versionKey = 'catalog:products:version';

async function downloadProducts() {
  const response = await fetch('https://dummyjson.com/products?limit=0', {
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error('DummyJSON HTTP ' + response.status);
  const { products, total } = await response.json();
  if (!Array.isArray(products) || products.length !== total ||
      !products.every(p => Number.isSafeInteger(p.id))) {
    throw new Error('Catalogue incomplet');
  }
  return products;
}

function integer(value, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return NaN;
  return Number.isSafeInteger(Number(value)) ? Number(value) : NaN;
}

export function createApp(collection, redis, download = downloadProducts) {
  const app = express();
  app.disable('etag');

  async function seed(req, res) {
    let products;
    try {
      products = await download();
    } catch {
      return res.status(502).json({ error: 'Impossible de récupérer le catalogue DummyJSON.' });
    }
    const operations = products.map(product => ({
      updateOne: {
        filter: { id: product.id },
        update: { $setOnInsert: product },
        upsert: true
      }
    }));
    const result = operations.length ? await collection.bulkWrite(operations) : null;
    const inserted = result?.upsertedCount ?? 0;
    if (inserted) await redis.incr(versionKey);
    res.json({ total: products.length, inserted, existing: products.length - inserted });
  }

  app.route('/seed/products').post(seed).get(seed);

  app.use('/products', (req, res, next) => {
    const start = performance.now();
    res.set('Cache-Control', 'no-store');
    res.locals.sendPage = (page, cache, status = 200) => {
      const duration = Number((performance.now() - start).toFixed(3));
      res.status(status).json({ ...page, cache, duration });
    };
    next();
  });

  app.get('/products', async (req, res) => {
    const limit = integer(req.query.limit, 10);
    const skip = integer(req.query.skip, 0);
    const send = res.locals.sendPage;
    if (!(limit >= 0 && limit <= 2147483647 && skip >= 0)) {
      return send({ error: 'limit et skip doivent être des entiers positifs ou nuls.' }, 'MISS', 400);
    }

    const version = (await redis.get(versionKey)) ?? '0';
    const key = 'catalog:' + version + ':' + req.originalUrl;
    const cached = await redis.get(key);
    if (cached !== null) return send(JSON.parse(cached), 'HIT');

    const [products, total] = await Promise.all([
      collection.find({}, { projection: { _id: 0 } }).sort({ id: 1 }).skip(skip).limit(limit).toArray(),
      collection.countDocuments()
    ]);
    const page = { products, total, skip, limit };
    await redis.set(key, JSON.stringify(page), { EX: 300 });
    send(page, 'MISS');
  });

  app.use((err, req, res, next) => {
    console.error(err.message);
    const body = { error: 'Service temporairement indisponible.' };
    if (res.locals.sendPage) return res.locals.sendPage(body, 'MISS', 503);
    res.status(503).json(body);
  });
  return app;
}
