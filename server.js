/**
 * Pure Path Labs — Flabs Booking Proxy Server
 * 
 * This server:
 *  1. Keeps your Flabs credentials SERVER-SIDE (never exposed to the browser)
 *  2. Auto-manages the auth token and refresh cycle
 *  3. Proxies all Flabs API calls from your frontend
 *  4. Serves the booking HTML frontend
 * 
 * SETUP:
 *   npm install
 *   node server.js
 *   Open http://localhost:3000
 * 
 * DEPLOYMENT:
 *   - Deploy to your server (e.g. VPS, Railway, Render, AWS EC2)
 *   - Email hello@flabs.in with your server's PUBLIC IP to get it whitelisted
 *   - Once whitelisted, bookings will appear live in your Flabs dashboard
 */

const express = require('express');
const fetch   = require('node-fetch');
const cors    = require('cors');
const path    = require('path');

const app = express();
app.use(express.json());
app.use(cors());

// ─── Configuration ────────────────────────────────────────────────────────────
const CONFIG = {
  FLABS_BASE:     'https://v2.flabs.in',
  CLIENT_ID:      '418a46b4d565df5ea8b1a46eb1e07965',
  CLIENT_SECRET:  'aedd7a0adc503addcc108eee912e0132c2e02a17e6e3547e6d0e6adf3fe72747',
  DEFAULT_TEST_ID: '6a211a6a2b55ff6915a9ed93',
  PORT:           process.env.PORT || 3000,
};

// ─── Token store (in-memory) ──────────────────────────────────────────────────
let tokenStore = {
  authToken:    null,
  refreshToken: null,
  expiresAt:    null,
};

async function flabsRequest(path, options = {}) {
  const url = CONFIG.FLABS_BASE + path;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  try {
    return { status: res.status, body: JSON.parse(text) };
  } catch {
    return { status: res.status, body: { message: text } };
  }
}

async function authenticate() {
  console.log('[auth] Requesting new token from Flabs…');
  const { status, body } = await flabsRequest('/client/auth/token', {
    method: 'POST',
    body: JSON.stringify({
      clientID:     CONFIG.CLIENT_ID,
      clientSecret: CONFIG.CLIENT_SECRET,
    }),
  });
  if (status !== 200) {
    console.error('[auth] Failed:', status, body);
    throw new Error(body.message || 'Authentication failed — status ' + status);
  }
  tokenStore.authToken    = body.authToken;
  tokenStore.refreshToken = body.refreshToken;
  tokenStore.expiresAt    = Date.now() + (body.expiresIn || 600) * 1000 - 30000;
  console.log('[auth] Token acquired, expires in', Math.round((tokenStore.expiresAt - Date.now()) / 1000), 's');
  return tokenStore.authToken;
}

async function refreshToken() {
  if (!tokenStore.refreshToken) return authenticate();
  console.log('[auth] Refreshing token…');
  const { status, body } = await flabsRequest('/client/auth/token/refresh', {
    method: 'POST',
    body: JSON.stringify({
      clientID:      CONFIG.CLIENT_ID,
      clientSecret:  CONFIG.CLIENT_SECRET,
      refreshToken:  tokenStore.refreshToken,
    }),
  });
  if (status !== 200) {
    console.warn('[auth] Refresh failed, re-authenticating…');
    return authenticate();
  }
  tokenStore.authToken  = body.authToken;
  tokenStore.expiresAt  = Date.now() + (body.expiresIn || 600) * 1000 - 30000;
  console.log('[auth] Token refreshed');
  return tokenStore.authToken;
}

async function getToken() {
  if (!tokenStore.authToken || Date.now() >= tokenStore.expiresAt) {
    return tokenStore.refreshToken ? refreshToken() : authenticate();
  }
  return tokenStore.authToken;
}

async function flabsAuth(path, options = {}) {
  const token = await getToken();
  return flabsRequest(path, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: 'Bearer ' + token,
    },
  });
}

// ─── API Routes ───────────────────────────────────────────────────────────────

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    tokenValid: tokenStore.authToken && Date.now() < tokenStore.expiresAt,
    expiresIn: tokenStore.expiresAt ? Math.max(0, Math.round((tokenStore.expiresAt - Date.now()) / 1000)) : 0,
  });
});

// Get branches
app.get('/api/branches', async (req, res) => {
  try {
    const { status, body } = await flabsAuth('/client/labs');
    res.status(status).json(body);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Get tests for a branch
app.get('/api/tests', async (req, res) => {
  const { branchID, corporateUser, organization } = req.query;
  if (!branchID) return res.status(400).json({ success: false, message: 'branchID is required' });
  let qs = '?branchID=' + branchID;
  if (corporateUser) qs += '&corporateUser=' + corporateUser;
  if (organization)  qs += '&organization='  + organization;
  try {
    const { status, body } = await flabsAuth('/client/crm/tests' + qs);
    res.status(status).json(body);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Get packages for a branch
app.get('/api/packages', async (req, res) => {
  const { branchID } = req.query;
  if (!branchID) return res.status(400).json({ success: false, message: 'branchID is required' });
  try {
    const { status, body } = await flabsAuth('/client/crm/packages?branchID=' + branchID);
    res.status(status).json(body);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Create booking (or lead)
app.post('/api/book', async (req, res) => {
  try {
    const payload = {
      phase:         'booking',
      source:        'website',
      paymentStatus: 'Pending',
      ...req.body,
    };
    // Ensure integratorID is always present
    if (!payload.integratorID) {
      payload.integratorID = 'PPL-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    }
    console.log('[book] Creating booking for', payload.first_name, payload.contact);
    const { status, body } = await flabsAuth('/client/crm/lead/create', {
      method: 'POST',
      body:   JSON.stringify(payload),
    });
    console.log('[book] Response:', status, body.success, body.leadId || body.message);
    res.status(status).json(body);
  } catch (err) {
    console.error('[book] Error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Config endpoint — sends safe config to the frontend (no secrets)
app.get('/api/config', (req, res) => {
  res.json({ defaultTestId: CONFIG.DEFAULT_TEST_ID });
});

// ─── Serve frontend ───────────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(CONFIG.PORT, async () => {
  console.log('');
  console.log('  ╔══════════════════════════════════════════╗');
  console.log('  ║   Pure Path Labs — Booking Portal        ║');
  console.log('  ║   Powered by Flabs                       ║');
  console.log('  ╚══════════════════════════════════════════╝');
  console.log('');
  console.log('  Server running on: http://localhost:' + CONFIG.PORT);
  console.log('');
  try {
    await authenticate();
    console.log('  ✓ Flabs authentication successful');
  } catch (err) {
    console.warn('  ✗ Flabs auth failed on startup:', err.message);
    console.warn('    Make sure your server IP is whitelisted by Flabs.');
    console.warn('    Email: hello@flabs.in | Phone: +91 7253928905');
  }
  console.log('');
});
