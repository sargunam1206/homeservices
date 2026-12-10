const crud = require('../lib/crud');
const { Category, SubCategory, Service, ServiceArea } = require('../models/catalog');
const Professional = require('../models/Professional');
const { Booking, Price, Enquiry } = require('../models/ops');
const Customer = require('../models/Customer');

const categories = crud({
  Model: Category, module: 'categories', label: 'Category', search: ['name'], filters: ['isActive'], sort: 'order name',
  canDelete: async (d) => {
    if (await SubCategory.exists({ category: d._id })) return 'Remove its sub-categories first, or mark the category inactive';
    if (await Service.exists({ category: d._id })) return 'Remove its services first, or mark the category inactive';
    if (await Professional.exists({ skills: d._id })) return 'Professionals are using this category as a skill. Mark it inactive instead';
    return null;
  },
});

const subCategories = crud({
  Model: SubCategory, module: 'categories', label: 'SubCategory', search: ['name'], filters: ['isActive', 'category'],
  populate: { path: 'category', select: 'name' }, sort: 'order name',
  canDelete: async (d) => ((await Service.exists({ subCategory: d._id })) ? 'Remove its services first, or mark it inactive' : null),
});

const services = crud({
  Model: Service, module: 'categories', label: 'Service', search: ['name'], filters: ['isActive', 'category', 'subCategory', 'bookingType'],
  populate: [{ path: 'category', select: 'name' }, { path: 'subCategory', select: 'name' }], sort: 'name',
  beforeSave: async (body) => {
    if (body.subCategory === '' || body.subCategory === null) body.subCategory = undefined;
    if (body.subCategory) {
      const sub = await SubCategory.findById(body.subCategory);
      if (!sub || String(sub.category) !== String(body.category)) {
        throw Object.assign(new Error('Sub-category does not belong to the selected category'), { status: 400 });
      }
    }
  },
  canDelete: async (d) => {
    if (await Booking.exists({ service: d._id })) return 'This service has bookings. Mark it inactive instead';
    if (await Enquiry.exists({ service: d._id })) return 'This service has enquiries. Mark it inactive instead';
    if (await Price.exists({ service: d._id })) return 'Delete its price entries first, or mark the service inactive';
    return null;
  },
});

const areas = crud({
  Model: ServiceArea, module: 'serviceAreas', label: 'ServiceArea', search: ['city', 'zones.name', 'zones.pincodes'], filters: ['isActive'], sort: 'city',
  beforeSave: async (body) => {
    // pincodes come from the form as comma separated text or arrays
    (body.zones || []).forEach((z) => {
      if (typeof z.pincodes === 'string') z.pincodes = z.pincodes.split(',').map((p) => p.trim()).filter(Boolean);
    });
  },
  canDelete: async (d) => {
    if (await Professional.exists({ city: d.city })) return 'Professionals are registered in this city. Mark the area inactive instead';
    if (await Booking.exists({ city: d.city })) return 'Bookings exist in this city. Mark the area inactive instead';
    return null;
  },
});

const customers = crud({
  Model: Customer, module: 'customers', label: 'Customer', search: ['name', 'phone', 'email'], filters: ['status'],
  beforeSave: async (body, req, doc) => {
    // block/unblock goes through the status endpoint so a reason is always recorded
    delete body.status; delete body.blockReason; delete body.blockedAt; delete body.blockedBy;
    if (Array.isArray(body.addresses) && body.addresses.length && !body.addresses.some((a) => a.isDefault)) {
      body.addresses[0].isDefault = true;
    }
  },
  canDelete: async (d) => ((await Booking.exists({ customer: d._id })) ? 'This customer has bookings. Block the customer instead' : null),
});

module.exports = { categories, subCategories, services, areas, customers };
