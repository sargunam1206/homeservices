require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const fs = require('fs');
const Company = require('./models/Company');

const app = express();
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
        'img-src': ["'self'", 'data:', 'blob:', 'https:'],
        // private documents are previewed from a blob: URL
        'frame-src': ["'self'", 'blob:'],
        'object-src': ["'self'", 'blob:'],
      },
    },
  })
);
// CLIENT_URL from .env: one URL or several separated by commas (e.g. the live domain and a mobile web app).
// The admin panel is served by this same server, so same-origin requests never need CORS.
const clientUrls = (process.env.CLIENT_URL || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
if (process.env.NODE_ENV === 'production' && !clientUrls.length) {
  console.warn('CLIENT_URL is not set in .env - cross-origin requests will be blocked.');
}
app.use(cors({ origin: clientUrls.length ? clientUrls : false, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));

app.use('/api', require('./routes'));

// Serve the built admin panel (admin/dist) from the same server, if it has been built.
const dist = path.join(__dirname, '../../admin/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((req, res) => res.status(404).json({ message: 'Route not found' }));
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'File is too large (maximum 5 MB)' });
  if (err.name === 'ValidationError') {
    return res.status(400).json({ message: Object.values(err.errors).map((e) => e.message).join('. ') });
  }
  if (err.name === 'CastError') return res.status(400).json({ message: `Invalid value for ${err.path}` });
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {}).filter((k) => k !== 'company').pop() || 'value';
    return res.status(409).json({ message: `That ${field} already exists` });
  }
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ message: err.message || 'Server error' });
});

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    // data from before multi-company support has no company and would be invisible: stop with instructions
    if (!(await Company.exists({})) && (await mongoose.connection.db.collection('admins').countDocuments())) {
      console.error('This database is not set up for multiple companies yet. Run:  npm run migrate');
      process.exit(1);
    }
    const { ensureRoles } = require('./lib/access');
    await ensureRoles(); // every company gets its starting roles once
    // In production the port must come from .env (the one allocated for this app); 5000 is only a local default.
    if (process.env.NODE_ENV === 'production' && !process.env.PORT) {
      console.error('PORT is not set in .env. Set the port allocated for this app.');
      process.exit(1);
    }
    const port = process.env.PORT || 5000;
    app.listen(port, () => console.log(`API running on port ${port} (${process.env.NODE_ENV || 'development'})`));
  })
  .catch((e) => {
    console.error('MongoDB connection failed:', e.message);
    process.exit(1);
  });
