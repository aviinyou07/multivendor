const jwt = require('jsonwebtoken');
const config = require('../config/env');


const getSecretByRole = (role) => {
  switch (role) {
    case 'admin':
      return config.jwt.adminSecret;
    case 'vendor':
      return config.jwt.vendorSecret;
    case 'customer':
    default:
      return config.jwt.customerSecret;
  }
};


const generateAuthTokens = (user) => {
  const secret = getSecretByRole(user.role);

  
  const accessPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    type: 'access',
  };

  const accessToken = jwt.sign(accessPayload, secret, {
    expiresIn: `${config.jwt.accessExpirationMinutes}m`,
  });

  const crypto = require('crypto');
  
  
  const refreshPayload = {
    sub: user.id,
    role: user.role,
    type: 'refresh',
    jti: crypto.randomUUID(),
  };

  const refreshToken = jwt.sign(refreshPayload, secret, {
    expiresIn: `${config.jwt.refreshExpirationDays}d`,
  });

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + config.jwt.refreshExpirationDays);

  return {
    accessToken,
    refreshToken,
    expiresAt,
  };
};


const verifyToken = (token, role) => {
  const secret = getSecretByRole(role);
  return jwt.verify(token, secret);
};

module.exports = {
  getSecretByRole,
  generateAuthTokens,
  verifyToken,
};
