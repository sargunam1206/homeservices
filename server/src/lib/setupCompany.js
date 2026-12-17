// Used by the seed scripts: find or create a company by name
const Company = require('../models/Company');
const { seedRoles } = require('./access');

module.exports = async (name = 'CoreCraft') => {
  const company = (await Company.findOne({ name })) || (await Company.create({ name, primaryColor: '#14257a', accentColor: '#f7941d' }));
  await seedRoles(company._id);
  return company;
};
