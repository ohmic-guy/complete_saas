const express = require('express');
const session = require('express-session');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, '../ui')));

// Session configuration - 60 second expiry, single-use
app.use(session({
  secret: crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 60000, // 60 seconds
    httpOnly: true,
    secure: false // Set to true in production with HTTPS
  },
  name: 'authSess.id'
}));

// Rate limiting storage
const rateLimitStore = new Map();
const RATE_LIMIT_WINDOW = 60000; // 1 minute
const RATE_LIMIT_MAX = 5; // 5 attempts per window

// Load users database
const usersPath = path.join(__dirname, 'users.json');
function loadUsers() {
  return JSON.parse(fs.readFileSync(usersPath, 'utf8'));
}

// Hash function for visual secrets
function hashSecret(secret) {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

// Rate limiting middleware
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

// Cleanup expired rate limit entries
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of rateLimitStore.entries()) {
    if (now > value.resetTime) {
      rateLimitStore.delete(key);
    }
  }
}, 60000);

// Routes

// Initialize authentication session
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
  
  // Initialize session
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

// Get available emojis for the grid
app.get('/api/auth/emojis', (req, res) => {
  const emojis = [
    '🍎', '🎧', '🔥', '🌟', '🚀', '💎', '🎮', '🎨',
    '🎯', '🔐', '⚡', '🌙', '☀️', '🌊', '🔮', '🎪'
  ];
  
  // Shuffle emojis for random grid
  const shuffled = [...emojis].sort(() => Math.random() - 0.5);
  
  res.json({ emojis: shuffled });
});

// Verify visual password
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
  
  // Hash the submitted pattern and compare
  const submittedHash = hashSecret(pattern.join(''));
  const expectedHash = hashSecret(user.visualSecret.join(''));
  
  authReq.attempts++;
  
  if (submittedHash === expectedHash) {
    authReq.completed = true;
    
    // Generate single-use token
    const token = crypto.randomBytes(32).toString('hex');
    authReq.token = token;
    
    res.json({
      success: true,
      status: 'PASS',
      redirectUrl: `${authReq.redirectUrl}?status=PASS&token=${token}&userId=${authReq.userId}`
    });
    
    // Mark session for destruction after response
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

// Cancel authentication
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

// Verify token (for bank to validate)
app.post('/api/auth/verify-token', (req, res) => {
  const { token, userId } = req.body;
  
  // In a real implementation, this would verify against a token store
  // For demo purposes, we accept any well-formed token
  if (token && token.length === 64 && userId) {
    res.json({ valid: true, userId: userId });
  } else {
    res.json({ valid: false });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'healthy', service: 'VisualAuth SaaS' });
});

app.listen(PORT, () => {
  console.log(`🔐 VisualAuth SaaS running on http://localhost:${PORT}`);
  console.log(`📁 User database: ${usersPath}`);
});
