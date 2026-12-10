// Lists every collection with its document count and indexes.
//   node src/check-db.js          -> database in MONGO_URI
//   node src/check-db.js cloud    -> database in CLOUD_MONGO_URI
require('dotenv').config();
const { MongoClient } = require('mongodb');

const uri = process.argv[2] === 'cloud' ? process.env.CLOUD_MONGO_URI : process.env.MONGO_URI;
if (!uri) { console.error('Connection string is not set in server/.env'); process.exit(1); }

(async () => {
  const c = await MongoClient.connect(uri, { serverSelectionTimeoutMS: 15000 });
  const db = c.db(new URL(uri).pathname.replace('/', '') || 'corecraft');
  console.log(`Connected. Database: ${db.databaseName}\n`);
  const cols = (await db.listCollections().toArray()).map((x) => x.name).sort();
  if (!cols.length) console.log('No collections yet.');
  for (const n of cols) {
    const count = await db.collection(n).countDocuments();
    const idx = (await db.collection(n).indexes()).map((i) => i.name).filter((i) => i !== '_id_');
    console.log(`${n.padEnd(16)} ${String(count).padStart(5)} docs   ${idx.length ? 'indexes: ' + idx.join(', ') : ''}`);
  }
  await c.close();
})().catch((e) => { console.error('Could not connect:', e.message); process.exit(1); });
