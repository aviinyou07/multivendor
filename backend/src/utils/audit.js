const AuditLogger = {
  
  logMutation: async (connection, {
    actorId = null,
    actionType,
    entityType,
    entityId,
    oldState = null,
    newState = null,
    ipAddress = null,
  }) => {
    const db = require('../config/db');
    const conn = connection || db.pool;
    const sql = `
      INSERT INTO audit_logs (actor_id, action_type, entity_type, entity_id, old_state, new_state, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    try {
      const oldStateStr = oldState ? JSON.stringify(oldState) : null;
      const newStateStr = newState ? JSON.stringify(newState) : null;
      await conn.query(sql, [actorId, actionType, entityType, entityId, oldStateStr, newStateStr, ipAddress]);
    } catch (err) {
      
      console.error('[AuditLogger] Failed to log mutation:', err.message);
    }
  },

  
  logSystemMessage: async (level, message, context = null) => {
    const db = require('../config/db');
    const sql = `
      INSERT INTO system_logs (level, message, context)
      VALUES (?, ?, ?)
    `;
    try {
      const contextStr = context ? JSON.stringify(context) : null;
      await db.pool.query(sql, [level, message, contextStr]);
    } catch (err) {
      console.error('[AuditLogger] Failed to write system log:', err.message);
    }
  },
};

module.exports = AuditLogger;
