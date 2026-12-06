import 'dotenv/config';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
let localMongo;

if (!process.env.MONGODB_URI) {
  const dbPath = path.join(root, 'data', 'mongo');
  await mkdir(dbPath, { recursive: true });
  localMongo = await MongoMemoryServer.create({
    instance: { dbPath, storageEngine: 'wiredTiger' }
  });
  process.env.MONGODB_URI = localMongo.getUri('hiring_copilot');
  console.log(`Using local MongoDB data directory: ${dbPath}`);
}

await import('./server.js');

async function shutdown() {
  await localMongo?.stop();
  process.exit(0);
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
