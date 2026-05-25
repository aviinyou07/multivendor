const { pool } = require('../../../config/db');

const CategoryQueries = {
  listCategories: async () => {
    const [rows] = await pool.query(
      `SELECT id, name, slug, parent_id, description, is_active, created_at, updated_at
       FROM categories
       ORDER BY parent_id ASC, name ASC`,
    );
    return rows;
  },

  listActiveCategories: async () => {
    const [rows] = await pool.query(
      `SELECT id, name, slug, parent_id, description, is_active, created_at, updated_at
       FROM categories
       WHERE is_active = TRUE
       ORDER BY parent_id ASC, name ASC`,
    );
    return rows;
  },

  findCategoryById: async (categoryId) => {
    const [rows] = await pool.query(
      'SELECT id, name, slug, parent_id, description, is_active, created_at, updated_at FROM categories WHERE id = ?',
      [categoryId]
    );
    return rows[0] || null;
  },

  findCategoryBySlug: async (slug) => {
    const [rows] = await pool.query(
      'SELECT id, name, slug, parent_id, description, is_active FROM categories WHERE slug = ? LIMIT 1',
      [slug]
    );
    return rows[0] || null;
  },

  createCategory: async ({ name, slug, parentId, description, isActive }) => {
    const [result] = await pool.query(
      `INSERT INTO categories (name, slug, parent_id, description, is_active)
       VALUES (?, ?, ?, ?, ?)`,
      [name, slug, parentId, description || null, isActive]
    );
    return result.insertId;
  },

  updateCategory: async (categoryId, fields) => {
    const allowed = ['name', 'slug', 'parent_id', 'description', 'is_active'];
    const updates = {};
    for (const key of allowed) {
      if (fields[key] !== undefined) updates[key] = fields[key];
    }
    if (Object.keys(updates).length === 0) return true;

    const setClauses = Object.keys(updates).map((key) => `${key} = ?`).join(', ');
    const [result] = await pool.query(
      `UPDATE categories SET ${setClauses}, updated_at = NOW() WHERE id = ?`,
      [...Object.values(updates), categoryId]
    );
    return result.affectedRows > 0;
  },

  deleteCategory: async (categoryId) => {
    const [result] = await pool.query(
      'DELETE FROM categories WHERE id = ?',
      [categoryId]
    );
    return result.affectedRows > 0;
  },
};

module.exports = CategoryQueries;
