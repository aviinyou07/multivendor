const db = require('../../config/db');

const NewsletterQueries = {
    async getAllNewsletters() {
        const query = 'SELECT * FROM newsletters';
        const [rows] = await db.execute(query);
        return rows;
    },

    async getNewsletterById(id) {
        const query = 'SELECT * FROM newsletters WHERE id = ?';
        const [rows] = await db.execute(query, [id]);
        return rows[0];
    },

    async applyNewsletter(data) {
        const query = 'INSERT INTO newsletters (email, name) VALUES (?, ?)';
        const [result] = await db.execute(query, [data.email, data.name]);
        return result.insertId;
    },

    async unsubscribeNewsletter(id) {
        const query = 'DELETE FROM newsletters WHERE id = ?';
        return db.execute(query, [id]);
    },

};

module.exports = NewsletterQueries; 
