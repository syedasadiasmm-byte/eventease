// ==================================
// EVENTEASE - FRONTEND (talks to the Node.js backend through /api)
// ==================================
(() => {
    'use strict';

    // ---------- Settings ----------
    // Opened through the Node server (http://localhost:3000)  -> same origin, no setup needed.
    // Opened through VS Code Live Server (port 5500) or file:// -> use the backend on port 3000.
    // To point at another backend, put  <script>window.EVENTEASE_API = "http://host:port";</script>  before script.js.
    const LIVE_SERVER_PORTS = ['5500', '5501', '5502', '5503', '5173', '8080'];
    const API_BASE =
        window.EVENTEASE_API !== undefined
            ? window.EVENTEASE_API
            : (location.protocol === 'file:' || LIVE_SERVER_PORTS.includes(location.port))
                ? 'http://localhost:3000'
                : '';

    const PAY_METHODS = ['JazzCash', 'EasyPaisa', 'Bank Transfer', 'Cash on Event Day'];
    const ICONS = ['🎉', '💍', '🎂', '🎓', '💼', '🎤', '🎨', '🎵', '🍽️', '🏆', '🎪', '🌙'];
    const ROLE_LABEL = { user: 'User', organizer: 'Organizer', admin: 'Admin' };

    // ---------- Helpers ----------
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

    const esc = (value) =>
        String(value ?? '').replace(/[&<>"']/g, (c) =>
            ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const money = (n) => 'Rs. ' + Number(n || 0).toLocaleString('en-PK');

    function fmtDate(iso) {
        if (!iso) return '';
        const [y, m, d] = iso.split('-').map(Number);
        return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    }

    function todayISO() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function storeGet(key) {
        try { return localStorage.getItem(key); } catch { return null; }
    }
    function storeSet(key, value) {
        try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch { /* ignore */ }
    }

    // ---------- State ----------
    const state = {
        token: storeGet('eventease_token'),
        user: null,
        events: [],
        categories: [],
        search: '',
        category: 'All',
        bookings: [],
        stats: null,
        users: [],
        tab: 'events',
        bookingFilter: 'All',
    };

    // ---------- API ----------
    async function api(path, { method = 'GET', body } = {}) {
        const headers = {};
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        if (state.token) headers.Authorization = 'Bearer ' + state.token;

        let res;
        try {
            res = await fetch(API_BASE + '/api' + path, {
                method,
                headers,
                body: body !== undefined ? JSON.stringify(body) : undefined,
            });
        } catch {
            throw new Error('Cannot reach the server. Please start the backend with "npm start" and try again.');
        }

        let data = null;
        try { data = await res.json(); } catch { /* no body */ }

        if (!res.ok) {
            if (res.status === 401 && state.token && !path.startsWith('/auth/login')) {
                clearSession();
                toast('Your session expired. Please login again.', 'error');
                renderHeader();
                loadDashboard();
            }
            throw new Error((data && data.error) || 'Request failed (' + res.status + ').');
        }
        return data;
    }

    function clearSession() {
        state.token = null;
        state.user = null;
        state.bookings = [];
        storeSet('eventease_token', null);
    }

    // ---------- Toast ----------
    function toast(message, type = 'success') {
        const el = document.createElement('div');
        el.className = 'toast ' + type;
        el.textContent = message;
        $('#toastWrap').appendChild(el);
        setTimeout(() => {
            el.classList.add('out');
            setTimeout(() => el.remove(), 300);
        }, 3800);
    }

    // ---------- Modal ----------
    const backdrop = $('#modalBackdrop');
    const modalBox = $('#modalBox');
    let resolveConfirm = null;

    function openModal(html, { wide = false } = {}) {
        modalBox.className = 'modal' + (wide ? ' wide' : '');
        modalBox.innerHTML = html;
        backdrop.classList.remove('hidden');
        document.body.classList.add('no-scroll');
        const first = $('input, select, textarea, button.primary', modalBox);
        if (first) setTimeout(() => first.focus(), 30);
    }

    function closeModal() {
        backdrop.classList.add('hidden');
        modalBox.innerHTML = '';
        document.body.classList.remove('no-scroll');
        if (resolveConfirm) {
            resolveConfirm(false);
            resolveConfirm = null;
        }
    }

    backdrop.addEventListener('mousedown', (e) => {
        if (e.target === backdrop) closeModal();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !backdrop.classList.contains('hidden')) closeModal();
    });

    function confirmDialog({ title, message, confirmText = 'Confirm', danger = false }) {
        return new Promise((resolve) => {
            resolveConfirm = resolve;
            openModal(`
                <h3>${esc(title)}</h3>
                <p class="muted">${esc(message)}</p>
                <div class="modal-actions">
                    <button class="btn-sm ghost" data-action="close-modal">Go back</button>
                    <button class="btn-sm ${danger ? 'danger' : 'primary'}" data-action="confirm-yes">${esc(confirmText)}</button>
                </div>
            `);
        });
    }

    function busy(button, on, text) {
        if (!button) return;
        if (on) {
            button.dataset.label = button.textContent;
            button.textContent = text || 'Please wait...';
            button.disabled = true;
        } else {
            button.textContent = button.dataset.label || button.textContent;
            button.disabled = false;
        }
    }

    // ---------- Header ----------
    function renderHeader() {
        const box = $('#headerActions');
        if (state.user) {
            box.innerHTML = `
                <span class="user-pill"><span class="avatar">${esc(state.user.name.charAt(0).toUpperCase())}</span>
                    <span class="user-name">${esc(state.user.name)}</span>
                    <em>${ROLE_LABEL[state.user.role]}</em></span>
                <button class="btn-sm ghost-light" data-action="logout">Logout</button>`;
            $('#navDashboard').classList.remove('hidden');
        } else {
            box.innerHTML = `
                <button class="btn-sm ghost-light" data-action="open-auth" data-mode="login">Login</button>
                <button class="btn-sm gold" data-action="open-auth" data-mode="register">Register</button>`;
            $('#navDashboard').classList.add('hidden');
        }
    }

    $('#menuBtn').addEventListener('click', () => {
        const open = $('#siteHeader').classList.toggle('menu-open');
        $('#menuBtn').setAttribute('aria-expanded', String(open));
    });

    // ---------- Auth ----------
    function openAuth(mode = 'login', note = '') {
        const isLogin = mode === 'login';
        openModal(`
            <button class="modal-x" data-action="close-modal" aria-label="Close">×</button>
            <div class="auth-tabs">
                <button class="${isLogin ? 'on' : ''}" data-action="open-auth" data-mode="login">Login</button>
                <button class="${!isLogin ? 'on' : ''}" data-action="open-auth" data-mode="register">Register</button>
            </div>
            ${note ? `<p class="note">${esc(note)}</p>` : ''}
            ${isLogin ? `
            <form id="loginForm" novalidate>
                <label>Email<input type="email" id="loginEmail" placeholder="you@example.com" autocomplete="email" required></label>
                <label>Password<input type="password" id="loginPassword" placeholder="Your password" autocomplete="current-password" required></label>
                <p class="form-error" id="authError"></p>
                <button type="submit" class="btn-sm primary block">Login</button>
                <p class="hint">Admin and organizer accounts also login here.</p>
            </form>` : `
            <form id="registerForm" novalidate>
                <label>Full name<input type="text" id="regName" placeholder="Enter full name" autocomplete="name" required></label>
                <label>Email<input type="email" id="regEmail" placeholder="you@example.com" autocomplete="email" required></label>
                <label>Phone number<input type="tel" id="regPhone" placeholder="0300-1234567" autocomplete="tel" required></label>
                <label>Password<input type="password" id="regPassword" placeholder="At least 6 characters" autocomplete="new-password" minlength="6" required></label>
                <p class="form-error" id="authError"></p>
                <button type="submit" class="btn-sm primary block">Create Account</button>
            </form>`}
        `);

        const form = $(isLogin ? '#loginForm' : '#registerForm');
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const errBox = $('#authError');
            errBox.textContent = '';
            const btn = $('button[type=submit]', form);

            let payload;
            if (isLogin) {
                payload = { email: $('#loginEmail').value.trim(), password: $('#loginPassword').value };
                if (!payload.email || !payload.password) { errBox.textContent = 'Please enter your email and password.'; return; }
            } else {
                payload = {
                    name: $('#regName').value.trim(),
                    email: $('#regEmail').value.trim(),
                    phone: $('#regPhone').value.trim(),
                    password: $('#regPassword').value,
                };
                if (!payload.name || !payload.email || !payload.phone || !payload.password) { errBox.textContent = 'Please fill in all fields.'; return; }
                if (payload.password.length < 6) { errBox.textContent = 'Password must be at least 6 characters.'; return; }
            }

            busy(btn, true);
            try {
                const data = await api(isLogin ? '/auth/login' : '/auth/register', { method: 'POST', body: payload });
                state.token = data.token;
                state.user = data.user;
                storeSet('eventease_token', data.token);
                closeModal();
                toast(isLogin ? `Welcome back, ${data.user.name}!` : 'Registration successful. Welcome to EventEase!');
                renderHeader();
                renderEvents();
                state.tab = 'events';
                await loadDashboard({ scroll: true });
            } catch (err) {
                errBox.textContent = err.message;
                busy(btn, false);
            }
        });
    }

    function logout() {
        clearSession();
        renderHeader();
        renderEvents();
        loadDashboard();
        toast('You have logged out successfully.', 'info');
        location.hash = '#home';
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // ---------- Events ----------
    async function loadEvents() {
        try {
            const data = await api('/events');
            state.events = data.events;
            state.categories = data.categories;
            renderChips();
            renderEvents();
            renderHeroStats();
        } catch (err) {
            $('#eventContainer').innerHTML = `<div class="empty error-box">${esc(err.message)}</div>`;
        }
    }

    function renderHeroStats() {
        const upcoming = state.events.filter((e) => !e.isPast);
        $('#statEvents').textContent = upcoming.length;
        $('#statCities').textContent = new Set(state.events.map((e) => e.location.trim().toLowerCase())).size;
        $('#statSeats').textContent = upcoming.reduce((s, e) => s + e.seatsLeft, 0).toLocaleString('en-PK');
    }

    function renderChips() {
        const cats = ['All', ...state.categories.filter((c) => state.events.some((e) => e.category === c))];
        $('#categoryChips').innerHTML = cats
            .map((c) => `<button class="chip ${state.category === c ? 'on' : ''}" data-action="category" data-cat="${esc(c)}">${esc(c)}</button>`)
            .join('');
    }

    function priceText(ev) {
        const prices = ev.packages.map((p) => p.price);
        const min = Math.min(...prices);
        const max = Math.max(...prices);
        return min === max ? money(min) : `${money(min)} - ${Number(max).toLocaleString('en-PK')}`;
    }

    function eventCard(ev) {
        const pct = Math.min(100, Math.round((ev.booked / ev.capacity) * 100));
        const soldOut = ev.seatsLeft === 0;
        const disabled = ev.isPast || soldOut;
        const label = ev.isPast ? 'Event Ended' : soldOut ? 'Sold Out' : 'Book Now';
        const select = ev.packages.length > 1 && !disabled ? `
            <select id="package-${ev.id}" aria-label="Choose package">
                ${ev.packages.map((p, i) => `<option value="${i}">${esc(p.name)} - ${money(p.price)}</option>`).join('')}
            </select>` : '';
        return `
        <article class="event-card ${ev.isPast ? 'is-past' : ''}">
            <div class="card-top">
                <span class="card-icon">${esc(ev.icon)}</span>
                <span class="cat-tag">${esc(ev.category)}</span>
            </div>
            <h3>${esc(ev.name)}</h3>
            <p class="meta">📅 ${esc(fmtDate(ev.date))}</p>
            <p class="meta">📍 ${esc(ev.location)}</p>
            ${ev.description ? `<p class="desc">${esc(ev.description)}</p>` : ''}
            <div class="seats">
                <div class="bar"><i style="width:${pct}%"></i></div>
                <small>${soldOut ? 'No seats left' : `${ev.seatsLeft} of ${ev.capacity} seats left`}</small>
            </div>
            <p class="price">${esc(priceText(ev))}</p>
            ${select}
            <button class="btn-sm primary block" data-action="book" data-id="${ev.id}" ${disabled ? 'disabled' : ''}>${label}</button>
        </article>`;
    }

    function renderEvents() {
        const q = state.search.trim().toLowerCase();
        const list = state.events.filter((e) => {
            const matchCat = state.category === 'All' || e.category === state.category;
            const matchText = !q || [e.name, e.location, e.category, e.description].some((t) => (t || '').toLowerCase().includes(q));
            return matchCat && matchText;
        });
        const box = $('#eventContainer');
        if (state.events.length === 0) {
            box.innerHTML = '<div class="empty">No events are available right now. Please check back soon.</div>';
        } else if (list.length === 0) {
            box.innerHTML = '<div class="empty">No events match your search.</div>';
        } else {
            box.innerHTML = list.map(eventCard).join('');
        }
    }

    $('#searchInput').addEventListener('input', (e) => {
        state.search = e.target.value;
        renderEvents();
    });

    // ---------- Booking ----------
    function startBooking(eventId) {
        const ev = state.events.find((e) => e.id === eventId);
        if (!ev) return;

        if (!state.user) {
            openAuth('login', 'Please login or register to book this event.');
            return;
        }
        if (state.user.role !== 'user') {
            toast('Only customer accounts can book events. You are logged in as ' + ROLE_LABEL[state.user.role] + '.', 'error');
            return;
        }

        const select = $('#package-' + eventId);
        const packageIndex = select ? Number(select.value) : 0;
        const pkg = ev.packages[packageIndex];

        openModal(`
            <button class="modal-x" data-action="close-modal" aria-label="Close">×</button>
            <h3>Confirm your booking</h3>
            <div class="summary">
                <div class="summary-icon">${esc(ev.icon)}</div>
                <div>
                    <strong>${esc(ev.name)}</strong>
                    <p>📅 ${esc(fmtDate(ev.date))}</p>
                    <p>📍 ${esc(ev.location)}</p>
                    <p>🎁 ${esc(pkg.name)} package</p>
                </div>
            </div>
            <div class="total"><span>Total</span><strong>${money(pkg.price)}</strong></div>
            <p class="hint">Your seat is reserved right away. You can pay now or later from your dashboard.</p>
            <div class="modal-actions">
                <button class="btn-sm ghost" data-action="close-modal">Cancel</button>
                <button class="btn-sm primary" data-action="confirm-booking" data-id="${ev.id}" data-pkg="${packageIndex}">Confirm Booking</button>
            </div>
        `);
    }

    async function confirmBooking(button) {
        busy(button, true, 'Booking...');
        try {
            await api('/bookings', { method: 'POST', body: { eventId: Number(button.dataset.id), packageIndex: Number(button.dataset.pkg) } });
            closeModal();
            toast('Booking successful! Status: Pending. You can pay from your dashboard.');
            await Promise.all([loadEvents(), loadDashboard({ scroll: true })]);
        } catch (err) {
            busy(button, false);
            toast(err.message, 'error');
            loadEvents();
        }
    }

    function openPayModal(bookingId) {
        const b = state.bookings.find((x) => x.id === bookingId);
        if (!b) return;
        openModal(`
            <button class="modal-x" data-action="close-modal" aria-label="Close">×</button>
            <h3>Payment</h3>
            <div class="summary">
                <div>
                    <strong>${esc(b.eventName)}</strong>
                    <p>${esc(b.packageName)} package</p>
                </div>
            </div>
            <div class="total"><span>Amount</span><strong>${money(b.price)}</strong></div>
            <form id="payForm">
                <div class="pay-options">
                    ${PAY_METHODS.map((m, i) => `
                        <label class="pay-option"><input type="radio" name="method" value="${esc(m)}" ${i === 0 ? 'checked' : ''}><span>${esc(m)}</span></label>`).join('')}
                </div>
                <p class="hint">Demo payment: no real money is charged and no card details are stored.</p>
                <div class="modal-actions">
                    <button type="button" class="btn-sm ghost" data-action="close-modal">Not now</button>
                    <button type="submit" class="btn-sm primary">Pay ${money(b.price)}</button>
                </div>
            </form>
        `);
        $('#payForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = $('button[type=submit]', e.target);
            const method = $('input[name=method]:checked', e.target).value;
            busy(btn, true, 'Processing...');
            try {
                const { booking } = await api(`/bookings/${bookingId}/pay`, { method: 'POST', body: { method } });
                closeModal();
                toast(booking.paymentStatus === 'Paid'
                    ? `Payment received! Reference: ${booking.paymentRef}`
                    : 'Saved. You will pay in cash on the event day.');
                await loadDashboard();
            } catch (err) {
                busy(btn, false);
                toast(err.message, 'error');
            }
        });
    }

    async function cancelMyBooking(id) {
        const ok = await confirmDialog({
            title: 'Cancel this booking?',
            message: 'Your seat will be released. If you already paid, the organizer will arrange your refund.',
            confirmText: 'Yes, cancel booking',
            danger: true,
        });
        if (!ok) return;
        try {
            await api(`/bookings/${id}/cancel`, { method: 'PATCH' });
            closeModal();
            toast('Booking cancelled.', 'info');
            await Promise.all([loadEvents(), loadDashboard()]);
        } catch (err) {
            toast(err.message, 'error');
        }
    }

    async function setBookingStatus(id, status) {
        if (status === 'Cancelled') {
            const ok = await confirmDialog({
                title: 'Cancel this booking?',
                message: 'The customer will see the booking as cancelled and the seat becomes available again.',
                confirmText: 'Cancel booking',
                danger: true,
            });
            if (!ok) return;
            closeModal();
        }
        try {
            await api(`/bookings/${id}/status`, { method: 'PATCH', body: { status } });
            toast('Booking ' + status.toLowerCase() + '.');
            await Promise.all([loadEvents(), loadDashboard()]);
        } catch (err) {
            toast(err.message, 'error');
        }
    }

    // ---------- Dashboard ----------
    const badge = (text, kind) => `<span class="badge ${kind}">${esc(text)}</span>`;
    const statusBadge = (s) => badge(s, 'st-' + s.toLowerCase());
    const payBadge = (s) => badge(s, 'pay-' + s.toLowerCase().replace(/\s+/g, '-'));

    async function loadDashboard({ scroll = false } = {}) {
        const box = $('#dashboardContent');
        if (!state.user) {
            box.innerHTML = `
                <p class="muted">Please login to view your dashboard.</p>
                <button class="btn-sm primary" data-action="open-auth" data-mode="login">Login</button>`;
            return;
        }
        if (scroll) $('#dashboard').scrollIntoView({ behavior: 'smooth' });
        if (!state.bookings.length && !state.stats) box.innerHTML = '<div class="loading">Loading your dashboard...</div>';

        try {
            if (state.user.role === 'user') {
                state.bookings = (await api('/bookings/mine')).bookings;
            } else {
                const [s, b] = await Promise.all([api('/admin/stats'), api('/bookings')]);
                state.stats = s.stats;
                state.bookings = b.bookings;
                if (state.user.role === 'admin') state.users = (await api('/admin/users')).users;
            }
            renderDashboard();
        } catch (err) {
            if (state.user) box.innerHTML = `<div class="empty error-box">${esc(err.message)}</div>`;
        }
    }

    function statCards(items) {
        return `<div class="stat-grid">${items.map(([label, value, hint]) => `
            <div class="stat"><span>${esc(label)}</span><strong>${esc(value)}</strong>${hint ? `<small>${esc(hint)}</small>` : ''}</div>`).join('')}</div>`;
    }

    function dashHead(title, sub) {
        return `
        <div class="dash-head">
            <div><h3>${esc(title)}</h3><p class="muted">${esc(sub)}</p></div>
            <button class="btn-sm ghost" data-action="logout">Logout</button>
        </div>`;
    }

    function renderDashboard() {
        const box = $('#dashboardContent');
        if (!state.user) return;
        const role = state.user.role;
        if (role === 'user') box.innerHTML = userDashboardHTML();
        else box.innerHTML = staffDashboardHTML(role);
    }

    // ----- Customer -----
    function userDashboardHTML() {
        const all = state.bookings;
        const live = all.filter((b) => b.status !== 'Cancelled');
        const paid = live.filter((b) => b.paymentStatus === 'Paid').reduce((s, b) => s + b.price, 0);
        const due = live.filter((b) => b.paymentStatus !== 'Paid').reduce((s, b) => s + b.price, 0);

        return `
        ${dashHead('Welcome, ' + state.user.name + '!', state.user.email)}
        ${statCards([
            ['Total bookings', all.length],
            ['Confirmed', all.filter((b) => b.status === 'Confirmed').length],
            ['Total paid', money(paid)],
            ['Amount due', money(due)],
        ])}
        <h4 class="sub-title">My Bookings</h4>
        ${all.length === 0
            ? `<div class="empty">You have no bookings yet. <a href="#events">Browse events</a> to make your first booking.</div>`
            : `<div class="booking-list">${all.map(myBookingCard).join('')}</div>`}`;
    }

    function myBookingCard(b) {
        const canPay = b.status !== 'Cancelled' && (b.paymentStatus === 'Unpaid' || b.paymentStatus === 'Pay Later');
        const canCancel = b.status !== 'Cancelled';
        return `
        <div class="booking-card ${b.status === 'Cancelled' ? 'dim' : ''}">
            <div class="booking-main">
                <h5>${esc(b.eventName)}</h5>
                <p>📅 ${esc(fmtDate(b.eventDate))} &nbsp; 📍 ${esc(b.eventLocation)}</p>
                <p>🎁 ${esc(b.packageName)} · <strong>${money(b.price)}</strong></p>
                <p class="badges">${statusBadge(b.status)} ${payBadge(b.paymentStatus)}
                    ${b.paymentMethod ? `<small>via ${esc(b.paymentMethod)}${b.paymentRef ? ' · Ref ' + esc(b.paymentRef) : ''}</small>` : ''}</p>
                ${b.note ? `<p class="note-line">${esc(b.note)}</p>` : ''}
            </div>
            <div class="booking-actions">
                ${canPay ? `<button class="btn-sm primary" data-action="pay" data-id="${b.id}">Pay Now</button>` : ''}
                ${canCancel ? `<button class="btn-sm ghost danger-text" data-action="cancel-booking" data-id="${b.id}">Cancel</button>` : ''}
            </div>
        </div>`;
    }

    // ----- Admin / Organizer -----
    function staffDashboardHTML(role) {
        const s = state.stats || {};
        const isAdmin = role === 'admin';
        const tabs = [['events', isAdmin ? 'All Events' : 'My Events'], ['bookings', 'Bookings']];
        if (isAdmin) tabs.push(['users', 'Users']);
        if (!tabs.some(([k]) => k === state.tab)) state.tab = 'events';

        const cards = isAdmin
            ? [['Total events', s.events], ['Customers', s.users], ['Bookings', s.bookings], ['Revenue', money(s.revenue)]]
            : [['My events', s.events], ['Bookings', s.bookings], ['Pending', s.pending], ['Revenue', money(s.revenue)]];

        return `
        ${dashHead(isAdmin ? 'Welcome, Admin!' : 'Welcome, Organizer!', state.user.email)}
        ${statCards(cards)}
        <div class="tabs">
            ${tabs.map(([k, label]) => `<button class="${state.tab === k ? 'on' : ''}" data-action="dash-tab" data-tab="${k}">${label}</button>`).join('')}
        </div>
        ${state.tab === 'events' ? eventsTabHTML(isAdmin) : ''}
        ${state.tab === 'bookings' ? bookingsTabHTML() : ''}
        ${state.tab === 'users' && isAdmin ? usersTabHTML() : ''}`;
    }

    function eventsTabHTML(isAdmin) {
        const list = isAdmin ? state.events : state.events.filter((e) => e.organizerId === state.user.id);
        return `
        <div class="tab-head">
            <h4 class="sub-title">${isAdmin ? 'Manage All Events' : 'Manage My Events'}</h4>
            <button class="btn-sm primary" data-action="new-event">+ Add Event</button>
        </div>
        ${list.length === 0 ? '<div class="empty">No events yet. Click "Add Event" to create your first one.</div>' : `
        <div class="table-wrap"><table>
            <thead><tr><th>Event</th><th>Date</th><th>Location</th><th>Seats</th><th>Price</th>${isAdmin ? '<th>Organizer</th>' : ''}<th>Actions</th></tr></thead>
            <tbody>${list.map((e) => `
                <tr>
                    <td data-label="Event"><strong>${esc(e.icon)} ${esc(e.name)}</strong><br><small class="muted">${esc(e.category)}</small></td>
                    <td data-label="Date">${esc(fmtDate(e.date))}${e.isPast ? ' <span class="badge st-cancelled">Ended</span>' : ''}</td>
                    <td data-label="Location">${esc(e.location)}</td>
                    <td data-label="Seats">${e.booked} / ${e.capacity}</td>
                    <td data-label="Price">${esc(priceText(e))}</td>
                    ${isAdmin ? `<td data-label="Organizer">${esc(e.organizerName)}</td>` : ''}
                    <td data-label="Actions" class="row-actions">
                        <button class="btn-sm ghost" data-action="edit-event" data-id="${e.id}">Edit</button>
                        <button class="btn-sm ghost danger-text" data-action="delete-event" data-id="${e.id}">Delete</button>
                    </td>
                </tr>`).join('')}</tbody>
        </table></div>`}`;
    }

    function bookingsTabHTML() {
        const f = state.bookingFilter;
        const list = state.bookings.filter((b) => f === 'All' || b.status === f);
        return `
        <div class="tab-head">
            <h4 class="sub-title">${state.user.role === 'admin' ? 'All Bookings' : 'Bookings for My Events'}</h4>
            <select id="bookingFilter" aria-label="Filter bookings">
                ${['All', 'Pending', 'Confirmed', 'Cancelled'].map((s) => `<option ${f === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
        </div>
        ${list.length === 0 ? '<div class="empty">No bookings to show.</div>' : `
        <div class="table-wrap"><table>
            <thead><tr><th>Customer</th><th>Event</th><th>Package</th><th>Amount</th><th>Status</th><th>Payment</th><th>Actions</th></tr></thead>
            <tbody>${list.map((b) => `
                <tr>
                    <td data-label="Customer"><strong>${esc(b.userName)}</strong><br><small class="muted">${esc(b.userEmail)}</small></td>
                    <td data-label="Event">${esc(b.eventName)}<br><small class="muted">${esc(fmtDate(b.eventDate))}</small></td>
                    <td data-label="Package">${esc(b.packageName)}</td>
                    <td data-label="Amount">${money(b.price)}</td>
                    <td data-label="Status">${statusBadge(b.status)}</td>
                    <td data-label="Payment">${payBadge(b.paymentStatus)}${b.paymentMethod ? `<br><small class="muted">${esc(b.paymentMethod)}</small>` : ''}</td>
                    <td data-label="Actions" class="row-actions">
                        ${b.status === 'Pending' ? `<button class="btn-sm primary" data-action="set-status" data-id="${b.id}" data-status="Confirmed">Confirm</button>` : ''}
                        ${b.status !== 'Cancelled' ? `<button class="btn-sm ghost danger-text" data-action="set-status" data-id="${b.id}" data-status="Cancelled">Cancel</button>` : '<span class="muted">-</span>'}
                    </td>
                </tr>`).join('')}</tbody>
        </table></div>`}`;
    }

    function usersTabHTML() {
        return `
        <div class="tab-head"><h4 class="sub-title">Registered Users</h4></div>
        <div class="table-wrap"><table>
            <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Bookings</th><th>Actions</th></tr></thead>
            <tbody>${state.users.map((u) => {
                const me = u.id === state.user.id;
                return `
                <tr>
                    <td data-label="Name"><strong>${esc(u.name)}</strong>${me ? ' <span class="badge st-confirmed">You</span>' : ''}</td>
                    <td data-label="Email">${esc(u.email)}</td>
                    <td data-label="Phone">${esc(u.phone || '-')}</td>
                    <td data-label="Role">
                        <select data-role-user="${u.id}" ${me ? 'disabled' : ''} aria-label="Role for ${esc(u.name)}">
                            ${['user', 'organizer', 'admin'].map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}
                        </select>
                    </td>
                    <td data-label="Bookings">${u.bookings}</td>
                    <td data-label="Actions" class="row-actions">
                        ${me ? '<span class="muted">-</span>' : `<button class="btn-sm ghost danger-text" data-action="delete-user" data-id="${u.id}">Delete</button>`}
                    </td>
                </tr>`;
            }).join('')}</tbody>
        </table></div>
        <p class="hint">Tip: change a user's role to <b>Organizer</b> to let them create and manage their own events.</p>`;
    }

    // ---------- Event form (admin / organizer) ----------
    function openEventForm(eventId = null) {
        const ev = eventId ? state.events.find((e) => e.id === eventId) : null;
        const pk = ev ? ev.packages : [{ name: 'Standard', price: '' }];
        const rows = [0, 1, 2].map((i) => pk[i] || { name: '', price: '' });
        const cats = state.categories.length ? state.categories : ['Other'];

        openModal(`
            <button class="modal-x" data-action="close-modal" aria-label="Close">×</button>
            <h3>${ev ? 'Edit Event' : 'Add New Event'}</h3>
            <form id="eventForm" novalidate>
                <label>Event name<input type="text" id="evName" maxlength="80" value="${esc(ev ? ev.name : '')}" placeholder="e.g. Wedding Event" required></label>
                <div class="grid-2">
                    <label>Category<select id="evCategory">${cats.map((c) => `<option ${ev && ev.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
                    <label>Date<input type="date" id="evDate" value="${esc(ev ? ev.date : '')}" ${ev ? '' : `min="${todayISO()}"`} required></label>
                </div>
                <div class="grid-2">
                    <label>Location<input type="text" id="evLocation" maxlength="80" value="${esc(ev ? ev.location : '')}" placeholder="e.g. Lahore" required></label>
                    <label>Total seats<input type="number" id="evCapacity" min="1" max="100000" value="${esc(ev ? ev.capacity : '')}" placeholder="e.g. 100" required></label>
                </div>
                <label>Icon
                    <div class="icon-pick">${ICONS.map((ic) => `<label><input type="radio" name="icon" value="${ic}" ${(ev ? ev.icon : '🎉') === ic ? 'checked' : ''}><span>${ic}</span></label>`).join('')}</div>
                </label>
                <label>Description<textarea id="evDescription" rows="3" maxlength="600" placeholder="Tell people what to expect...">${esc(ev ? ev.description : '')}</textarea></label>
                <div class="pkg-head">Packages <small>(1 to 3, leave unused rows empty)</small></div>
                ${rows.map((r, i) => `
                    <div class="grid-2 pkg-row">
                        <input type="text" class="pkgName" maxlength="30" placeholder="${['Basic', 'Standard', 'Premium'][i]}" value="${esc(r.name)}" aria-label="Package ${i + 1} name">
                        <input type="number" class="pkgPrice" min="1" placeholder="Price (Rs.)" value="${esc(r.price)}" aria-label="Package ${i + 1} price">
                    </div>`).join('')}
                <p class="form-error" id="evError"></p>
                <div class="modal-actions">
                    <button type="button" class="btn-sm ghost" data-action="close-modal">Cancel</button>
                    <button type="submit" class="btn-sm primary">${ev ? 'Save Changes' : 'Add Event'}</button>
                </div>
            </form>
        `, { wide: true });

        $('#eventForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const err = $('#evError');
            err.textContent = '';
            const packages = [];
            const names = $$('.pkgName');
            const prices = $$('.pkgPrice');
            for (let i = 0; i < names.length; i++) {
                const name = names[i].value.trim();
                const price = prices[i].value.trim();
                if (!name && !price) continue;
                if (!name || !price || Number(price) <= 0) { err.textContent = 'Each package needs both a name and a price above 0.'; return; }
                packages.push({ name, price: Number(price) });
            }
            if (packages.length === 0) { err.textContent = 'Please add at least one package with a price.'; return; }

            const body = {
                name: $('#evName').value.trim(),
                category: $('#evCategory').value,
                date: $('#evDate').value,
                location: $('#evLocation').value.trim(),
                capacity: Number($('#evCapacity').value),
                icon: ($('input[name=icon]:checked') || {}).value || '🎉',
                description: $('#evDescription').value.trim(),
                packages,
            };
            if (!body.name || !body.date || !body.location || !body.capacity) { err.textContent = 'Please fill in all required fields.'; return; }

            const btn = $('button[type=submit]', e.target);
            busy(btn, true, 'Saving...');
            try {
                await api(ev ? `/events/${ev.id}` : '/events', { method: ev ? 'PUT' : 'POST', body });
                closeModal();
                toast(ev ? 'Event updated.' : 'New event added successfully!');
                await Promise.all([loadEvents(), loadDashboard()]);
            } catch (ex) {
                err.textContent = ex.message;
                busy(btn, false);
            }
        });
    }

    async function deleteEvent(id) {
        const ev = state.events.find((e) => e.id === id);
        if (!ev) return;
        const ok = await confirmDialog({
            title: 'Delete "' + ev.name + '"?',
            message: ev.booked > 0
                ? `${ev.booked} booking(s) will be cancelled (paid ones are marked for refund). This cannot be undone.`
                : 'This event will be removed permanently.',
            confirmText: 'Delete event',
            danger: true,
        });
        if (!ok) return;
        closeModal();
        try {
            await api('/events/' + id, { method: 'DELETE' });
            toast('Event deleted.', 'info');
            await Promise.all([loadEvents(), loadDashboard()]);
        } catch (err) {
            toast(err.message, 'error');
        }
    }

    async function deleteUser(id) {
        const u = state.users.find((x) => x.id === id);
        if (!u) return;
        const ok = await confirmDialog({
            title: 'Delete ' + u.name + '?',
            message: 'Their account and all of their bookings will be removed permanently.',
            confirmText: 'Delete user',
            danger: true,
        });
        if (!ok) return;
        closeModal();
        try {
            await api('/admin/users/' + id, { method: 'DELETE' });
            toast('User deleted.', 'info');
            await Promise.all([loadEvents(), loadDashboard()]);
        } catch (err) {
            toast(err.message, 'error');
        }
    }

    // ---------- Click / change delegation ----------
    document.addEventListener('click', async (e) => {
        const el = e.target.closest('[data-action]');
        if (!el) {
            if (e.target.closest('#mainNav a')) $('#siteHeader').classList.remove('menu-open');
            return;
        }
        const id = Number(el.dataset.id);
        switch (el.dataset.action) {
            case 'open-auth': openAuth(el.dataset.mode || 'login'); break;
            case 'logout': logout(); break;
            case 'close-modal': closeModal(); break;
            case 'confirm-yes':
                if (resolveConfirm) { const r = resolveConfirm; resolveConfirm = null; r(true); }
                break;
            case 'category': state.category = el.dataset.cat; renderChips(); renderEvents(); break;
            case 'book': startBooking(id); break;
            case 'confirm-booking': confirmBooking(el); break;
            case 'pay': openPayModal(id); break;
            case 'cancel-booking': cancelMyBooking(id); break;
            case 'set-status': setBookingStatus(id, el.dataset.status); break;
            case 'dash-tab': state.tab = el.dataset.tab; renderDashboard(); break;
            case 'new-event': openEventForm(); break;
            case 'edit-event': openEventForm(id); break;
            case 'delete-event': deleteEvent(id); break;
            case 'delete-user': deleteUser(id); break;
            default: break;
        }
    });

    document.addEventListener('change', async (e) => {
        if (e.target.id === 'bookingFilter') {
            state.bookingFilter = e.target.value;
            renderDashboard();
        }
        const roleUser = e.target.dataset && e.target.dataset.roleUser;
        if (roleUser) {
            try {
                await api(`/admin/users/${roleUser}/role`, { method: 'PATCH', body: { role: e.target.value } });
                toast('User role updated.');
                await loadDashboard();
            } catch (err) {
                toast(err.message, 'error');
                loadDashboard();
            }
        }
    });

    // ---------- Start ----------
    async function start() {
        renderHeader();
        await loadEvents();
        if (state.token) {
            try {
                state.user = (await api('/auth/me')).user;
            } catch (err) {
                if (state.token) { /* network problem: keep token, try again later */ }
            }
        }
        renderHeader();
        renderEvents();
        await loadDashboard();
    }

    start();
})();
