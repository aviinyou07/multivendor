const crypto = require('crypto');
const { pool } = require('../config/db');
const { ApiError } = require('./error.middleware');


const idempotency = async (req, res, next) => {
  const key = req.headers['x-idempotency-key'];
  if (!key) {
    return next(); 
  }

  try {
    
    const hash = crypto
      .createHash('sha256')
      .update(JSON.stringify(req.body || {}))
      .digest('hex');

    
    const [rows] = await pool.query(
      'SELECT * FROM idempotency_keys WHERE idempotency_key = ?',
      [key]
    );
    
    if (rows.length > 0) {
      const record = rows[0];
      if (record.request_hash !== hash) {
        throw new ApiError(400, 'Idempotency Key Conflict. The parameters of this request do not match the original request.');
      }
      
      
      return res.status(record.response_status).json(JSON.parse(record.response_body));
    }

    
    const originalSend = res.send;
    
    res.send = function (body) {
      const responseBodyString = typeof body === 'string' ? body : JSON.stringify(body);
      
      
      if (res.statusCode >= 200 && res.statusCode < 500) {
        pool.query(
          'INSERT INTO idempotency_keys (idempotency_key, request_hash, response_status, response_body) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE id=id',
          [key, hash, res.statusCode, responseBodyString]
        ).catch(err => {
          
          console.error('Failed to log idempotency key:', err.message);
        });
      }
      
      return originalSend.apply(res, arguments);
    };

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = idempotency;
