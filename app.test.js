import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { MongoClient } from 'mongodb';
import { createClient } from 'redis';
import { createApp } from './app.js';

test('Import sans doublons, pagination et cache par URL', async t => {
  const id = randomUUID();
  const mongo = new MongoClient('mongodb://127.0.0.1:27017', { serverSelectionTimeoutMS: 3000 });
  const redis = createClient({ socket: { host: '127.0.0.1', reconnectStrategy: false } });
  const db = mongo.db('test_' + id);
  t.after(async () => {
    if (redis.isOpen) {
      await redis.del(id + ':catalog:products:version');
      redis.destroy();
    }
    await db.dropDatabase();
    await mongo.close();
  });
  await mongo.connect();
  await redis.connect();
  const isolated = Object.fromEntries(['get', 'set', 'incr'].map(method =>
    [method, (key, ...args) => redis[method](id + ':' + key, ...args)]));
  const collection = db.collection('products');
  await collection.createIndex({ id: 1 }, { unique: true });
  const app = createApp(collection, isolated, async () => [{ id: 2 }, { id: 1 }]);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const request = async (path, method = 'GET', status = 200) => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, { method });
    assert.equal(response.status, status);
    return response.json();
  };
  const path = '/products?limit=1&skip=1';
  assert.equal((await request(path)).total, 0);
  assert.equal((await request('/seed/products', 'POST')).inserted, 2);
  assert.equal((await request('/seed/products')).inserted, 0);
  const page = await request(path);
  assert.equal(page.cache, 'MISS');
  assert.deepEqual(page.products, [{ id: 2 }]);
  const cached = await request(path);
  assert.equal(cached.cache, 'HIT');
  assert.ok(cached.duration >= 0 && page.duration >= 0);
  assert.equal((await request('/products?limit=1&skip=0')).cache, 'MISS');
  await request('/products?skip=-1', 'GET', 400);
});
