const rateLimit = require('express-rate-limit');
const responseHelper = require('../utils/response');


const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, 
  max: 100, 
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test',
  handler: (req, res) => {
    return res.status(429).json(
      responseHelper.error('Too many requests from this IP, please try again after 15 minutes.')
    );
  },
});


const strictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, 
  max: 20, 
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test',
  handler: (req, res) => {
    return res.status(429).json(
      responseHelper.error('Too many secure actions attempted from this IP. Please try again after 15 minutes.')
    );
  },
});

module.exports = {
  globalLimiter,
  strictLimiter,
};
