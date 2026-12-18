const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { authenticate, requireRole } = require('../auth');

const router = express.Router();

const PAY_METHODS = ['JazzCash', 'EasyPaisa', 'Bank Transfer', 'Cash on Event Day'];

function todayISO() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function present(b) {
  return {
    id: b.id,
    eventId: b.eventId,
    eventName: b.eventName,
    eventDate: b.eventDate,
    eventLocation: b.eventLocation,
    userName: b.userName,
    userEmail: b.userEmail,
    packageName: b.packageName,
    price: b.price,
    status: b.status,
    paymentStatus: b.paymentStatus,
    paymentMethod: b.paymentMethod,
    paymentRef: b.paymentRef,
    paidAt: b.paidAt,
    note: b.note || '',
    createdAt: b.createdAt,
  };
}

// Create a booking (customers only)
router.post('/', authenticate, requireRole('user'), (req, res) => {
  const event = db.events.find((e) => e.id === Number(req.body.eventId));
  if (!event) return res.status(404).json({ error: 'Event not found.' });
  if (event.date < todayISO()) return res.status(400).json({ error: 'This event has already taken place.' });

  const pkg = event.packages[Number(req.body.packageIndex) || 0];
  if (!pkg) return res.status(400).json({ error: 'Please choose a valid package.' });

  const active = db.bookings.filter((b) => b.eventId === event.id && b.status !== 'Cancelled');
  if (active.some((b) => b.userId === req.user.id)) {
    return res.status(409).json({ error: 'You have already booked this event.' });
  }
  if (active.length >= event.capacity) return res.status(409).json({ error: 'Sorry, this event is sold out.' });

  const booking = {
    id: db.nextId('bookings'),
    eventId: event.id,
    eventName: event.name,
    eventDate: event.date,
    eventLocation: event.location,
    userId: req.user.id,
    userName: req.user.name,
    userEmail: req.user.email,
    packageName: pkg.name,
    price: pkg.price,
    status: 'Pending',
    paymentStatus: 'Unpaid',
    paymentMethod: null,
    paymentRef: null,
    paidAt: null,
    createdAt: db.now(),
  };
  db.bookings.push(booking);
  db.save();
  res.status(201).json({ booking: present(booking) });
});

// My bookings (customer)
router.get('/mine', authenticate, (req, res) => {
  const list = db.bookings
    .filter((b) => b.userId === req.user.id)
    .sort((a, b) => b.id - a.id)
    .map(present);
  res.json({ bookings: list });
});

// All bookings (admin) or bookings for my events (organizer)
router.get('/', authenticate, requireRole('admin', 'organizer'), (req, res) => {
  let list = db.bookings;
  if (req.user.role === 'organizer') {
    const mine = new Set(db.events.filter((e) => e.organizerId === req.user.id).map((e) => e.id));
    list = list.filter((b) => mine.has(b.eventId));
  }
  res.json({ bookings: [...list].sort((a, b) => b.id - a.id).map(present) });
});

// Customer cancels own booking
router.patch('/:id/cancel', authenticate, requireRole('user'), (req, res) => {
  const b = db.bookings.find((x) => x.id === Number(req.params.id) && x.userId === req.user.id);
  if (!b) return res.status(404).json({ error: 'Booking not found.' });
  if (b.status === 'Cancelled') return res.status(400).json({ error: 'This booking is already cancelled.' });
  b.status = 'Cancelled';
  if (b.paymentStatus === 'Paid') b.paymentStatus = 'Refund Due';
  db.save();
  res.json({ booking: present(b) });
});

// Customer pays (demo payment: only the method and a reference are stored, never card numbers)
router.post('/:id/pay', authenticate, requireRole('user'), (req, res) => {
  const b = db.bookings.find((x) => x.id === Number(req.params.id) && x.userId === req.user.id);
  if (!b) return res.status(404).json({ error: 'Booking not found.' });
  if (b.status === 'Cancelled') return res.status(400).json({ error: 'Cancelled bookings cannot be paid.' });
  if (b.paymentStatus === 'Paid') return res.status(400).json({ error: 'This booking is already paid.' });
  const method = String(req.body.method || '');
  if (!PAY_METHODS.includes(method)) return res.status(400).json({ error: 'Please choose a payment method.' });

  b.paymentMethod = method;
  b.paymentStatus = method === 'Cash on Event Day' ? 'Pay Later' : 'Paid';
  b.paymentRef = 'EE-' + crypto.randomBytes(4).toString('hex').toUpperCase();
  b.paidAt = b.paymentStatus === 'Paid' ? db.now() : null;
  db.save();
  res.json({ booking: present(b) });
});

// Admin / organizer confirms or cancels a booking
router.patch('/:id/status', authenticate, requireRole('admin', 'organizer'), (req, res) => {
  const b = db.bookings.find((x) => x.id === Number(req.params.id));
  if (!b) return res.status(404).json({ error: 'Booking not found.' });
  if (req.user.role === 'organizer') {
    const event = db.events.find((e) => e.id === b.eventId);
    if (!event || event.organizerId !== req.user.id) {
      return res.status(403).json({ error: 'You can only manage bookings of your own events.' });
    }
  }
  const status = req.body.status;
  if (!['Confirmed', 'Cancelled'].includes(status)) return res.status(400).json({ error: 'Invalid status.' });
  if (b.status === 'Cancelled') return res.status(400).json({ error: 'Cancelled bookings cannot be changed.' });
  b.status = status;
  if (status === 'Cancelled' && b.paymentStatus === 'Paid') b.paymentStatus = 'Refund Due';
  db.save();
  res.json({ booking: present(b) });
});

module.exports = router;
