const logger = require('../utils/logger');
const responseHelper = require('../utils/response');
const config = require('../config/env');


class ApiError extends Error {
  constructor(statusCode, message, isOperational = true, stack = '') {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    if (stack) {
      this.stack = stack;
    } else {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}


const errorHandler = (err, req, res, next) => {
  let { statusCode, message } = err;

  
  if (!(err instanceof ApiError)) {
    statusCode = err.statusCode || 500;
    message = err.message || 'Internal Server Error';
  }

  
  if (statusCode === 500) {
    logger.error('API Error: %o', err);
  } else {
    logger.warn('API Client Error (%d): %s', statusCode, message);
  }

  
  const errorResponseMsg = config.env === 'production' && statusCode === 500
    ? 'An unexpected error occurred on the server'
    : message;

  return res.status(statusCode).json(
    responseHelper.error(errorResponseMsg, err.errors || null)
  );
};

module.exports = {
  ApiError,
  errorHandler,
};
