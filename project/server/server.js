const express = require('express');
const session = require('express-session');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = 3000;

const usersPath = path.join(__dirname, 'users.json');

app.use(cors({
  origin: true,
  credentials: true
}));

app.use(express.json());
app.use(express.static(path.join(__dirname, '../ui')));

app.use(session({
  secret: crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 60000,
    httpOnly: true,
    secure: false,
    sameSite: 'lax'
  },
  name: 'authSess.id'
}));

const rateLimitStore = new Map();
const biometricStore = new Map();
const RATE_LIMIT_WINDOW = 60000;
const RATE_LIMIT_MAX = 5;

function loadUsers() {
  return JSON.parse(fs.readFileSync(usersPath, 'utf8'));
}

function hashSecret(secret) {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

function rateLimit(req, res, next) {
  const clientId = req.ip || req.connection.remoteAddress;
  const now = Date.now();
  
  if (!rateLimitStore.has(clientId)) {
    rateLimitStore.set(clientId, { attempts: 1, resetTime: now + RATE_LIMIT_WINDOW });
    return next();
  }
  
  const record = rateLimitStore.get(clientId);
  
  if (now > record.resetTime) {
    rateLimitStore.set(clientId, { attempts: 1, resetTime: now + RATE_LIMIT_WINDOW });
    return next();
  }
  
  if (record.attempts >= RATE_LIMIT_MAX) {
    return res.status(429).json({ 
      error: 'Too many attempts. Please try again later.',
      retryAfter: Math.ceil((record.resetTime - now) / 1000)
    });
  }
  
  record.attempts++;
  next();
}

setInterval(() => {
  const now = Date.now();
  for (const [key, value] of rateLimitStore.entries()) {
    if (now > value.resetTime) {
      rateLimitStore.delete(key);
    }
  }
}, 60000);

app.post('/api/auth/init', (req, res) => {
  const { userId, redirectUrl } = req.body;
  
  if (!userId || !redirectUrl) {
    return res.status(400).json({ error: 'Missing userId or redirectUrl' });
  }
  
  const users = loadUsers();
  const user = users.find(u => u.userId === userId);
  
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  
  req.session.authRequest = {
    userId: userId,
    redirectUrl: redirectUrl,
    attempts: 0,
    createdAt: Date.now(),
    completed: false
  };
  
  res.json({ 
    success: true, 
    message: 'Authentication session initialized',
    userId: userId
  });
});

app.get('/api/auth/emojis', (req, res) => {
  const emojis = [
    '🍎', '🎧', '🔥', '🌟', '🚀', '💎', '🎮', '🎨',
    '🎯', '🔐', '⚡', '🌙', '☀️', '🌊', '🔮', '🎪'
  ];
  
  const shuffled = [...emojis].sort(() => Math.random() - 0.5);
  
  res.json({ emojis: shuffled });
});

app.post('/api/auth/verify', rateLimit, (req, res) => {
  const { pattern } = req.body;
  
  if (!req.session.authRequest) {
    return res.status(401).json({ error: 'No active authentication session' });
  }
  
  const authReq = req.session.authRequest;
  
  if (authReq.completed) {
    req.session.destroy();
    return res.status(401).json({ error: 'Session already used' });
  }
  
  if (Date.now() - authReq.createdAt > 60000) {
    req.session.destroy();
    return res.status(401).json({ error: 'Session expired' });
  }
  
  if (!pattern || !Array.isArray(pattern)) {
    return res.status(400).json({ error: 'Invalid pattern format' });
  }
  
  const users = loadUsers();
  const user = users.find(u => u.userId === authReq.userId);
  
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  
  const submittedHash = hashSecret(pattern.join(''));
  const expectedHash = hashSecret(user.visualSecret.join(''));
  
  authReq.attempts++;
  
  if (submittedHash === expectedHash) {
    authReq.completed = true;
    const token = crypto.randomBytes(32).toString('hex');
    
    res.json({
      success: true,
      status: 'PASS',
      redirectUrl: `${authReq.redirectUrl}?status=PASS&token=${token}&userId=${authReq.userId}`
    });
    
    setTimeout(() => {
      req.session.destroy();
    }, 1000);
  } else {
    const remainingAttempts = RATE_LIMIT_MAX - (rateLimitStore.get(req.ip || req.connection.remoteAddress)?.attempts || 0);
    
    res.json({
      success: false,
      status: 'FAIL',
      remainingAttempts: remainingAttempts,
      message: 'Incorrect pattern'
    });
  }
});

app.post('/api/auth/cancel', (req, res) => {
  if (req.session.authRequest) {
    const redirectUrl = req.session.authRequest.redirectUrl;
    req.session.destroy();
    res.json({
      success: true,
      redirectUrl: `${redirectUrl}?status=FAIL&reason=cancelled`
    });
  } else {
    res.status(400).json({ error: 'No active session' });
  }
});

// DUMMY BIOMETRIC ROUTES - Always succeed for demo

app.post('/api/auth/biometric/register-options', (req, res) => {
  if (!req.session.authRequest) {
    return res.status(401).json({ error: 'No active session' });
  }

  // Return dummy WebAuthn-compatible options
  const challenge = crypto.randomBytes(32).toString('base64url');
  req.session.biometricChallenge = challenge;
  
  res.json({
    challenge: challenge,
    rp: {
      name: 'VisualAuth SaaS',
      id: 'localhost'
    },
    user: {
      id: Buffer.from(req.session.authRequest.userId).toString('base64url'),
      name: req.session.authRequest.userId,
      displayName: req.session.authRequest.userId
    },
    pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
    authenticatorSelection: {
      authenticatorAttachment: 'platform',
      userVerification: 'required'
    },
    attestation: 'none'
  });
});

app.post('/api/auth/biometric/register-verify', (req, res) => {
  if (!req.session.authRequest) {
    return res.status(401).json({ error: 'No active session' });
  }

  // Dummy verification - always succeed
  const userId = req.session.authRequest.userId;
  biometricStore.set(userId, {
    registered: true,
    type: 'fingerprint',
    timestamp: Date.now()
  });
  
  req.session.biometricChallenge = null;
  res.json({ success: true, message: 'Biometric registered' });
});

app.post('/api/auth/biometric/auth-options', (req, res) => {
  if (!req.session.authRequest) {
    return res.status(401).json({ error: 'No active session' });
  }

  const challenge = crypto.randomBytes(32).toString('base64url');
  req.session.biometricChallenge = challenge;
  
  res.json({
    challenge: challenge,
    allowCredentials: [{
      id: crypto.randomBytes(16).toString('base64url'),
      type: 'public-key',
      transports: ['internal']
    }],
    userVerification: 'required'
  });
});

app.post('/api/auth/biometric/auth-verify', (req, res) => {
  if (!req.session.authRequest) {
    return res.status(401).json({ error: 'No active session' });
  }

  // Dummy verification - always succeed
  const authReq = req.session.authRequest;
  authReq.completed = true;
  const token = crypto.randomBytes(32).toString('hex');
  
  req.session.biometricChallenge = null;
  
  res.json({
    success: true,
    status: 'PASS',
    redirectUrl: `${authReq.redirectUrl}?status=PASS&token=${token}&userId=${authReq.userId}`
  });

  setTimeout(() => {
    req.session.destroy();
  }, 1000);
});

app.get('/api/auth/biometric/status', (req, res) => {
  if (!req.session.authRequest) {
    return res.status(401).json({ error: 'No active session' });
  }

  const userId = req.session.authRequest.userId;
  const hasBiometric = biometricStore.has(userId);
  
  res.json({ 
    registered: hasBiometric,
    methods: hasBiometric ? ['fingerprint', 'face'] : []
  });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'healthy', service: 'VisualAuth SaaS' });
});

app.listen(PORT, () => {
  console.log(`🔐 VisualAuth SaaS running on http://localhost:${PORT}`);
  console.log(`📁 User database: ${usersPath}`);
});