// Copies every collection (documents + indexes) from the local database to the cloud database.
//   Source: MONGO_URI        (your local DB, from .env)
//   Target: CLOUD_MONGO_URI  (your cloud DB, from .env)
// Usage:  node src/copy-to-cloud.js            -> refuses to touch collections that already have data
//         node src/copy-to-cloud.js --replace  -> drops and re-copies collections that already exist
require('dotenv').config();
const { MongoClient } = require('mongodb');

const replace = process.argv.includes('--replace');
const src = process.env.MONGO_URI;
const dst = process.env.CLOUD_MONGO_URI;

if (!dst) { console.error('Set CLOUD_MONGO_URI in server/.env first.'); process.exit(1); }
if (src === dst) { console.error('MONGO_URI and CLOUD_MONGO_URI are the same database. Nothing to copy.'); process.exit(1); }

const dbName = (uri) => new URL(uri).pathname.replace('/', '') || 'corecraft';

(async () => {
  const a = await MongoClient.connect(src);
  const b = await MongoClient.connect(dst, { serverSelectionTimeoutMS: 15000 });
  const from = a.db(dbName(src));
  const to = b.db(dbName(dst));
  console.log(`Copying "${from.databaseName}" (local) -> "${to.databaseName}" (cloud)\n`);

  const existing = new Set((await to.listCollections().toArray()).map((c) => c.name));
  const cols = (await from.listCollections({ type: 'collection' }).toArray()).map((c) => c.name).filter((n) => !n.startsWith('system.'));

  for (const name of cols) {
    const docs = await from.collection(name).find().toArray();
    if (existing.has(name)) {
      const n = await to.collection(name).countDocuments();
      if (n > 0 && !replace) { console.log(`SKIP  ${name.padEnd(16)} cloud already has ${n} documents (use --replace to overwrite)`); continue; }
      await to.collection(name).drop();
    }
    if (docs.length) await to.collection(name).insertMany(docs);
    else await to.createCollection(name);

    // recreate indexes (unique, text, compound) except the default _id one
    const idx = (await from.collection(name).indexes()).filter((i) => i.name !== '_id_');
    for (const { v, ns, key, name: iname, ...opts } of idx) await to.collection(name).createIndex(key, { name: iname, ...opts });
    console.log(`OK    ${name.padEnd(16)} ${String(docs.length).padStart(4)} documents, ${idx.length} indexes`);
  }
  console.log('\nDone. Run "node src/check-db.js" with MONGO_URI pointing at the cloud to verify.');
  await a.close(); await b.close();
})().catch((e) => { console.error('Failed:', e.message); process.exit(1); });
