// Dumps every collection (documents + indexes) from MONGO_URI into one file: corecraft-data.json
// Usage: node src/export-json.js
require('dotenv').config();
const fs = require('fs');
const { MongoClient, BSON } = require('mongodb');

const uri = process.env.MONGO_URI;
const dbName = new URL(uri).pathname.replace('/', '') || 'corecraft';

(async () => {
  const c = await MongoClient.connect(uri);
  const db = c.db(dbName);
  const out = {};
  const cols = (await db.listCollections({ type: 'collection' }).toArray()).map((x) => x.name).filter((n) => !n.startsWith('system.'));
  for (const name of cols) {
    const docs = await db.collection(name).find().toArray();
    const indexes = (await db.collection(name).indexes()).filter((i) => i.name !== '_id_').map(({ v, ns, ...i }) => i);
    out[name] = { docs, indexes };
    console.log(`${name.padEnd(16)} ${docs.length} documents, ${indexes.length} indexes`);
  }
  fs.writeFileSync('corecraft-data.json', BSON.EJSON.stringify(out, { relaxed: false }));
  console.log('\nWrote corecraft-data.json (contains admin password hashes - do not share publicly).');
  await c.close();
})().catch((e) => { console.error('Failed:', e.message); process.exit(1); });
