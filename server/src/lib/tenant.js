// Company isolation (multi-tenancy). Every query on a company-owned model is filtered here, in one place,
// so controllers cannot accidentally read or change another company's data.
const { AsyncLocalStorage } = require('async_hooks');
const mongoose = require('mongoose');

const store = new AsyncLocalStorage(); // { company: ObjectId | null, all: boolean }
const current = () => store.getStore();

// `await` inside run() matters: a Mongoose query only executes when awaited, and must do so inside the context
const runAs = (company, fn) => store.run({ company, all: false }, async () => await fn());
// All companies. Only for the super admin and maintenance scripts
const runUnscoped = (fn) => store.run({ company: null, all: true }, async () => await fn());

function context() {
  const ctx = current();
  // fail closed: no context means no data, never "everything"
  if (!ctx) throw new Error('Company context is missing for this database operation');
  return ctx;
}

const bad = (message) => Object.assign(new Error(message), { status: 400 });
const idOf = (v) => v?._id || v;

// Make sure ids being saved (customer, service, professional...) belong to the same company as the record
async function checkRefs(doc) {
  const wanted = []; // [modelName, id, path]
  doc.schema.eachPath((path, type) => {
    if (path === 'company') return;
    if (type.schema) { // array of sub-documents, e.g. enquiry quotes
      type.schema.eachPath((sub, t) => {
        if (!t.options?.ref) return;
        for (const el of doc.get(path) || []) {
          if (doc.isNew || el.isNew || el.isModified(sub)) wanted.push([t.options.ref, idOf(el[sub]), `${path}.${sub}`]);
        }
      });
      return;
    }
    if (!doc.isNew && !doc.isModified(path)) return;
    const ref = type.options?.ref || (type.embeddedSchemaType || type.caster)?.options?.ref;
    if (ref) for (const v of [].concat(doc.get(path) ?? [])) wanted.push([ref, idOf(v), path]);
  });

  for (const [name, id, path] of wanted) {
    if (!id) continue;
    const Model = mongoose.models[name];
    // Admin refs: only "assignedTo" comes from user input, the others are set by the server
    const checked = name === 'Admin' ? path === 'assignedTo' : !!Model?.schema.path('company');
    if (checked && !(await Model.exists({ _id: id, company: doc.company }))) throw bad(`Selected ${path} was not found in this company`);
  }
}

/**
 * Adds `company` to a schema and scopes all its queries.
 * Mark a field `companyUnique: true` to make it unique within a company.
 * opts.optional: the record may exist without a company (audit log of platform actions)
 */
function tenantPlugin(schema, opts = {}) {
  schema.add({ company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', index: true, immutable: true } });
  schema.eachPath((path, type) => {
    if (type.options?.companyUnique) schema.index({ company: 1, [path]: 1 }, { unique: true });
  });

  schema.pre(
    ['countDocuments', 'find', 'findOne', 'findOneAndDelete', 'findOneAndReplace', 'findOneAndUpdate',
      'deleteOne', 'deleteMany', 'updateOne', 'updateMany', 'replaceOne', 'distinct'],
    { query: true, document: false },
    function () {
      const ctx = context();
      if (!ctx.all) this.where({ company: ctx.company });
    }
  );

  schema.pre('aggregate', function () {
    const ctx = context();
    if (!ctx.all) this.pipeline().unshift({ $match: { company: new mongoose.Types.ObjectId(String(ctx.company)) } });
  });

  schema.pre('insertMany', function () {
    throw new Error('insertMany is not company-safe. Use create()');
  });

  schema.pre('validate', async function () {
    const ctx = context();
    if (!ctx.all) {
      if (this.isNew) this.company = ctx.company;
      else if (String(this.company) !== String(ctx.company)) throw new Error('This record belongs to another company');
    }
    if (opts.optional) return;
    if (!this.company) throw bad('Select a company first');
    await checkRefs(this);
  });
}

function tenantModel(name, schema, opts) {
  schema.plugin(tenantPlugin, opts);
  return mongoose.model(name, schema);
}

module.exports = { tenantModel, runAs, runUnscoped, current };
