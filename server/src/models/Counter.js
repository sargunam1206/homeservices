const mongoose = require('mongoose');
const { current } = require('../lib/tenant');

const Counter = mongoose.model('Counter', new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } }));

// nextCode('BK') -> BK-00001, numbered separately for each company
async function nextCode(prefix) {
  const company = current()?.company;
  if (!company) throw Object.assign(new Error('Select a company first'), { status: 400 });
  const c = await Counter.findByIdAndUpdate(`${company}:${prefix}`, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  return `${prefix}-${String(c.seq).padStart(5, '0')}`;
}

module.exports = { Counter, nextCode };
