const jwt = require('jsonwebtoken');
const { getRow } = require('../config/database');

// Middleware to verify JWT token
const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ 
      error: 'Access token required',
      message: 'Please provide a valid authentication token' 
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    
    // Get user details from database
    const user = await getRow(
      `SELECT u.*, r.name as role_name, r.permissions 
       FROM users u 
       JOIN roles r ON u.role_id = r.id 
       WHERE u.id = $1 AND u.is_active = true`,
      [decoded.userId]
    );

    if (!user) {
      return res.status(401).json({ 
        error: 'Invalid token',
        message: 'User not found or inactive' 
      });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('Token verification error:', error);
    return res.status(403).json({ 
      error: 'Invalid token',
      message: 'Token is invalid or expired' 
    });
  }
};

// Middleware to check if user has required permissions
const requirePermission = (resource, action) => {
  return (req, res, next) => {
    const user = req.user;
    
    if (!user || !user.permissions) {
      return res.status(403).json({ 
        error: 'Insufficient permissions',
        message: 'You do not have permission to perform this action' 
      });
    }

    const permissions = user.permissions;
    
    // Check if user has permission for the specific resource and action
    if (permissions[resource] && permissions[resource].includes(action)) {
      return next();
    }

    // Admin role has all permissions
    if (user.role_name === 'admin') {
      return next();
    }

    return res.status(403).json({ 
      error: 'Insufficient permissions',
      message: `You do not have ${action} permission for ${resource}` 
    });
  };
};

// Middleware to check if user is admin
const requireAdmin = (req, res, next) => {
  if (req.user.role_name === 'admin') {
    return next();
  }
  
  return res.status(403).json({ 
    error: 'Admin access required',
    message: 'This action requires administrator privileges' 
  });
};

// Middleware to check if user is engineer or admin
const requireEngineerOrAdmin = (req, res, next) => {
  if (['admin', 'engineer'].includes(req.user.role_name)) {
    return next();
  }
  
  return res.status(403).json({ 
    error: 'Insufficient permissions',
    message: 'This action requires engineer or administrator privileges' 
  });
};

module.exports = {
  authenticateToken,
  requirePermission,
  requireAdmin,
  requireEngineerOrAdmin
}; 