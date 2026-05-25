const { pool } = require('../config/db');
const logger = require('./logger');

/**
 * Executes a set of database queries within an isolated transaction.
 * @param {Function} callback - Async function executing the query operations, receiving the connection transaction.
 * @returns {Promise<any>} The result of the callback.
 */
async function withTransaction(callback) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    
    // Execute business logic with the connection
    const result = await callback(connection);
    
    await connection.commit();
    return result;
  } catch (error) {
    logger.error('[Transaction Helper] Error encountered, rolling back transaction: %s', error.message);
    try {
      await connection.rollback();
    } catch (rollbackError) {
      logger.error('[Transaction Helper] Rollback failed: %s', rollbackError.message);
    }
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  withTransaction,
};
