const { readFileSafe } = require('../utils/fileSystem');
const path = require('path');

/**
 * Check if authentication is set up
 */
async function isAuthSetup() {
  const authPath = path.join(process.cwd(), 'auth.json');
  const authData = await readFileSafe(authPath);
  return authData !== null;
}

/**
 * Middleware to require authentication
 */
async function requireAuth(req, res, next) {
  try {
    // Check if auth is set up
    if (!(await isAuthSetup())) {
      return res.status(401).json({ 
        error: 'Authentication not configured',
        needsSetup: true 
      });
    }

    // Check if user is logged in
    if (!req.session || !req.session.authenticated) {
      return res.status(401).json({ 
        error: 'Authentication required',
        needsLogin: true 
      });
    }

    // Update last activity timestamp
    req.session.lastActivity = Date.now();
    
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Authentication check failed' });
  }
}

/**
 * Middleware to check session timeout
 */
function checkSessionTimeout(timeoutMs = 24 * 60 * 60 * 1000) { // 24 hours default
  return (req, res, next) => {
    if (req.session && req.session.authenticated && req.session.lastActivity) {
      const timeSinceLastActivity = Date.now() - req.session.lastActivity;
      
      if (timeSinceLastActivity > timeoutMs) {
        req.session.destroy((err) => {
          if (err) {
            console.error('Session destruction error:', err);
          }
        });
        
        return res.status(401).json({ 
          error: 'Session expired',
          needsLogin: true 
        });
      }
    }
    
    next();
  };
}

/**
 * Middleware to require admin privileges (for future use)
 */
async function requireAdmin(req, res, next) {
  try {
    await requireAuth(req, res, () => {
      // For now, all authenticated users are admins
      // This can be extended later for multi-user support
      if (!req.session.isAdmin) {
        return res.status(403).json({ error: 'Admin privileges required' });
      }
      next();
    });
  } catch (error) {
    console.error('Admin middleware error:', error);
    res.status(500).json({ error: 'Authorization check failed' });
  }
}

/**
 * Middleware to log API requests
 */
function logRequests(req, res, next) {
  const timestamp = new Date().toISOString();
  const method = req.method;
  const url = req.url;
  const ip = req.ip || req.connection.remoteAddress;
  
  console.log(`${timestamp} - ${method} ${url} - ${ip}`);
  
  next();
}

module.exports = {
  isAuthSetup,
  requireAuth,
  requireAdmin,
  checkSessionTimeout,
  logRequests
};