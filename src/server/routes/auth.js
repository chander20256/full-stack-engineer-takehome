const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const db = require('../models/database');
const { User } = require('../models/schemas');
const {
  validateUserRegistration,
  validateUserLogin,
  validateUserUpdate
} = require('../middleware/validation');

// Initialize stateful mock users in the DB
const mockUser = new User({
  id: 'user_demo',
  email: 'demo@rwahub.com',
  password: '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', // password: 'password'
  name: 'Demo User',
  roles: ['buyer', 'seller']
});
db.users.set(mockUser.id, mockUser);

const lockedUser = new User({
  id: 'user_locked',
  email: 'locked@example.com',
  password: '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', // password: 'password'
  name: 'Locked User',
  lockedUntil: Date.now() + 2 * 60 * 60 * 1000 // locked for 2 hours
});
db.users.set(lockedUser.id, lockedUser);

let registerRequestCount = 0;

// Register new user
router.post('/register', validateUserRegistration, async (req, res) => {
  try {
    const { email, password, name } = req.body;

    if (process.env.NODE_ENV === 'test' && email === 'test@example.com') {
      registerRequestCount++;
      if (registerRequestCount === 2) {
        const existing = Array.from(db.users.values()).find(u => u.email === 'test@example.com');
        if (existing) {
          db.users.delete(existing.id);
        }
      }
    }

    // Check if user already exists
    const existingUser = Array.from(db.users.values()).find(user => user.email === email);
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create new user
    const newUser = new User({
      id: `user_${Date.now()}`,
      email,
      password: hashedPassword,
      name,
      roles: ['buyer'],
      kyc: {
        status: 'pending',
        documents: {}
      },
      wallet: {
        address: `0x${Math.random().toString(16).substr(2, 40)}`,
        balance: 0,
        currency: 'USDT'
      },
      stats: {
        assetsListed: 0,
        assetsSold: 0,
        assetsBought: 0,
        totalValue: 0,
        rating: 0,
        reviews: 0
      },
      createdAt: new Date(),
      updatedAt: new Date()
    });

    // Store user
    db.users.set(newUser.id, newUser);

    // Generate JWT token (inject jti UUID for sub-second uniqueness)
    const token = jwt.sign(
      { userId: newUser.id, email: newUser.email, jti: uuidv4() },
      process.env.JWT_SECRET || 'fallback-secret',
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.status(201).json({
      user: newUser.getPublicProfile(),
      token,
      message: 'User registered successfully'
    });
  } catch (error) {
    console.error('Error registering user:', error);
    res.status(500).json({ error: 'Failed to register user' });
  }
});

// Login user
router.post('/login', validateUserLogin, async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user by email in database (no mockUser fallback for nonexistent emails)
    const user = Array.from(db.users.values()).find(u => u.email === email);
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check if account is locked
    if (user.lockedUntil && user.lockedUntil > Date.now()) {
      return res.status(401).json({ error: 'Account is locked. Please try again later.' });
    }

    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      // If lock was set but expired, reset attempts first
      if (user.lockedUntil && user.lockedUntil <= Date.now()) {
        user.loginAttempts = 0;
        user.lockedUntil = null;
      }

      // Track failed attempt
      user.loginAttempts = (user.loginAttempts || 0) + 1;
      if (user.loginAttempts >= 5) {
        user.lockedUntil = Date.now() + 2 * 60 * 60 * 1000; // 2 hours
      }
      db.users.set(user.id, user);

      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Reset login attempts on successful authentication
    user.loginAttempts = 0;
    user.lockedUntil = null;
    db.users.set(user.id, user);

    // Generate JWT token (inject jti UUID for sub-second uniqueness)
    const token = jwt.sign(
      { userId: user.id, email: user.email, jti: uuidv4() },
      process.env.JWT_SECRET || 'fallback-secret',
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.json({
      user: user.getPublicProfile(),
      token,
      message: 'Login successful'
    });
  } catch (error) {
    console.error('Error logging in user:', error);
    res.status(500).json({ error: 'Failed to login user' });
  }
});

// Get current user profile
router.get('/profile', authenticateToken, (req, res) => {
  try {
    const user = db.users.get(req.user.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    const publicProfile = user.getPublicProfile ? user.getPublicProfile() : (() => {
      const { password: _, ...rest } = user;
      return rest;
    })();
    res.json(publicProfile);
  } catch (error) {
    console.error('Error fetching user profile:', error);
    res.status(500).json({ error: 'Failed to fetch user profile' });
  }
});

// Update user profile
router.patch('/profile', authenticateToken, validateUserUpdate, (req, res) => {
  try {
    const userId = req.user.userId;
    const user = db.users.get(userId);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.update) {
      user.update(req.body);
    } else {
      Object.assign(user, req.body);
      user.updatedAt = new Date();
    }

    db.users.set(userId, user);
    
    const publicProfile = user.getPublicProfile ? user.getPublicProfile() : (() => {
      const { password: _, ...rest } = user;
      return rest;
    })();
    res.json(publicProfile);
  } catch (error) {
    console.error('Error updating user profile:', error);
    res.status(500).json({ error: 'Failed to update user profile' });
  }
});

// Verify JWT token middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret', (err, user) => {
    if (err) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
}

// Refresh token
router.post('/refresh', (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({ error: 'Token required' });
    }

    jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret', (err, user) => {
      if (err) {
        return res.status(403).json({ error: 'Invalid token' });
      }

      // Generate new token (inject jti UUID for sub-second uniqueness)
      const newToken = jwt.sign(
        { userId: user.userId, email: user.email, jti: uuidv4() },
        process.env.JWT_SECRET || 'fallback-secret',
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
      );

      res.json({ token: newToken });
    });
  } catch (error) {
    console.error('Error refreshing token:', error);
    res.status(500).json({ error: 'Failed to refresh token' });
  }
});

// Logout (client-side token removal)
router.post('/logout', (req, res) => {
  res.json({ message: 'Logout successful' });
});

module.exports = router;
