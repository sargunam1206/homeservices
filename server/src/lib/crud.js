const { audit } = require('../middleware/auth');

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const strip = (b) => {
  const { _id, __v, createdAt, updatedAt, company, ...rest } = b || {};
  return rest;
};

/**
 * Generic CRUD controller for a Mongoose model.
 * opts: Model, module, label, search[], filters[], populate, sort, dateField,
 *       beforeSave(body, req, existingDoc), afterSave(doc, req, isNew),
 *       canDelete(doc) -> string|null, afterDelete(doc), extraQuery(req) -> object
 */
module.exports = function crud(opts) {
  const {
    Model, module, label, search = [], filters = [], populate, sort = '-createdAt',
    dateField = 'createdAt', beforeSave, afterSave, canDelete, afterDelete, extraQuery,
  } = opts;
  const nameOf = (d) => d.name || d.code || d.title || d.city || String(d._id);
  const withPop = (q) => (populate ? q.populate(populate) : q);

  return {
    async list(req, res) {
      const { search: s, page = 1, limit = 10, from, to } = req.query;
      const q = {};
      for (const f of filters) if (req.query[f] !== undefined && req.query[f] !== '') q[f] = req.query[f];
      if (s && search.length) q.$or = search.map((f) => ({ [f]: new RegExp(esc(s), 'i') }));
      if (from || to) {
        q[dateField] = {};
        if (from) q[dateField].$gte = new Date(from);
        if (to) q[dateField].$lte = new Date(new Date(to).getTime() + 86399999);
      }
      if (extraQuery) Object.assign(q, await extraQuery(req));
      const p = Math.max(1, +page), l = Math.min(200, +limit || 10);
      const [items, total] = await Promise.all([
        withPop(Model.find(q).sort(sort).skip((p - 1) * l).limit(l)),
        Model.countDocuments(q),
      ]);
      res.json({ items, total, page: p, pages: Math.ceil(total / l) });
    },

    async get(req, res) {
      const doc = await withPop(Model.findById(req.params.id));
      if (!doc) return res.status(404).json({ message: `${label} not found` });
      res.json(doc);
    },

    async create(req, res) {
      const body = strip(req.body);
      if (beforeSave) await beforeSave(body, req, null);
      const doc = await Model.create(body);
      if (afterSave) await afterSave(doc, req, true);
      await audit(req, `CREATE_${label.toUpperCase().replace(/\W+/g, '_')}`, module, String(doc._id), nameOf(doc));
      res.status(201).json(await withPop(Model.findById(doc._id)));
    },

    async update(req, res) {
      const doc = await Model.findById(req.params.id);
      if (!doc) return res.status(404).json({ message: `${label} not found` });
      const body = strip(req.body);
      if (beforeSave) await beforeSave(body, req, doc);
      doc.set(body);
      await doc.save();
      if (afterSave) await afterSave(doc, req, false);
      await audit(req, `UPDATE_${label.toUpperCase().replace(/\W+/g, '_')}`, module, String(doc._id), nameOf(doc));
      res.json(await withPop(Model.findById(doc._id)));
    },

    async remove(req, res) {
      const doc = await Model.findById(req.params.id);
      if (!doc) return res.status(404).json({ message: `${label} not found` });
      const block = canDelete && (await canDelete(doc));
      if (block) return res.status(409).json({ message: block });
      await doc.deleteOne();
      if (afterDelete) await afterDelete(doc);
      await audit(req, `DELETE_${label.toUpperCase().replace(/\W+/g, '_')}`, module, String(doc._id), nameOf(doc));
      res.json({ message: 'Deleted' });
    },
  };
};

module.exports.esc = esc;
module.exports.strip = strip;
