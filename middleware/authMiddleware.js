// Middleware that validates JWT tokens and enforces role-based access.
const jwt = require('jsonwebtoken');

// Helper to check authentication and attach user data to the request.
const protect = (roles = []) => {
  return (req, res, next) => {
    try {
      const header = req.headers.authorization || '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : null;
      if (!token) {
        return res.status(401).json({ message: 'Authorization required' });
      }
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'supersecretjwtkey');
      if (!decoded || !decoded.role) {
        return res.status(401).json({ message: 'Invalid token' });
      }
      if (roles.length && !roles.includes(decoded.role)) {
        return res.status(403).json({ message: 'Insufficient permissions' });
      }
      req.user = decoded;
      return next();
    } catch (err) {
      return res.status(401).json({ message: 'Invalid or expired token' });
    }
  };
};

module.exports = { protect };