# Pure Path Labs — Patient Booking Portal
Powered by Flabs API | NABL Accredited Lab

---

## Why a backend server is required

The Flabs API (v2.flabs.in) uses a **server-side IP allowlist**.
Direct browser calls always return "Host not in allowlist".
This proxy server keeps your credentials safe and lets Flabs whitelist your server IP.

---

## Quick start (local testing)

```bash
# 1. Install dependencies
npm install

# 2. Start the server
node server.js

# 3. Open in browser
http://localhost:3000
```

---

## Deploying to production

### Option A — Any VPS (DigitalOcean, AWS EC2, Hetzner, etc.)

```bash
# On your server
git clone / upload files
npm install
node server.js   # or use pm2 for production

# Find your server's public IP
curl ifconfig.me
```

### Option B — Railway (free tier available)
1. Push to GitHub
2. Connect repo to Railway
3. It auto-detects Node.js and deploys

### Option C — Render
1. New Web Service > connect GitHub repo
2. Build command: npm install
3. Start command: node server.js

---

## CRITICAL: Get your IP whitelisted by Flabs

After deploying, email Flabs with your server's public IP:

  Email : hello@flabs.in
  Phone : +91 7253928905

Subject: "API IP Whitelist Request — Pure Path Labs"
Body   : "Please whitelist IP [YOUR_SERVER_IP] for ClientID 418a46b4d565df5ea8b1a46eb1e07965"

Once whitelisted, bookings will appear live in your Flabs dashboard.

---

## Project structure

```
purepathlab/
├── server.js          ← Node.js proxy server (all Flabs API calls go through here)
├── package.json
├── README.md
└── public/
    └── index.html     ← Patient booking frontend (served by server.js)
```

## API endpoints exposed by server.js

| Method | Path            | Description                        |
|--------|-----------------|------------------------------------|
| GET    | /api/health     | Server & token status              |
| GET    | /api/branches   | List lab branches                  |
| GET    | /api/tests      | List tests for a branch            |
| GET    | /api/packages   | List packages for a branch         |
| POST   | /api/book       | Create a confirmed booking in Flabs|
| GET    | /api/config     | Frontend configuration             |

---

## Credentials (already configured in server.js)

- ClientID      : 418a46b4d565df5ea8b1a46eb1e07965
- Client Secret : aedd7a0adc503addcc108eee912e0132c2e02a17e6e3547e6d0e6adf3fe72747
- Default Test  : 6a211a6a2b55ff6915a9ed93
- Lab Name      : PURE PATH LABS (NABL ACCREDITED LAB)

Keep server.js private — never commit secrets to a public repository.
