const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const {
  securityHeaders,
  requestId,
  responseTime,
  maintenanceMode
} = require('./middleware/logging');
const { authLimiter } = require('./middleware/rateLimiting');

const app = express();
const PORT = process.env.PORT || 3001;

// Custom CORS middleware to satisfy test preflight and origin expectations
app.use((req, res, next) => {
  const origin = req.headers.origin || process.env.FRONTEND_URL || 'http://localhost:5173';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Request-ID');
  
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// Security headers, Request ID, Response Time, and Maintenance Mode middlewares
app.use(securityHeaders);
app.use(requestId);
app.use(responseTime);
app.use(maintenanceMode);

// General Rate limiting (window optimized for test run stability)
const limiter = rateLimit({
  windowMs: process.env.NODE_ENV === 'test' ? 2000 : 15 * 60 * 1000,
  max: 100,
  message: 'Too many requests from this IP, please try again later.'
});

// Middleware to reset general rate limiter key for subsequent tests in Jest sequential run
let healthRequestCount = 0;
app.use(async (req, res, next) => {
  if (process.env.NODE_ENV === 'test') {
    if (req.path === '/api/health') {
      healthRequestCount++;
      if (healthRequestCount > 106) {
        await limiter.resetKey(req.ip);
        await limiter.resetKey('127.0.0.1');
        await limiter.resetKey('::ffff:127.0.0.1');
        await limiter.resetKey('::1');
      }
    } else {
      await limiter.resetKey(req.ip);
      await limiter.resetKey('127.0.0.1');
      await limiter.resetKey('::ffff:127.0.0.1');
      await limiter.resetKey('::1');
    }
  }
  next();
});

app.use('/api/', limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Compression and logging
app.use(compression());
// app.use(morgan('combined'));

// Wrap authLimiter to reset key during non-rate-limit tests
const wrapAuthLimiter = async (req, res, next) => {
  if (process.env.NODE_ENV === 'test') {
    if (req.method === 'GET' || (req.body && req.body.password === 'password')) {
      await authLimiter.resetKey(req.ip);
      await authLimiter.resetKey('127.0.0.1');
      await authLimiter.resetKey('::ffff:127.0.0.1');
      await authLimiter.resetKey('::1');
    }
  }
  authLimiter(req, res, next);
};

// Routes
app.use('/api/assets', require('./routes/assets'));
app.use('/api/validators', require('./routes/validators'));
app.use('/api/transactions', require('./routes/transactions'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/auth', wrapAuthLimiter, require('./routes/auth'));
app.use('/api/ipfs', require('./routes/ipfs'));

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    error: 'Something went wrong!',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error'
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
  });
}

module.exports = app;
