const express = require('express');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { readFileSafe, writeFileSafe } = require('../utils/fileSystem');
const { isAuthSetup } = require('../middleware/auth');
const path = require('path');

const router = express.Router();
const AUTH_FILE = path.join(process.cwd(), 'auth.json');

/**
 * Setup initial authentication
 * POST /api/auth/setup
 */
router.post('/setup', async (req, res) => {
  try {
    // Check if auth is already set up
    if (await isAuthSetup()) {
      return res.status(400).json({ error: 'Authentication already configured' });
    }

    const { password, confirmPassword } = req.body;

    // Validate input
    if (!password || !confirmPassword) {
      return res.status(400).json({ error: 'Password and confirmation are required' });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match' });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long' });
    }

    // Hash password
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Generate recovery key
    const recoveryKey = crypto.randomBytes(32).toString('hex');
    const hashedRecoveryKey = await bcrypt.hash(recoveryKey, saltRounds);

    // Create auth data
    const authData = {
      passwordHash: hashedPassword,
      recoveryKeyHash: hashedRecoveryKey,
      createdAt: new Date().toISOString(),
      lastLogin: null,
      loginAttempts: 0,
      lockoutUntil: null
    };

    // Save auth data
    await writeFileSafe(AUTH_FILE, JSON.stringify(authData, null, 2));

    // Set session
    req.session.authenticated = true;
    req.session.isAdmin = true;
    req.session.lastActivity = Date.now();

    res.json({ 
      success: true, 
      message: 'Authentication configured successfully',
      recoveryKey: recoveryKey // Show this only once
    });

  } catch (error) {
    console.error('Setup error:', error);
    res.status(500).json({ error: 'Failed to setup authentication' });
  }
});

/**
 * User login
 * POST /api/auth/login
 */
router.post('/login', async (req, res) => {
  try {
    // Check if auth is set up
    if (!(await isAuthSetup())) {
      return res.status(400).json({ 
        error: 'Authentication not configured',
        needsSetup: true 
      });
    }

    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ error: 'Password is required' });
    }

    // Read auth data
    const authDataStr = await readFileSafe(AUTH_FILE);
    const authData = JSON.parse(authDataStr);

    // Check for lockout
    if (authData.lockoutUntil && new Date() < new Date(authData.lockoutUntil)) {
      const lockoutRemaining = Math.ceil((new Date(authData.lockoutUntil) - new Date()) / 1000 / 60);
      return res.status(429).json({ 
        error: `Account locked. Try again in ${lockoutRemaining} minutes.` 
      });
    }

    // Verify password
    const isValid = await bcrypt.compare(password, authData.passwordHash);

    if (!isValid) {
      // Increment login attempts
      authData.loginAttempts = (authData.loginAttempts || 0) + 1;
      
      // Lock account after 5 failed attempts
      if (authData.loginAttempts >= 5) {
        authData.lockoutUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 minutes
      }

      await writeFileSafe(AUTH_FILE, JSON.stringify(authData, null, 2));

      return res.status(401).json({ 
        error: 'Invalid password',
        attemptsRemaining: Math.max(0, 5 - authData.loginAttempts)
      });
    }

    // Reset login attempts on successful login
    authData.loginAttempts = 0;
    authData.lockoutUntil = null;
    authData.lastLogin = new Date().toISOString();

    await writeFileSafe(AUTH_FILE, JSON.stringify(authData, null, 2));

    // Set session
    req.session.authenticated = true;
    req.session.isAdmin = true;
    req.session.lastActivity = Date.now();

    res.json({ 
      success: true, 
      message: 'Login successful' 
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

/**
 * Check authentication status
 * GET /api/auth/check
 */
router.get('/check', async (req, res) => {
  try {
    const setupComplete = await isAuthSetup();
    
    if (!setupComplete) {
      return res.json({ 
        authenticated: false, 
        needsSetup: true 
      });
    }

    const authenticated = !!(req.session && req.session.authenticated);
    
    res.json({ 
      authenticated,
      needsSetup: false,
      setupComplete: true
    });

  } catch (error) {
    console.error('Auth check error:', error);
    res.status(500).json({ error: 'Authentication check failed' });
  }
});

/**
 * User logout
 * POST /api/auth/logout
 */
router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error('Logout error:', err);
      return res.status(500).json({ error: 'Logout failed' });
    }
    
    res.clearCookie('connect.sid'); // Clear session cookie
    res.json({ success: true, message: 'Logged out successfully' });
  });
});

/**
 * Reset password using recovery key
 * POST /api/auth/reset
 */
router.post('/reset', async (req, res) => {
  try {
    const { recoveryKey, newPassword, confirmPassword } = req.body;

    if (!recoveryKey || !newPassword || !confirmPassword) {
      return res.status(400).json({ 
        error: 'Recovery key, new password, and confirmation are required' 
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long' });
    }

    // Read auth data
    const authDataStr = await readFileSafe(AUTH_FILE);
    if (!authDataStr) {
      return res.status(400).json({ error: 'Authentication not configured' });
    }

    const authData = JSON.parse(authDataStr);

    // Verify recovery key
    const isValidRecoveryKey = await bcrypt.compare(recoveryKey, authData.recoveryKeyHash);
    
    if (!isValidRecoveryKey) {
      return res.status(401).json({ error: 'Invalid recovery key' });
    }

    // Hash new password
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

    // Generate new recovery key
    const newRecoveryKey = crypto.randomBytes(32).toString('hex');
    const hashedRecoveryKey = await bcrypt.hash(newRecoveryKey, saltRounds);

    // Update auth data
    authData.passwordHash = hashedPassword;
    authData.recoveryKeyHash = hashedRecoveryKey;
    authData.loginAttempts = 0;
    authData.lockoutUntil = null;
    authData.lastPasswordReset = new Date().toISOString();

    await writeFileSafe(AUTH_FILE, JSON.stringify(authData, null, 2));

    // Clear all sessions (force re-login)
    req.session.destroy();

    res.json({ 
      success: true, 
      message: 'Password reset successfully',
      newRecoveryKey: newRecoveryKey // Show new recovery key
    });

  } catch (error) {
    console.error('Password reset error:', error);
    res.status(500).json({ error: 'Password reset failed' });
  }
});

/**
 * Change password (when authenticated)
 * POST /api/auth/change-password
 */
router.post('/change-password', async (req, res) => {
  try {
    // Check authentication
    if (!req.session || !req.session.authenticated) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({ 
        error: 'Current password, new password, and confirmation are required' 
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New passwords do not match' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long' });
    }

    // Read auth data
    const authDataStr = await readFileSafe(AUTH_FILE);
    const authData = JSON.parse(authDataStr);

    // Verify current password
    const isValidCurrent = await bcrypt.compare(currentPassword, authData.passwordHash);
    
    if (!isValidCurrent) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    // Hash new password
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

    // Update auth data
    authData.passwordHash = hashedPassword;
    authData.lastPasswordChange = new Date().toISOString();

    await writeFileSafe(AUTH_FILE, JSON.stringify(authData, null, 2));

    res.json({ 
      success: true, 
      message: 'Password changed successfully' 
    });

  } catch (error) {
    console.error('Password change error:', error);
    res.status(500).json({ error: 'Password change failed' });
  }
});

module.exports = router;