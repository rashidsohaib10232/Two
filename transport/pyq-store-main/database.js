// database.js — PostgreSQL for Bikey Store
const { Pool } = require('pg');

let pool = null;

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is not set. Add a PostgreSQL service on Railway and link DATABASE_URL'
    );
  }
  const local = /localhost|127\.0\.0\.1/.test(connectionString) && !process.env.FORCE_PG_SSL;
  return new Pool({
    connectionString,
    ssl: local ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
}

async function initDB() {
  pool = createPool();

  // Bookings table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bookings (
      id              SERIAL PRIMARY KEY,
      booking_id      TEXT NOT NULL UNIQUE,
      customer_name   TEXT NOT NULL,
      customer_phone  TEXT NOT NULL,
      customer_email  TEXT NOT NULL,
      service_name    TEXT NOT NULL,
      service_id      INTEGER NOT NULL,
      price           INTEGER NOT NULL,
      pickup_city     TEXT NOT NULL,
      drop_city       TEXT NOT NULL,
      bike_brand      TEXT NOT NULL,
      bike_model      TEXT,
      pickup_date     DATE NOT NULL,
      transaction_id  TEXT NOT NULL,
      notes           TEXT,
      status          TEXT NOT NULL DEFAULT 'pending',
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Services table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS services (
      id              SERIAL PRIMARY KEY,
      name            TEXT NOT NULL,
      subtitle        TEXT NOT NULL DEFAULT '',
      description     TEXT NOT NULL DEFAULT '',
      price           INTEGER NOT NULL,
      duration        TEXT NOT NULL DEFAULT '2-3 Days',
      badge           TEXT,
      badge_color     TEXT,
      header_color    TEXT,
      icon            TEXT,
      icon_bg         TEXT,
      active          BOOLEAN NOT NULL DEFAULT TRUE,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Site settings table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS settings (
      key           TEXT PRIMARY KEY,
      value         TEXT NOT NULL,
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // FAQs table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS faqs (
      id            SERIAL PRIMARY KEY,
      question      TEXT NOT NULL,
      answer        TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Features table (Why Choose Us)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS features (
      id            SERIAL PRIMARY KEY,
      icon          TEXT NOT NULL,
      icon_color    TEXT NOT NULL,
      title         TEXT NOT NULL,
      description   TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Indexes
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_bookings_booking_id ON bookings(booking_id);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_bookings_email ON bookings(customer_email);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_bookings_phone ON bookings(customer_phone);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);`);

  // Seed default data
  await seedDefaultData();

  console.log('✅ PostgreSQL ready - Bikey Store');
  return pool;
}

async function seedDefaultData() {
  // Seed Services
  const servicesCount = await pool.query('SELECT COUNT(*) FROM services');
  if (parseInt(servicesCount.rows[0].count) === 0) {
    await pool.query(`
      INSERT INTO services (id, name, subtitle, description, price, duration, badge, badge_color, header_color, icon, icon_bg, active) VALUES
      (1, 'City to City Transfer', 'Within same state', 'Reliable two-wheeler transport between cities in the same state. GPS tracked, fully insured.', 1999, '2–3 Days', 'Popular', 'bg-red-100 text-red-700', 'bg-gradient-to-r from-red-500 to-orange-500', 'fa-motorcycle', 'bg-red-50 text-red-500', true),
      (2, 'Interstate Transport', 'Pan India Delivery', 'Move your bike anywhere in India. Safe loading, padded transport, expert handling.', 3499, '4–7 Days', 'Best Value', 'bg-blue-100 text-blue-700', 'bg-gradient-to-r from-blue-500 to-cyan-400', 'fa-truck-fast', 'bg-blue-50 text-blue-500', true),
      (3, 'Express Delivery', 'Priority handling', 'Urgent relocation? Our express lane delivers your bike faster with priority handling.', 5999, '1–2 Days', 'Fastest', 'bg-yellow-100 text-yellow-700', 'bg-gradient-to-r from-yellow-500 to-amber-400', 'fa-bolt', 'bg-yellow-50 text-yellow-600', true),
      (4, 'Scooter Transport', 'Gearless two-wheelers', 'Special handling for scooters and mopeds. Activa, Dio, Jupiter, Scooty — all covered.', 1499, '2–4 Days', '', '', 'bg-gradient-to-r from-green-500 to-teal-400', 'fa-bicycle', 'bg-green-50 text-green-600', true),
      (5, 'Luxury Bike Transport', 'Premium bikes only', 'White-glove service for Royal Enfield, KTM, Harley Davidson, Ducati and other premium bikes.', 7999, '3–5 Days', 'Premium', 'bg-purple-100 text-purple-700', 'bg-gradient-to-r from-purple-600 to-pink-500', 'fa-star', 'bg-purple-50 text-purple-600', true),
      (6, 'Relocation Package', 'Complete home shift', 'Moving cities? Bundle your two-wheeler transport with our household relocation partners.', 2999, '5–8 Days', 'Bundle Deal', 'bg-teal-100 text-teal-700', 'bg-gradient-to-r from-teal-500 to-cyan-600', 'fa-house-chimney-crack', 'bg-teal-50 text-teal-600', true);
    `);
  }

  // Seed Settings
  const settingsCount = await pool.query(`SELECT COUNT(*) FROM settings WHERE key = 'company_name'`);
  if (parseInt(settingsCount.rows[0].count) === 0) {
    await pool.query(`
      INSERT INTO settings (key, value) VALUES
      ('company_name', 'Bikey Store'),
      ('tagline', '🏍️ India''s Most Trusted Two-Wheeler Transport'),
      ('hero_title', 'Transport Your Bike,\\nSafe & On Time'),
      ('hero_subtitle', 'Professional two-wheeler transport services across India. Fully insured, door-to-door pickup & delivery.'),
      ('why_title', 'Why Choose Bikey Store?'),
      ('phone', '+91 94555 93768'),
      ('whatsapp', '919455593768'),
      ('email', 'rashidsohaib10232@gmail.com'),
      ('footer_copy', '© 2024 Bikey Store. All rights reserved.'),
      ('upi_id', 'bikeystore@upi'),
      ('admin_user', 'admin'),
      ('admin_pass', 'bikey123'),
      ('notification_whatsapp', '919455593768'),
      ('notification_email', 'rashidsohaib10232@gmail.com');
    `);
  }

  // Seed FAQs
  const faqsCount = await pool.query('SELECT COUNT(*) FROM faqs');
  if (parseInt(faqsCount.rows[0].count) === 0) {
    await pool.query(`
      INSERT INTO faqs (question, answer, display_order) VALUES
      ('How do I book a transport?', 'Click "Book Now" on your desired service, fill in your bike and location details, pay ₹500 advance via UPI, and enter your Transaction ID in the form.', 1),
      ('Is my bike insured during transit?', 'Yes! All two-wheelers are covered under comprehensive transit insurance. In case of any damage, we handle the claim process for you.', 2),
      ('How long does the transport take?', 'Transit time depends on distance. City-to-city: 2–3 days, Interstate: 4–7 days, Express: 1–2 days. You''ll receive updates at each checkpoint.', 3),
      ('Will my bike be loaded in an open or closed truck?', 'We offer both open and closed carrier options. Luxury and premium bikes are always transported in closed carriers for extra safety.', 4),
      ('How do I track my bike?', 'After pickup confirmation, you''ll receive a tracking ID on WhatsApp. Use it on our Track Booking page or message us directly.', 5),
      ('What is the cancellation policy?', 'You may cancel up to 24 hours before pickup for a full refund of the advance. Within 24 hours, a 50% charge applies.', 6);
    `);
  }

  // Seed Features
  const featuresCount = await pool.query('SELECT COUNT(*) FROM features');
  if (parseInt(featuresCount.rows[0].count) === 0) {
    await pool.query(`
      INSERT INTO features (icon, icon_color, title, description, display_order) VALUES
      ('fa-shield-halved', 'text-green-500', '100% Insured', 'All transported bikes are covered under comprehensive transit insurance.', 1),
      ('fa-location-dot', 'text-red-500', 'Live Tracking', 'Track your bike''s journey in real-time via WhatsApp updates.', 2),
      ('fa-headset', 'text-blue-500', '24/7 Support', 'Our team is available round the clock to answer your queries.', 3);
    `);
  }
}

function getPool() {
  if (!pool) throw new Error('Database not initialized. Call initDB() first.');
  return pool;
}

// ── BOOKINGS ───────────────────────────────────────────────────────────────────
async function createBooking(data) {
  const { rows } = await getPool().query(
    `INSERT INTO bookings 
     (booking_id, customer_name, customer_phone, customer_email, service_name, service_id, price, 
      pickup_city, drop_city, bike_brand, bike_model, pickup_date, transaction_id, notes, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     RETURNING *`,
    [
      data.booking_id, data.customer_name, data.customer_phone, data.customer_email,
      data.service_name, data.service_id, data.price, data.pickup_city, data.drop_city,
      data.bike_brand, data.bike_model, data.pickup_date, data.transaction_id, data.notes, 'pending'
    ]
  );
  return rows[0];
}

async function getAllBookings() {
  const { rows } = await getPool().query(`SELECT * FROM bookings ORDER BY id DESC`);
  return rows;
}

async function getBookingByEmailAndTxn(email, transaction_id) {
  const { rows } = await getPool().query(
    `SELECT * FROM bookings WHERE customer_email = $1 AND transaction_id = $2`,
    [email, transaction_id]
  );
  return rows[0] || null;
}

async function getBookingById(booking_id) {
  const { rows } = await getPool().query(
    `SELECT * FROM bookings WHERE booking_id = $1`,
    [booking_id]
  );
  return rows[0] || null;
}

async function updateBookingStatus(booking_id, status) {
  const { rows } = await getPool().query(
    `UPDATE bookings SET status = $1 WHERE booking_id = $2 RETURNING *`,
    [status, booking_id]
  );
  return rows[0] || null;
}

async function deleteBooking(booking_id) {
  await getPool().query(`DELETE FROM bookings WHERE booking_id = $1`, [booking_id]);
}

async function getBookingStats() {
  const { rows } = await getPool().query(`
    SELECT
      COUNT(*)::int AS total_bookings,
      COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0)::int AS pending,
      COALESCE(SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END), 0)::int AS confirmed,
      COALESCE(SUM(CASE WHEN status = 'intransit' THEN 1 ELSE 0 END), 0)::int AS intransit,
      COALESCE(SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END), 0)::int AS delivered,
      COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0)::int AS cancelled,
      COALESCE(SUM(CASE WHEN status != 'cancelled' THEN price ELSE 0 END), 0)::bigint AS total_revenue
    FROM bookings
  `);
  return rows[0];
}

// ── SERVICES ───────────────────────────────────────────────────────────────────
async function getAllServices(activeOnly = true) {
  const query = activeOnly ? `SELECT * FROM services WHERE active = true ORDER BY id` : `SELECT * FROM services ORDER BY id`;
  const { rows } = await getPool().query(query);
  return rows;
}

async function getServiceById(id) {
  const { rows } = await getPool().query(`SELECT * FROM services WHERE id = $1`, [id]);
  return rows[0] || null;
}

async function createService(data) {
  const { rows } = await getPool().query(
    `INSERT INTO services (name, subtitle, description, price, duration, badge, badge_color, header_color, icon, icon_bg, active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
    [data.name, data.subtitle, data.description, data.price, data.duration, data.badge, data.badge_color, data.header_color, data.icon, data.icon_bg, data.active]
  );
  return rows[0];
}

async function updateService(id, data) {
  const { rows } = await getPool().query(
    `UPDATE services SET name=$1, subtitle=$2, description=$3, price=$4, duration=$5, badge=$6, badge_color=$7, header_color=$8, icon=$9, icon_bg=$10, active=$11 WHERE id=$12 RETURNING *`,
    [data.name, data.subtitle, data.description, data.price, data.duration, data.badge, data.badge_color, data.header_color, data.icon, data.icon_bg, data.active, id]
  );
  return rows[0];
}

async function deleteService(id) {
  await getPool().query(`DELETE FROM services WHERE id = $1`, [id]);
}

// ── SETTINGS ───────────────────────────────────────────────────────────────────
async function getSetting(key) {
  const { rows } = await getPool().query(`SELECT value FROM settings WHERE key = $1`, [key]);
  return rows[0] ? rows[0].value : null;
}

async function getAllSettings() {
  const { rows } = await getPool().query(`SELECT key, value FROM settings`);
  const settings = {};
  rows.forEach(row => { settings[row.key] = row.value; });
  return settings;
}

async function updateSetting(key, value) {
  await getPool().query(
    `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, NOW())
     ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = NOW()`,
    [key, value]
  );
}

async function updateMultipleSettings(settings) {
  for (const [key, value] of Object.entries(settings)) {
    await updateSetting(key, value);
  }
}

// ── FAQS ───────────────────────────────────────────────────────────────────────
async function getAllFaqs() {
  const { rows } = await getPool().query(`SELECT * FROM faqs ORDER BY display_order ASC, id ASC`);
  return rows;
}

async function createFaq(question, answer) {
  const { rows } = await getPool().query(
    `INSERT INTO faqs (question, answer, display_order) VALUES ($1, $2, (SELECT COALESCE(MAX(display_order),0)+1 FROM faqs)) RETURNING *`,
    [question, answer]
  );
  return rows[0];
}

async function updateFaq(id, question, answer) {
  await getPool().query(`UPDATE faqs SET question = $1, answer = $2 WHERE id = $3`, [question, answer, id]);
}

async function deleteFaq(id) {
  await getPool().query(`DELETE FROM faqs WHERE id = $1`, [id]);
}

// ── FEATURES ───────────────────────────────────────────────────────────────────
async function getAllFeatures() {
  const { rows } = await getPool().query(`SELECT * FROM features ORDER BY display_order ASC, id ASC`);
  return rows;
}

async function createFeature(icon, icon_color, title, description) {
  const { rows } = await getPool().query(
    `INSERT INTO features (icon, icon_color, title, description, display_order) VALUES ($1, $2, $3, $4, (SELECT COALESCE(MAX(display_order),0)+1 FROM features)) RETURNING *`,
    [icon, icon_color, title, description]
  );
  return rows[0];
}

async function updateFeature(id, icon, icon_color, title, description) {
  await getPool().query(
    `UPDATE features SET icon = $1, icon_color = $2, title = $3, description = $4 WHERE id = $5`,
    [icon, icon_color, title, description, id]
  );
}

async function deleteFeature(id) {
  await getPool().query(`DELETE FROM features WHERE id = $1`, [id]);
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

process.once('SIGTERM', () => { closePool().catch(() => {}); });
process.once('SIGINT', () => { closePool().catch(() => {}); });

module.exports = {
  initDB,
  // Bookings
  createBooking, getAllBookings, getBookingByEmailAndTxn, getBookingById,
  updateBookingStatus, deleteBooking, getBookingStats,
  // Services
  getAllServices, getServiceById, createService, updateService, deleteService,
  // Settings
  getSetting, getAllSettings, updateSetting, updateMultipleSettings,
  // FAQs
  getAllFaqs, createFaq, updateFaq, deleteFaq,
  // Features
  getAllFeatures, createFeature, updateFeature, deleteFeature,
  closePool,
};