const express = require('express');
const db = require('../db');
const { authenticate, requireRole } = require('../auth');

const router = express.Router();

const CATEGORIES = ['Wedding', 'Birthday', 'Seminar', 'Conference', 'Concert', 'Other'];

function todayISO() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function activeBookings(eventId) {
  return db.bookings.filter((b) => b.eventId === eventId && b.status !== 'Cancelled').length;
}

function present(e) {
  const booked = activeBookings(e.id);
  const organizer = db.users.find((u) => u.id === e.organizerId);
  return {
    id: e.id,
    name: e.name,
    category: e.category,
    date: e.date,
    location: e.location,
    icon: e.icon,
    description: e.description,
    capacity: e.capacity,
    packages: e.packages,
    organizerId: e.organizerId,
    organizerName: organizer ? organizer.name : 'EventEase Team',
    booked,
    seatsLeft: Math.max(0, e.capacity - booked),
    isPast: e.date < todayISO(),
  };
}

function validateEvent(body) {
  const name = String(body.name || '').trim();
  const location = String(body.location || '').trim();
  const description = String(body.description || '').trim();
  const icon = String(body.icon || '🎉').trim().slice(0, 8) || '🎉';
  const category = CATEGORIES.includes(body.category) ? body.category : 'Other';
  const date = String(body.date || '').trim();
  const capacity = Number(body.capacity);

  if (name.length < 3 || name.length > 80) return { error: 'Event name must be 3-80 characters.' };
  if (location.length < 2 || location.length > 80) return { error: 'Please enter the event location.' };
  if (description.length > 600) return { error: 'Description can be at most 600 characters.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { error: 'Please choose a valid date.' };
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100000) return { error: 'Capacity must be a whole number between 1 and 100000.' };

  if (!Array.isArray(body.packages) || body.packages.length < 1 || body.packages.length > 5) {
    return { error: 'Add between 1 and 5 packages.' };
  }
  const packages = [];
  for (const p of body.packages) {
    const pname = String((p && p.name) || '').trim();
    const price = Number(p && p.price);
    if (pname.length < 1 || pname.length > 30) return { error: 'Each package needs a name (max 30 characters).' };
    if (!Number.isFinite(price) || price <= 0 || price > 100000000) return { error: 'Each package needs a valid price greater than 0.' };
    packages.push({ name: pname, price: Math.round(price) });
  }
  return { value: { name, location, description, icon, category, date, capacity, packages } };
}

function canManage(user, event) {
  return user.role === 'admin' || (user.role === 'organizer' && event.organizerId === user.id);
}

router.get('/', (req, res) => {
  const list = db.events.map(present).sort((a, b) => a.date.localeCompare(b.date));
  res.json({ events: list, categories: CATEGORIES });
});

router.get('/:id', (req, res) => {
  const event = db.events.find((e) => e.id === Number(req.params.id));
  if (!event) return res.status(404).json({ error: 'Event not found.' });
  res.json({ event: present(event) });
});

router.post('/', authenticate, requireRole('admin', 'organizer'), (req, res) => {
  const { value, error } = validateEvent(req.body);
  if (error) return res.status(400).json({ error });
  const event = { id: db.nextId('events'), ...value, organizerId: req.user.id, createdAt: db.now() };
  db.events.push(event);
  db.save();
  res.status(201).json({ event: present(event) });
});

router.put('/:id', authenticate, requireRole('admin', 'organizer'), (req, res) => {
  const event = db.events.find((e) => e.id === Number(req.params.id));
  if (!event) return res.status(404).json({ error: 'Event not found.' });
  if (!canManage(req.user, event)) return res.status(403).json({ error: 'You can only edit your own events.' });
  const { value, error } = validateEvent(req.body);
  if (error) return res.status(400).json({ error });
  if (value.capacity < activeBookings(event.id)) {
    return res.status(400).json({ error: `Capacity cannot be lower than the ${activeBookings(event.id)} bookings already made.` });
  }
  Object.assign(event, value);
  // Keep booking snapshots in sync with the event details.
  for (const b of db.bookings) {
    if (b.eventId === event.id) {
      b.eventName = event.name;
      b.eventDate = event.date;
      b.eventLocation = event.location;
    }
  }
  db.save();
  res.json({ event: present(event) });
});

router.delete('/:id', authenticate, requireRole('admin', 'organizer'), (req, res) => {
  const event = db.events.find((e) => e.id === Number(req.params.id));
  if (!event) return res.status(404).json({ error: 'Event not found.' });
  if (!canManage(req.user, event)) return res.status(403).json({ error: 'You can only delete your own events.' });
  // Cancel the event's bookings (paid ones are flagged for refund) so customers see what happened.
  for (const b of db.bookings) {
    if (b.eventId === event.id && b.status !== 'Cancelled') {
      b.status = 'Cancelled';
      if (b.paymentStatus === 'Paid') b.paymentStatus = 'Refund Due';
      b.note = 'Event was removed by the organizer.';
    }
  }
  db.events = db.events.filter((e) => e.id !== event.id);
  db.save();
  res.json({ ok: true });
});

module.exports = router;
