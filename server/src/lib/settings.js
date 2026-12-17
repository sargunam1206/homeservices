const { Setting, Price } = require('../models/ops');
const { current } = require('./tenant');

// Each settings group: which permission module controls it + its defaults
const GROUPS = {
  pricing: {
    module: 'pricing',
    defaults: { commissionPercent: 15, defaultTaxPercent: 18, defaultVisitCharge: 199 },
  },
  matching: {
    module: 'matching',
    defaults: {
      matchSkill: true, matchLocation: true, matchAvailability: true,
      requestTimeoutMins: 10, autoAssign: true, manualFallback: true, maxProfessionalsPerRequest: 3,
      noResponseAlertHours: 24,
    },
  },
  app: {
    module: 'content',
    defaults: {
      supportPhone: '', supportEmail: '', supportWhatsapp: '', supportHours: '9 AM - 6 PM',
      androidLatest: '1.0.0', androidMin: '1.0.0', iosLatest: '1.0.0', iosMin: '1.0.0',
      forceUpdate: false, maintenanceMode: false,
    },
  },
};

async function getSettings(group) {
  // settings belong to one company; in the all-companies view there is nothing to pick
  if (!current()?.company) throw Object.assign(new Error('Select a company to view its settings'), { status: 400 });
  const row = await Setting.findOne({ key: group });
  return { ...GROUPS[group].defaults, ...(row?.value || {}) };
}

async function saveSettings(group, input) {
  const defaults = GROUPS[group].defaults;
  const clean = {};
  for (const [k, def] of Object.entries(defaults)) {
    if (input[k] === undefined) continue;
    if (typeof def === 'boolean') clean[k] = input[k] === true || input[k] === 'true';
    else if (typeof def === 'number') {
      const n = Number(input[k]);
      if (Number.isNaN(n) || n < 0) throw Object.assign(new Error(`${k} must be a positive number`), { status: 400 });
      clean[k] = n;
    } else clean[k] = String(input[k]);
  }
  const merged = { ...(await getSettings(group)), ...clean };
  await Setting.findOneAndUpdate({ key: group }, { value: merged }, { upsert: true });
  return merged;
}

// Most specific active price wins: city+zone, then city, then global
async function resolvePrice(serviceId, city = '', zone = '') {
  const s = await getSettings('pricing');
  const rows = await Price.find({ service: serviceId, isActive: true, city: { $in: [city || '', ''] } });
  const score = (r) => (r.city && r.zone && r.zone === zone ? 3 : r.city && !r.zone ? 2 : !r.city ? 1 : 0);
  const best = rows.sort((a, b) => score(b) - score(a)).find((r) => score(r) > 0);
  return {
    found: !!best,
    basePrice: best?.basePrice ?? 0,
    visitCharge: best?.visitCharge ?? s.defaultVisitCharge,
    taxPercent: best?.taxPercent ?? s.defaultTaxPercent,
  };
}

module.exports = { GROUPS, getSettings, saveSettings, resolvePrice };
