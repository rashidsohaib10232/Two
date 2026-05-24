// server.js - Bikey Store Express Application
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const rateLimit = require('express-rate-limit');
const nodemailer = require('nodemailer');
const dbModule = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('trust proxy', 1);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

const bookingLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 50,
  message: { error: 'Too many bookings. Please try again after an hour.' },
});

// Helper functions
function sanitize(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/<[^>]*>/g, '').trim();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone) {
  return /^[0-9]{10}$/.test(phone);
}

function isValidTransactionId(txn) {
  return /^[A-Za-z0-9]{8,30}$/.test(txn);
}

// ─── WHATSAPP NOTIFICATION ─────────────────────────────────────────────────────
async function sendWhatsAppNotification(booking, settings) {
  const whatsappNumber = settings.notification_whatsapp || '919455593768';
  const message = `🆕 *NEW BOOKING RECEIVED!*
  
📋 *Booking ID:* ${booking.booking_id}
👤 *Customer:* ${booking.customer_name}
📞 *Phone:* ${booking.customer_phone}
📧 *Email:* ${booking.customer_email}

🏍️ *Service:* ${booking.service_name}
💰 *Amount:* ₹${booking.price}

📍 *Pickup:* ${booking.pickup_city}
📍 *Drop:* ${booking.drop_city}
🚲 *Bike:* ${booking.bike_brand} ${booking.bike_model || ''}
📅 *Pickup Date:* ${booking.pickup_date}
💳 *Txn ID:* ${booking.transaction_id}

📝 *Notes:* ${booking.notes || 'N/A'}

🔗 *Admin Panel:* http://localhost:${PORT}/admin.html
`;

  console.log('\n📱 ===== WHATSAPP NOTIFICATION =====');
  console.log(`  To: +${whatsappNumber}`);
  console.log(`  Message: ${message.substring(0, 200)}...`);
  console.log('===================================\n');
  
  // For actual WhatsApp API, uncomment:
  // const apiUrl = `https://api.callmebot.com/whatsapp.php?phone=${whatsappNumber}&text=${encodeURIComponent(message)}&apikey=YOUR_API_KEY`;
  // await axios.get(apiUrl);
}

// ─── EMAIL NOTIFICATION ───────────────────────────────────────────────────────
async function sendEmailNotification(booking, settings) {
  const adminEmail = settings.notification_email || 'rashidsohaib10232@gmail.com';
  
  const mailOptions = {
    from: `"Bikey Store" <noreply@bikeystore.com>`,
    to: adminEmail,
    subject: `🆕 New Booking Received - ${booking.booking_id}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #E63946;">🆕 New Booking Alert!</h2>
        <div style="background: #f5f5f5; padding: 15px; border-radius: 10px;">
          <h3>Booking Details:</h3>
          <p><strong>Booking ID:</strong> ${booking.booking_id}</p>
          <p><strong>Customer Name:</strong> ${booking.customer_name}</p>
          <p><strong>Phone:</strong> ${booking.customer_phone}</p>
          <p><strong>Email:</strong> ${booking.customer_email}</p>
          <hr/>
          <p><strong>Service:</strong> ${booking.service_name}</p>
          <p><strong>Amount:</strong> ₹${booking.price}</p>
          <p><strong>Pickup City:</strong> ${booking.pickup_city}</p>
          <p><strong>Drop City:</strong> ${booking.drop_city}</p>
          <p><strong>Bike:</strong> ${booking.bike_brand} ${booking.bike_model || ''}</p>
          <p><strong>Pickup Date:</strong> ${booking.pickup_date}</p>
          <p><strong>Transaction ID:</strong> ${booking.transaction_id}</p>
          <p><strong>Notes:</strong> ${booking.notes || 'N/A'}</p>
        </div>
        <p style="margin-top: 20px;">
          <a href="http://localhost:${PORT}/admin.html" style="background: #E63946; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">View in Admin Panel</a>
        </p>
      </div>
    `,
  };

  console.log('\n📧 ===== EMAIL NOTIFICATION =====');
  console.log(`  To: ${adminEmail}`);
  console.log(`  Subject: New Booking - ${booking.booking_id}`);
  console.log('================================\n');
}

// ─── ADMIN AUTH ───────────────────────────────────────────────────────────────
async function adminAuth(req, res, next) {
  const token = req.headers['x-admin-auth'];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  
  const settings = await dbModule.getAllSettings();
  const adminUser = settings.admin_user || 'admin';
  const adminPass = settings.admin_pass || 'bikey123';
  
  const [user, pass] = Buffer.from(token, 'base64').toString().split(':');
  if (user === adminUser && pass === adminPass) {
    next();
  } else {
    res.status(403).json({ error: 'Forbidden' });
  }
}

// ─── API ROUTES ───────────────────────────────────────────────────────────────

// POST /api/bookings - Create new booking
app.post('/api/bookings', bookingLimiter, async (req, res) => {
  try {
    const { name, phone, email, service, serviceId, price, pickup, drop, bikeBrand, bikeModel, pickupDate, txnId, notes } = req.body;

    if (!name || !phone || !email || !service || !pickup || !drop || !bikeBrand || !pickupDate || !txnId) {
      return res.status(400).json({ error: 'All required fields must be filled.' });
    }
    if (!isValidPhone(phone)) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit phone number.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!isValidTransactionId(txnId)) {
      return res.status(400).json({ error: 'Transaction ID must be 8-30 alphanumeric characters.' });
    }

    const booking_id = 'BKY' + Date.now() + Math.floor(Math.random() * 1000);
    
    const booking = await dbModule.createBooking({
      booking_id,
      customer_name: name,
      customer_phone: phone,
      customer_email: email,
      service_name: service,
      service_id: serviceId,
      price: parseInt(price),
      pickup_city: pickup,
      drop_city: drop,
      bike_brand: bikeBrand,
      bike_model: bikeModel || '',
      pickup_date: pickupDate,
      transaction_id: txnId,
      notes: notes || '',
    });

    const settings = await dbModule.getAllSettings();
    await sendWhatsAppNotification(booking, settings);
    await sendEmailNotification(booking, settings);

    res.json({
      success: true,
      booking_id: booking.booking_id,
      message: 'Booking confirmed! You will receive updates shortly.',
    });
  } catch (err) {
    console.error(err);
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Duplicate booking. Please try again.' });
    }
    res.status(500).json({ error: 'Server error. Please try again.' });
  }
});

// GET /api/bookings/status - Check booking status
app.get('/api/bookings/status', async (req, res) => {
  const email = sanitize(req.query.email);
  const txn = sanitize(req.query.txn);

  if (!isValidEmail(email) || !isValidTransactionId(txn)) {
    return res.status(400).json({ error: 'Invalid email or transaction ID.' });
  }

  try {
    const booking = await dbModule.getBookingByEmailAndTxn(email, txn);
    if (!booking) {
      return res.status(404).json({ error: 'No booking found with that email and transaction ID.' });
    }

    res.json({
      status: booking.status,
      booking_id: booking.booking_id,
      service_name: booking.service_name,
      amount: booking.price,
      pickup_city: booking.pickup_city,
      drop_city: booking.drop_city,
      pickup_date: booking.pickup_date,
      created_at: booking.created_at,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error.' });
  }
});

// ─── ADMIN API ROUTES ─────────────────────────────────────────────────────────

// POST /api/admin/login
app.post('/api/admin/login', async (req, res) => {
  const { username, password } = req.body;
  const settings = await dbModule.getAllSettings();
  const adminUser = settings.admin_user || 'admin';
  const adminPass = settings.admin_pass || 'bikey123';
  
  if (username === adminUser && password === adminPass) {
    const token = Buffer.from(`${username}:${password}`).toString('base64');
    res.json({ success: true, token });
  } else {
    res.status(403).json({ error: 'Invalid credentials.' });
  }
});

// GET /api/admin/bookings
app.get('/api/admin/bookings', adminAuth, async (req, res) => {
  try {
    const bookings = await dbModule.getAllBookings();
    const stats = await dbModule.getBookingStats();
    res.json({ bookings, stats });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load bookings.' });
  }
});

// PUT /api/admin/bookings/:bookingId/status
app.put('/api/admin/bookings/:bookingId/status', adminAuth, async (req, res) => {
  try {
    const { status } = req.body;
    const booking = await dbModule.updateBookingStatus(req.params.bookingId, status);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found.' });
    }
    res.json({ success: true, booking });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update status.' });
  }
});

// DELETE /api/admin/bookings/:bookingId
app.delete('/api/admin/bookings/:bookingId', adminAuth, async (req, res) => {
  try {
    await dbModule.deleteBooking(req.params.bookingId);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete booking.' });
  }
});

// GET /api/admin/services
app.get('/api/admin/services', adminAuth, async (req, res) => {
  try {
    const services = await dbModule.getAllServices(false);
    res.json({ services });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load services.' });
  }
});

// POST /api/admin/services
app.post('/api/admin/services', adminAuth, async (req, res) => {
  try {
    const service = await dbModule.createService(req.body);
    res.json({ success: true, service });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create service.' });
  }
});

// PUT /api/admin/services/:id
app.put('/api/admin/services/:id', adminAuth, async (req, res) => {
  try {
    const service = await dbModule.updateService(parseInt(req.params.id), req.body);
    res.json({ success: true, service });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update service.' });
  }
});

// DELETE /api/admin/services/:id
app.delete('/api/admin/services/:id', adminAuth, async (req, res) => {
  try {
    await dbModule.deleteService(parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete service.' });
  }
});

// GET /api/admin/settings
app.get('/api/admin/settings', adminAuth, async (req, res) => {
  try {
    const settings = await dbModule.getAllSettings();
    res.json({ settings });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

// POST /api/admin/settings
app.post('/api/admin/settings', adminAuth, async (req, res) => {
  try {
    await dbModule.updateMultipleSettings(req.body);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save settings.' });
  }
});

// GET /api/admin/faqs
app.get('/api/admin/faqs', adminAuth, async (req, res) => {
  try {
    const faqs = await dbModule.getAllFaqs();
    res.json({ faqs });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load FAQs.' });
  }
});

// POST /api/admin/faqs
app.post('/api/admin/faqs', adminAuth, async (req, res) => {
  try {
    const { question, answer } = req.body;
    const faq = await dbModule.createFaq(question, answer);
    res.json({ success: true, faq });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create FAQ.' });
  }
});

// PUT /api/admin/faqs/:id
app.put('/api/admin/faqs/:id', adminAuth, async (req, res) => {
  try {
    const { question, answer } = req.body;
    await dbModule.updateFaq(parseInt(req.params.id), question, answer);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update FAQ.' });
  }
});

// DELETE /api/admin/faqs/:id
app.delete('/api/admin/faqs/:id', adminAuth, async (req, res) => {
  try {
    await dbModule.deleteFaq(parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete FAQ.' });
  }
});

// GET /api/admin/features
app.get('/api/admin/features', adminAuth, async (req, res) => {
  try {
    const features = await dbModule.getAllFeatures();
    res.json({ features });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load features.' });
  }
});

// POST /api/admin/features
app.post('/api/admin/features', adminAuth, async (req, res) => {
  try {
    const { icon, icon_color, title, description } = req.body;
    const feature = await dbModule.createFeature(icon, icon_color, title, description);
    res.json({ success: true, feature });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create feature.' });
  }
});

// PUT /api/admin/features/:id
app.put('/api/admin/features/:id', adminAuth, async (req, res) => {
  try {
    const { icon, icon_color, title, description } = req.body;
    await dbModule.updateFeature(parseInt(req.params.id), icon, icon_color, title, description);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update feature.' });
  }
});

// DELETE /api/admin/features/:id
app.delete('/api/admin/features/:id', adminAuth, async (req, res) => {
  try {
    await dbModule.deleteFeature(parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete feature.' });
  }
});

// GET /api/public/settings
app.get('/api/public/settings', async (req, res) => {
  try {
    const settings = await dbModule.getAllSettings();
    const publicSettings = {
      company_name: settings.company_name,
      tagline: settings.tagline,
      hero_title: settings.hero_title,
      hero_subtitle: settings.hero_subtitle,
      why_title: settings.why_title,
      phone: settings.phone,
      whatsapp: settings.whatsapp,
      email: settings.email,
      footer_copy: settings.footer_copy,
      upi_id: settings.upi_id,
    };
    res.json(publicSettings);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

// GET /api/public/services
app.get('/api/public/services', async (req, res) => {
  try {
    const services = await dbModule.getAllServices(true);
    res.json({ services });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load services.' });
  }
});

// GET /api/public/faqs
app.get('/api/public/faqs', async (req, res) => {
  try {
    const faqs = await dbModule.getAllFaqs();
    res.json({ faqs });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load FAQs.' });
  }
});

// GET /api/public/features
app.get('/api/public/features', async (req, res) => {
  try {
    const features = await dbModule.getAllFeatures();
    res.json({ features });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load features.' });
  }
});

// Start server
dbModule.initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`\n🚀 Bikey Store running at http://localhost:${PORT}`);
    console.log(`📊 Admin panel: http://localhost:${PORT}/admin.html`);
    console.log(`🔍 Track booking: http://localhost:${PORT}/status.html`);
    console.log(`📱 WhatsApp Number: 919455593768`);
    console.log(`📧 Email: rashidsohaib10232@gmail.com\n`);
  });
}).catch(err => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});