const jwt = require('jsonwebtoken');
const { getSecretByRole } = require('../utils/jwt');
const { ApiError } = require('./error.middleware');
const { pool } = require('../config/db');


const auth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'Access denied. No authentication token provided.');
    }

    const token = authHeader.split(' ')[1];
    
    
    const decoded = jwt.decode(token);
    if (!decoded || !decoded.role || !decoded.sub) {
      throw new ApiError(401, 'Access denied. Invalid authentication token payload.');
    }

    
    const secret = getSecretByRole(decoded.role);
    
    
    const payload = jwt.verify(token, secret);

    if (payload.type !== 'access') {
      throw new ApiError(401, 'Access denied. Invalid token type.');
    }

    
    const [rows] = await pool.query(
      'SELECT id, name, email, phone, role, is_active, is_verified FROM users WHERE id = ?',
      [payload.sub]
    );
    const user = rows[0];

    if (!user) {
      throw new ApiError(401, 'Authentication failed. User no longer exists.');
    }

    if (!user.is_active) {
      throw new ApiError(403, 'Access suspended. Your account is currently inactive.');
    }

    
    req.user = user;
    return next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return next(new ApiError(401, 'Session expired. Please log in again.'));
    }
    if (error instanceof jwt.JsonWebTokenError) {
      return next(new ApiError(401, 'Access denied. Authentication signature mismatch.'));
    }
    return next(error);
  }
};

module.exports = auth;
