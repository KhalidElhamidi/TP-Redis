import { MongoClient } from 'mongodb';
import { createClient } from 'redis';
import { createApp } from './app.js';

const mongo = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/catalog');
const redis = createClient({ url: process.env.REDIS_URL || 'redis://127.0.0.1:6379', disableOfflineQueue: true });
redis.on('error', err => console.error('Redis', err.message));

await mongo.connect();
const products = mongo.db().collection('products');
await products.createIndex({ id: 1 }, { unique: true });
await redis.connect();

const port = Number(process.env.PORT || 3000);
const server = createApp(products, redis).listen(port, () => console.log('Port HTTP', port));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(async () => {
    if (redis.isOpen) redis.destroy();
    await mongo.close();
  }));
}
