const { pool } = require('../../../config/db');

const ShippingQueries = {
  
  createShipment: async (connection, { orderId, vendorId, awbNumber = null, courierName = null, status = 'pending', estimatedDeliveryDate = null }) => {
    const conn = connection || pool;
    const query = `
      INSERT INTO shipments (order_id, vendor_id, awb_number, courier_name, status, estimated_delivery_date) 
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [result] = await conn.query(query, [orderId, vendorId, awbNumber, courierName, status, estimatedDeliveryDate]);
    return result.insertId;
  },

  
  insertTrackingLog: async (connection, { shipmentId, status, remarks = null, location = null }) => {
    const conn = connection || pool;
    const query = `
      INSERT INTO shipment_tracking_logs (shipment_id, status, remarks, location) 
      VALUES (?, ?, ?, ?)
    `;
    const [result] = await conn.query(query, [shipmentId, status, remarks, location]);
    return result.insertId;
  },

  
  updateShipmentStatus: async (connection, shipmentId, { status, awbNumber = null, courierName = null, estimatedDeliveryDate = null }) => {
    const conn = connection || pool;
    
    let query = 'UPDATE shipments SET status = ?';
    const params = [status];

    if (awbNumber !== null) {
      query += ', awb_number = ?';
      params.push(awbNumber);
    }
    if (courierName !== null) {
      query += ', courier_name = ?';
      params.push(courierName);
    }
    if (estimatedDeliveryDate !== null) {
      query += ', estimated_delivery_date = ?';
      params.push(estimatedDeliveryDate);
    }

    query += ' WHERE id = ?';
    params.push(shipmentId);

    const [result] = await conn.query(query, params);
    return result.affectedRows > 0;
  },

  
  findShipmentById: async (shipmentId) => {
    const query = 'SELECT * FROM shipments WHERE id = ?';
    const [rows] = await pool.query(query, [shipmentId]);
    return rows[0] || null;
  },

  
  findShipmentsByOrderId: async (orderId) => {
    const query = 'SELECT * FROM shipments WHERE order_id = ?';
    const [rows] = await pool.query(query, [orderId]);
    return rows;
  },

  
  getShipmentTrackingLogs: async (shipmentId) => {
    const query = 'SELECT * FROM shipment_tracking_logs WHERE shipment_id = ? ORDER BY created_at DESC';
    const [rows] = await pool.query(query, [shipmentId]);
    return rows;
  },

  
  getVendorShipments: async (vendorId) => {
    const query = `
      SELECT s.*, o.order_number, o.created_at as order_date 
      FROM shipments s
      JOIN orders o ON s.order_id = o.id
      WHERE s.vendor_id = ? 
      ORDER BY s.created_at DESC
    `;
    const [rows] = await pool.query(query, [vendorId]);
    return rows;
  },

  findVendorByUserId: async (userId) => {
    const [rows] = await pool.query('SELECT id, status FROM vendors WHERE user_id = ?', [userId]);
    return rows[0] || null;
  },

  findShipmentByIdForUpdate: async (connection, shipmentId) => {
    const conn = connection || pool;
    const [rows] = await conn.query('SELECT * FROM shipments WHERE id = ? FOR UPDATE', [shipmentId]);
    return rows[0] || null;
  },

  findShipmentsByOrderIdForUpdate: async (connection, orderId) => {
    const conn = connection || pool;
    const [rows] = await conn.query('SELECT * FROM shipments WHERE order_id = ?', [orderId]);
    return rows;
  },

  findOrderById: async (connection, orderId) => {
    const conn = connection || pool;
    const [rows] = await conn.query('SELECT * FROM orders WHERE id = ?', [orderId]);
    return rows[0] || null;
  },

  findLatestPaymentMethod: async (connection, orderId) => {
    const conn = connection || pool;
    const [rows] = await conn.query(
      'SELECT payment_method FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1',
      [orderId]
    );
    return rows[0] || null;
  },
};

module.exports = ShippingQueries;
