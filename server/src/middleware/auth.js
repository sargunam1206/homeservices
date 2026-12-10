const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const AuditLog = require('../models/AuditLog');
const { ROLE_PERMISSIONS } = require('../config/permissions');

// Verify JWT and attach req.admin
async function protect(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: 'Not authenticated' });

    const { id } = jwt.verify(token, process.env.JWT_SECRET);
    const admin = await Admin.findById(id);
    if (!admin || !admin.isActive) {
      return res.status(401).json({ message: 'Account disabled or not found' });
    }
    req.admin = admin;
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
}

// Check module permission: authorize('customers', 'edit')
const authorize = (module, action = 'view') => (req, res, next) => {
  const perms = ROLE_PERMISSIONS[req.admin.role] || {};
  if (!perms[module] || !perms[module].includes(action)) {
    return res.status(403).json({ message: 'You do not have permission for this action' });
  }
  next();
};

// Write an audit entry (never throws)
async function audit(req, action, module, targetId, details) {
  try {
    await AuditLog.create({
      admin: req.admin?._id,
      adminName: req.admin?.name,
      role: req.admin?.role,
      action, module, targetId, details,
      ip: req.ip,
    });
  } catch (e) {
    console.error('Audit log failed:', e.message);
  }
}

module.exports = { protect, authorize, audit };
