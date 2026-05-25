const mysql = require('mysql2/promise');
const config = require('./env');
const logger = require('../utils/logger');

const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  waitForConnections: true,
  connectionLimit: config.db.connectionLimit,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
});


const testConnection = async () => {
  try {
    const connection = await pool.getConnection();
    logger.info('MySQL Connection Pool successfully initialized.');
    connection.release();
  } catch (error) {
    logger.error('Failed to connect to the MySQL database: %s', error.message);
    throw error;
  }
};

exports.pool = pool;
exports.testConnection = testConnection;

