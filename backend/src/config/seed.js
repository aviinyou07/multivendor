const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../../.env') });

const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '3306'),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'newpassword123',
  database: process.env.DB_NAME || 'multivendor',
};

async function seed() {
  const connection = await mysql.createConnection(dbConfig);
  console.log('COMMENCING PLATFORM BASELINE DATA SEEDING...');

  try {
    await connection.beginTransaction();
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');

    
    console.log('  Truncating existing table data...');
    const [tables] = await connection.query('SHOW TABLES');
    for (const row of tables) {
      const tableName = Object.values(row)[0];
      await connection.query(`TRUNCATE TABLE \`${tableName}\``);
    }

    
    console.log('  Seeding subscription_plans...');
    const plans = [
      ['free', 'Free Sandbox', 0.00, 10, 0.00, 0, 0, 0, 0],
      ['silver', 'Silver Seller Pro', 499.00, 100, 0.25, 1, 0, 0, 0],
      ['gold', 'Gold Growth Tier', 1499.00, 1000, 0.60, 1, 1, 1, 0],
      ['platinum', 'Platinum Enterprise Monolith', 4999.00, 10000, 1.00, 1, 1, 1, 1],
    ];
    await connection.query(`
      INSERT INTO subscription_plans (name, display_name, price_monthly, max_products, visibility_weight, analytics_access, homepage_boost, priority_support, faster_payouts)
      VALUES ?
    `, [plans]);

    
    console.log('  Seeding user roles...');
    const passHash = await bcrypt.hash('password123', 10);

    
    await connection.query('DELETE FROM users WHERE email IN (?, ?, ?)', [
      'admin@marketplace.com',
      'customer@marketplace.com',
      'vendor@marketplace.com'
    ]);

    
    const [adminRes] = await connection.query(`
      INSERT INTO users (name, email, phone, password_hash, role, is_verified, is_active)
      VALUES (?, ?, ?, ?, ?, 1, 1)
    `, ['Platform Director', 'admin@marketplace.com', '919999999999', passHash, 'admin']);

    
    const [custRes] = await connection.query(`
      INSERT INTO users (name, email, phone, password_hash, role, is_verified, is_active)
      VALUES (?, ?, ?, ?, ?, 1, 1)
    `, ['Alice Customer', 'customer@marketplace.com', '918888888888', passHash, 'customer']);

    
    const [vendRes] = await connection.query(`
      INSERT INTO users (name, email, phone, password_hash, role, is_verified, is_active)
      VALUES (?, ?, ?, ?, ?, 1, 1)
    `, ['Sleek Tech Stores', 'vendor@marketplace.com', '917777777777', passHash, 'vendor']);

    const vendorUserId = vendRes.insertId;

    
    console.log('  Creating vendor profile...');
    await connection.query('DELETE FROM vendors WHERE user_id = ?', [vendorUserId]);
    const [vendorRes] = await connection.query(`
      INSERT INTO vendors (user_id, business_name, status, description, bank_account_number, bank_ifsc, bank_name, bank_holder_name, gst_number, pan_number)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      vendorUserId,
      'Sleek Tech Stores Inc.',
      'approved',
      'Authorized reseller of global tech gadgets and accessories.',
      '1234567890',
      'HDFC0000123',
      'HDFC Bank Ltd',
      'Sleek Tech Stores Inc',
      '27AAAAA1111A1Z1',
      'ABCDE1234F',
    ]);
    const vendorId = vendorRes.insertId;

    
    const [[goldPlan]] = await connection.query('SELECT id FROM subscription_plans WHERE name = "gold"');
    if (goldPlan) {
      const expires = new Date();
      expires.setMonth(expires.getMonth() + 12);
      await connection.query(`
        INSERT INTO vendor_subscriptions (vendor_id, plan_id, status, expires_at, assigned_by_admin)
        VALUES (?, ?, 'active', ?, 1)
      `, [vendorId, goldPlan.id, expires]);
    }

    
    console.log('  Seeding active coupons...');
    await connection.query('DELETE FROM coupons');
    const coupons = [
      ['SAVE20', 'percentage', 20.00, 500.00, 200.00, null, 1000, 0],
      ['FESTIVE100', 'fixed', 100.00, 1000.00, 100.00, null, 500, 0],
      ['WELCOME50', 'fixed', 50.00, 200.00, 50.00, null, 2000, 0],
    ];
    await connection.query(`
      INSERT INTO coupons (code, discount_type, discount_value, min_order_amount, max_discount_amount, expires_at, max_usages, usage_count)
      VALUES ?
    `, [coupons]);

    
    console.log('  Seeding categories...');
    await connection.query('DELETE FROM categories');
    const [catRes] = await connection.query(`
      INSERT INTO categories (name, slug)
      VALUES (?, ?)
    `, ['Electronics', 'electronics']);
    const parentCatId = catRes.insertId;

    const [subCatRes] = await connection.query(`
      INSERT INTO categories (name, slug, parent_id)
      VALUES (?, ?, ?)
    `, ['Smartphones', 'smartphones', parentCatId]);
    const subCatId = subCatRes.insertId;

    
    console.log('  Seeding products and variants catalog...');
    await connection.query('DELETE FROM products');

    
    const [p1Res] = await connection.query(`
      INSERT INTO products (vendor_id, category_id, name, slug, short_description, description, brand, sku, base_price, sale_price, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
    `, [
      vendorId,
      subCatId,
      'Nexus Pro 5G',
      'nexus-pro-5g-177959212',
      'High-performance 5G smartphone with advanced camera arrays.',
      'Experience hyper-speed internet and stellar gaming performance on the brand-new Nexus Pro 5G smartphone catalog.',
      'Nexus',
      'NEXUS-PRO-5G',
      39999.00,
      34999.00,
    ]);
    const p1Id = p1Res.insertId;

    
    const p1v = [
      [p1Id, 'Nexus Pro 5G - Stealth Black (128GB)', 'NEXUS-PRO-STEALTH', 39999.00, 34999.00, 45, 180.00, 'https://res.cloudinary.com/demo/image/upload/v123/phone_black.png'],
      [p1Id, 'Nexus Pro 5G - Frost White (256GB)', 'NEXUS-PRO-FROST', 44999.00, 39999.00, 15, 182.00, 'https://res.cloudinary.com/demo/image/upload/v123/phone_white.png'],
    ];
    await connection.query(`
      INSERT INTO product_variants (product_id, variant_name, sku, price, sale_price, stock, weight, image_url)
      VALUES ?
    `, [p1v]);

    
    const [p2Res] = await connection.query(`
      INSERT INTO products (vendor_id, category_id, name, slug, short_description, description, brand, sku, base_price, sale_price, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
    `, [
      vendorId,
      subCatId,
      'Aero Slim Charger',
      'aero-slim-charger-177959212',
      'Superfast wireless desktop charging dock.',
      'Charges up to 3 compatible smartphones simultaneously with custom safety circuits.',
      'Aero',
      'AERO-SLIM-CHG',
      1999.00,
      1499.00,
    ]);
    const p2Id = p2Res.insertId;

    const p2v = [
      [p2Id, 'Aero Charger Standard', 'AERO-CHG-STD', 1999.00, 1499.00, 120, 80.00, 'https://res.cloudinary.com/demo/image/upload/v123/charger.png'],
    ];
    await connection.query(`
      INSERT INTO product_variants (product_id, variant_name, sku, price, sale_price, stock, weight, image_url)
      VALUES ?
    `, [p2v]);

    
    await connection.query(`
      INSERT INTO product_rank_scores (product_id, organic_score, subscription_boost, ad_bid_score, ctr_score, conversion_score, vendor_rating_score, delivery_score, final_rank_score)
      VALUES 
        (?, 0.80, 0.60, 0.00, 0.90, 0.85, 0.95, 0.98, 0.78),
        (?, 0.70, 0.60, 0.00, 0.80, 0.75, 0.95, 0.98, 0.69)
    `, [p1Id, p2Id]);

    await connection.query('SET FOREIGN_KEY_CHECKS = 1');
    await connection.commit();
    console.log('\nPLATFORM BASELINE COMMERCIAL DATA SEEDED SUCCESSFULLY!');
    console.log('Use the following credentials to authenticate & test integration:');
    console.log('  Admin User  : admin@marketplace.com  / password123');
    console.log('  Customer User: customer@marketplace.com / password123');
    console.log('  Vendor User : vendor@marketplace.com  / password123');
  } catch (error) {
    await connection.rollback();
    console.error('Seeding failed:', error);
    process.exit(1);
  } finally {
    await connection.end();
  }
}

seed();
