# VisualAuth SaaS - Bank Demo Ecosystem

A complete demo ecosystem showing a bank using a third-party visual authentication SaaS.

## Architecture

```
┌─────────────────┐         ┌─────────────────────┐
│   Bank Website  │ ──────► │  VisualAuth SaaS    │
│   (Port 80)     │ ◄────── │  (localhost:3000)   │
└─────────────────┘         └─────────────────────┘
```

## Quick Start

### 1. Start the VisualAuth SaaS

```bash
cd project
npm install
npm start
```

The SaaS will run on `http://localhost:3000`

### 2. Serve the Bank Website

Use any static file server for the `bank/` folder:

```bash
# Using Python 3
cd bank && python -m http.server 8080

# Using Node.js npx
cd bank && npx serve -p 8080

# Using PHP
cd bank && php -S localhost:8080
```

### 3. Access the Demo

1. Open `http://localhost:8080` (Bank Website)
2. Click "Secure Login"
3. You'll be redirected to VisualAuth SaaS
4. Enter the visual password: 🍎 → 🎧 → 🔥
5. On success, you'll return to the bank dashboard

## Demo Credentials

| User ID | Visual Secret |
|---------|---------------|
| U123    | 🍎 → 🎧 → 🔥  |
| U456    | 🚀 → 🌟 → 💎  |

## Security Features

- ✅ Session-based authentication (60-second expiry)
- ✅ SHA-256 hashed visual secrets
- ✅ Rate limiting (5 attempts per minute)
- ✅ Single-use sessions (destroyed after auth)
- ✅ TLS-ready architecture
- ✅ CORS-enabled for cross-origin integration

## File Structure

```
project/
├── server/
│   ├── server.js          # Express backend
│   └── users.json         # User database
├── ui/
│   ├── index.html         # Auth interface
│   ├── style.css          # Styles
│   └── app.js             # Client logic
└── package.json

bank/
├── index.html             # Login page
├── verify.html            # Auth callback handler
└── dashboard.html         # Protected dashboard
```

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/auth/init` | POST | Initialize auth session |
| `/api/auth/emojis` | GET | Get emoji grid |
| `/api/auth/verify` | POST | Verify pattern |
| `/api/auth/cancel` | POST | Cancel authentication |
| `/api/auth/verify-token` | POST | Validate token |

## Integration Flow

1. Bank redirects user to SaaS with `userId` and `redirectUrl`
2. SaaS displays visual password grid
3. User selects 3 emojis in order
4. SaaS verifies against hashed secret
5. SaaS redirects back with `?status=PASS|FAIL&token=xxx`
6. Bank validates token and grants access
