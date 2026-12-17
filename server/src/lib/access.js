// Works out what a signed-in user may do: their role (from the database) limited by the modules their company has.
const Company = require('../models/Company');
const Role = require('../models/Role');
const { runAs } = require('./tenant');
const { ACTIONS, MODULES, PLATFORM, ALWAYS_ON, COMPANY_MODULES, DEFAULT_ROLES } = require('../config/permissions');

const SUPER = 'super_admin';
const OWNER = 'company_admin'; // the company's own administrator: everything the company has
const isOwnerRole = (role) => role === SUPER || role === OWNER;

// modules switched on for a company (a company without a saved list has them all)
const enabledModules = (company) => {
  const list = Array.isArray(company?.modules) ? company.modules.filter((m) => COMPANY_MODULES.includes(m)) : COMPANY_MODULES;
  return [...new Set([...ALWAYS_ON, ...list])];
};

const fullAccess = (modules) => Object.fromEntries(modules.map((m) => [m, [...ACTIONS]]));

// keep only known modules/actions; create/edit/delete always include view
function clean(perms, allowed) {
  const out = {};
  for (const [m, acts] of Object.entries(perms || {})) {
    if (!allowed.includes(m) || !Array.isArray(acts)) continue;
    const set = new Set(acts.filter((a) => ACTIONS.includes(a)));
    if (!set.size) continue;
    set.add('view');
    out[m] = ACTIONS.filter((a) => set.has(a));
  }
  return out;
}

/** { permissions, roleName } for an admin. company = the Company document they work in (null = all companies view). */
async function accessFor(admin, company) {
  if (admin.role === SUPER) return { permissions: fullAccess(MODULES), roleName: 'Super Admin' };
  const modules = enabledModules(company);
  if (admin.role === OWNER) return { permissions: fullAccess(modules), roleName: 'Company Admin' };
  const role = company && (await runAs(company._id, () => Role.findOne({ key: admin.role })));
  if (!role) return { permissions: {}, roleName: admin.role };
  return { permissions: clean(role.permissions, modules.filter((m) => !PLATFORM.includes(m))), roleName: role.name };
}

// give a company its starting roles (only when it has none, so removed roles stay removed)
async function seedRoles(companyId) {
  await runAs(companyId, async () => {
    if (await Role.exists({})) return;
    for (const r of DEFAULT_ROLES) await Role.create(r);
  });
}
async function ensureRoles() {
  for (const c of await Company.find({}, '_id')) await seedRoles(c._id);
}

// can someone holding `mine` hand out `theirs`? (nobody may give more than they have)
const within = (theirs, mine) =>
  Object.entries(theirs || {}).every(([m, acts]) => (acts || []).every((a) => mine?.[m]?.includes(a)));

module.exports = { SUPER, OWNER, isOwnerRole, enabledModules, accessFor, clean, seedRoles, ensureRoles, within };
