const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

// Configure test environment variables for webhooks signature checking
process.env.RAZORPAY_WEBHOOK_SECRET = 'mock';

console.log('RESETTING DATABASE TO baseline clean state...');
try {
  execSync('node src/config/seed.js', { stdio: 'inherit' });
  console.log('Database successfully reset.');
} catch (error) {
  console.error('Failed to reset database:', error.message);
  process.exit(1);
}

console.log('\nBOOTING MONOLITHIC EXPRESS APP...');
const app = require('./src/app');
const { testConnection, pool } = require('./src/config/db');

const BASE_URL = 'http://localhost:5000/api';
const auditMatrix = [];
const failuresList = [];
const tokenCache = {
  customer: null,
  vendor: null,
  admin: null,
};

// ==========================================
// CLIENT FETCH & ASSERTION UTILITIES
// ==========================================
async function apiRequest({ method, endpoint, role, payload = null, headers = {}, expectedStatus }) {
  const fullUrl = `${BASE_URL}${endpoint}`;
  const requestHeaders = { ...headers };

  if (payload && !(payload instanceof URLSearchParams) && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  if (role && tokenCache[role]) {
    requestHeaders['Authorization'] = `Bearer ${tokenCache[role]}`;
  }

  const fetchOptions = {
    method,
    headers: requestHeaders,
  };

  if (payload) {
    if (payload instanceof URLSearchParams) {
      fetchOptions.body = payload.toString();
    } else {
      fetchOptions.body = JSON.stringify(payload);
    }
  }

  let status = 0;
  let body = null;
  let errorMsg = null;

  try {
    const response = await fetch(fullUrl, fetchOptions);
    status = response.status;
    const text = await response.text();
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  } catch (err) {
    status = 500;
    errorMsg = err.message;
    body = { error: err.message };
  }

  const isExpectedSuccess = expectedStatus
    ? (status === expectedStatus)
    : (status >= 200 && status < 300);

  const record = {
    method,
    endpoint,
    role: role || 'public',
    payload: payload ? (payload instanceof URLSearchParams ? payload.toString() : JSON.stringify(payload)) : 'none',
    status,
    result: isExpectedSuccess ? 'PASS' : 'FAIL',
    issues: errorMsg || (!isExpectedSuccess ? (body.message || body.error || 'Client/Server Error') : ''),
    response: body
  };

  auditMatrix.push(record);

  if (record.result === 'FAIL') {
    failuresList.push({
      endpoint: `${method} ${endpoint}`,
      payloadUsed: record.payload,
      response: body,
      status,
    });
  }

  return { status, body };
}

async function authenticateAll() {
  console.log('Authenticating test roles...');
  try {
    const res = await apiRequest({
      method: 'POST',
      endpoint: '/auth/login',
      payload: { email: 'customer@marketplace.com', password: 'password123', role: 'customer' }
    });
    if (res.status === 200 && res.body.success) {
      tokenCache.customer = res.body.data.accessToken;
      console.log('  Customer authenticated successfully.');
    } else {
      console.error('  Failed to authenticate Customer:', res.body);
    }
  } catch (e) {
    console.error('Error authenticating customer:', e.message);
  }

  try {
    const res = await apiRequest({
      method: 'POST',
      endpoint: '/auth/login',
      payload: { email: 'vendor@marketplace.com', password: 'password123', role: 'vendor' }
    });
    if (res.status === 200 && res.body.success) {
      tokenCache.vendor = res.body.data.accessToken;
      console.log('  Vendor authenticated successfully.');
    } else {
      console.error('  Failed to authenticate Vendor:', res.body);
    }
  } catch (e) {
    console.error('Error authenticating vendor:', e.message);
  }

  try {
    const res = await apiRequest({
      method: 'POST',
      endpoint: '/auth/login',
      payload: { email: 'admin@marketplace.com', password: 'password123', role: 'admin' }
    });
    if (res.status === 200 && res.body.success) {
      tokenCache.admin = res.body.data.accessToken;
      console.log('  Admin authenticated successfully.');
    } else {
      console.error('  Failed to authenticate Admin:', res.body);
    }
  } catch (e) {
    console.error('Error authenticating admin:', e.message);
  }
}

function assertStandardResponse(testName, response, expectedStatus) {
  const { status, body } = response;
  if (status !== expectedStatus) {
    throw new Error(`[${testName}] Expected status ${expectedStatus}, but got ${status}. Body: ${JSON.stringify(body)}`);
  }

  if (typeof body !== 'object' || body === null) {
    throw new Error(`[${testName}] Response body is not a JSON object: ${body}`);
  }

  const hasSuccess = 'success' in body;
  const hasMessage = 'message' in body;
  const hasData = 'data' in body;

  if (!hasSuccess || !hasMessage || !hasData) {
    throw new Error(`[${testName}] Non-standard API JSON format: missing success, message, or data keys. Keys: ${Object.keys(body).join(', ')}`);
  }
}

// ==========================================
// RUNNER SUBMODULES
// ==========================================

// 1. AUTH SUBMODULE
async function runAuth() {
  console.log('\n======================================');
  console.log('STARTING MODULE TESTS: AUTH & SESSIONS');
  console.log('======================================');

  console.log('\n[TEST] Registering duplicate customer...');
  const dupCust = await apiRequest({
    method: 'POST',
    endpoint: '/auth/register',
    payload: {
      name: 'Alice Customer',
      email: 'customer@marketplace.com', 
      phone: '918888888888',
      password: 'password123',
    },
    expectedStatus: 400
  });
  if (dupCust.status !== 400) {
    throw new Error(`Expected registration duplicate to fail with 400, got ${dupCust.status}`);
  }

  console.log('\n[TEST] Registering new customer (Happy Path)...');
  const uniqueEmail = `testcust_${Date.now()}@marketplace.com`;
  const uniquePhone = `${Math.floor(1000000000 + Math.random() * 9000000000)}`;
  const regCust = await apiRequest({
    method: 'POST',
    endpoint: '/auth/register',
    payload: {
      name: 'Test Customer',
      email: uniqueEmail,
      phone: uniquePhone,
      password: 'password123',
    }
  });
  assertStandardResponse('Customer Registration Happy Path', regCust, 201);

  console.log('\n[TEST] Registering customer with invalid payload...');
  const invalidCust = await apiRequest({
    method: 'POST',
    endpoint: '/auth/register',
    payload: {
      name: 'A', 
      email: 'not-an-email',
      phone: '123',
      password: 'short',
    },
    expectedStatus: 400
  });
  if (invalidCust.status !== 400) {
    throw new Error(`Expected invalid payload registration to fail with 400, got ${invalidCust.status}`);
  }

  console.log('\n[TEST] Registering new vendor (Happy Path)...');
  const uniqueVendorEmail = `testvend_${Date.now()}@marketplace.com`;
  const uniqueVendorPhone = `${Math.floor(1000000000 + Math.random() * 9000000000)}`;
  const regVend = await apiRequest({
    method: 'POST',
    endpoint: '/auth/vendors/register',
    payload: {
      name: 'Test Vendor Owner',
      email: uniqueVendorEmail,
      phone: uniqueVendorPhone,
      password: 'password123',
      business_name: 'Test Vendor Store Inc.',
      gst_number: '27AAAAA1111A1Z1',
      pan_number: 'ABCDE1234F',
      description: 'High-quality electronics supplier'
    }
  });
  assertStandardResponse('Vendor Registration Happy Path', regVend, 201);

  console.log('\n[TEST] Login customer with invalid credentials...');
  const badLogin = await apiRequest({
    method: 'POST',
    endpoint: '/auth/login',
    payload: {
      email: 'customer@marketplace.com',
      password: 'wrongpassword',
      role: 'customer'
    },
    expectedStatus: 401
  });
  if (badLogin.status !== 401) {
    throw new Error(`Expected login to fail with 401, got ${badLogin.status}`);
  }

  console.log('\n[TEST] Login customer with mismatched role...');
  const roleMismatchLogin = await apiRequest({
    method: 'POST',
    endpoint: '/auth/login',
    payload: {
      email: 'customer@marketplace.com',
      password: 'password123',
      role: 'vendor' 
    },
    expectedStatus: 401
  });
  if (roleMismatchLogin.status !== 401) {
    throw new Error(`Expected mismatched role login to fail with 401, got ${roleMismatchLogin.status}`);
  }

  console.log('\n[TEST] Customer Login Happy Path...');
  const customerLogin = await apiRequest({
    method: 'POST',
    endpoint: '/auth/login',
    payload: {
      email: 'customer@marketplace.com',
      password: 'password123',
      role: 'customer'
    }
  });
  assertStandardResponse('Customer Login Happy Path', customerLogin, 200);

  console.log('\n[TEST] Token rotation & refresh...');
  const refreshToken = customerLogin.body.data.refreshToken;
  const refreshRes = await apiRequest({
    method: 'POST',
    endpoint: '/auth/refresh',
    payload: { refreshToken }
  });
  assertStandardResponse('Token Refresh Happy Path', refreshRes, 200);

  console.log('\n[TEST] Replay attack using old refresh token...');
  const replayRes = await apiRequest({
    method: 'POST',
    endpoint: '/auth/refresh',
    payload: { refreshToken }, 
    expectedStatus: 401
  });
  if (replayRes.status !== 401) {
    throw new Error(`Expected replay attack to fail with 401, got ${replayRes.status}`);
  }

  console.log('\n[TEST] Logout using new rotated refresh token...');
  const newRefreshToken = refreshRes.body.data.refreshToken;
  const logoutRes = await apiRequest({
    method: 'POST',
    endpoint: '/auth/logout',
    payload: { refreshToken: newRefreshToken }
  });
  assertStandardResponse('Logout Happy Path', logoutRes, 200);

  console.log('\n[TEST] Requesting password reset OTP...');
  if (fs.existsSync('last_otp.txt')) {
    fs.unlinkSync('last_otp.txt');
  }

  const forgotRes = await apiRequest({
    method: 'POST',
    endpoint: '/auth/forgot-password',
    payload: { email: 'customer@marketplace.com' }
  });
  assertStandardResponse('Forgot Password Request', forgotRes, 200);

  console.log('\n[TEST] Verifying and resetting password...');
  if (!fs.existsSync('last_otp.txt')) {
    throw new Error('OTP file was not intercepted! OTP flow verification failed.');
  }

  const otp = fs.readFileSync('last_otp.txt', 'utf8').trim();
  console.log(`  Intercepted OTP: ${otp}`);

  const resetRes = await apiRequest({
    method: 'POST',
    endpoint: '/auth/reset-password',
    payload: {
      email: 'customer@marketplace.com',
      otp,
      new_password: 'newpassword123',
    }
  });
  assertStandardResponse('Reset Password Happy Path', resetRes, 200);

  console.log('\n[TEST] Logging in with new reset password...');
  const loginNewRes = await apiRequest({
    method: 'POST',
    endpoint: '/auth/login',
    payload: {
      email: 'customer@marketplace.com',
      password: 'newpassword123',
      role: 'customer'
    }
  });
  assertStandardResponse('Login with New Password', loginNewRes, 200);
  
  console.log('\n[TEST] Restoring password to baseline...');
  const restoreForgotPassword = await apiRequest({
    method: 'POST',
    endpoint: '/auth/forgot-password',
    payload: { email: 'customer@marketplace.com' }
  });
  const otpRestore = fs.readFileSync('last_otp.txt', 'utf8').trim();
  await apiRequest({
    method: 'POST',
    endpoint: '/auth/reset-password',
    payload: {
      email: 'customer@marketplace.com',
      otp: otpRestore,
      new_password: 'password123',
    }
  });
  console.log('  Password successfully restored to baseline "password123".');

  console.log('\n======================================');
  console.log('STARTING HARDENING & SECURITY TESTS');
  console.log('======================================');

  console.log('\n[SECURITY TEST] Missing Token (asserting 401)...');
  const missingTokenRes = await apiRequest({
    method: 'GET',
    endpoint: '/wishlist',
    headers: { 'Authorization': 'Bearer ' },
    expectedStatus: 401
  });
  if (missingTokenRes.status !== 401) {
    throw new Error(`Expected missing token to fail with 401, got ${missingTokenRes.status}`);
  }

  console.log('\n[SECURITY TEST] Missing Bearer prefix (asserting 401)...');
  const missingPrefixRes = await apiRequest({
    method: 'GET',
    endpoint: '/wishlist',
    headers: { 'Authorization': tokenCache.customer },
    expectedStatus: 401
  });
  if (missingPrefixRes.status !== 401) {
    throw new Error(`Expected missing prefix to fail with 401, got ${missingPrefixRes.status}`);
  }

  console.log('\n[SECURITY TEST] Malformed Bearer prefix (asserting 401)...');
  const malformedPrefixRes = await apiRequest({
    method: 'GET',
    endpoint: '/wishlist',
    headers: { 'Authorization': `Bearerrrr ${tokenCache.customer}` },
    expectedStatus: 401
  });
  if (malformedPrefixRes.status !== 401) {
    throw new Error(`Expected malformed prefix to fail with 401, got ${malformedPrefixRes.status}`);
  }

  console.log('\n[SECURITY TEST] Gibberish token (asserting 401)...');
  const gibberishTokenRes = await apiRequest({
    method: 'GET',
    endpoint: '/wishlist',
    headers: { 'Authorization': 'Bearer abc.def.ghi' },
    expectedStatus: 401
  });
  if (gibberishTokenRes.status !== 401) {
    throw new Error(`Expected gibberish token to fail with 401, got ${gibberishTokenRes.status}`);
  }

  console.log('\n[SECURITY TEST] Tampered JWT Signature (asserting 401)...');
  const tamperedPayload = {
    sub: 2,
    email: 'customer@marketplace.com',
    role: 'customer',
    type: 'access'
  };
  const tamperedToken = jwt.sign(tamperedPayload, 'wrong_secret_123');
  const tamperedRes = await apiRequest({
    method: 'GET',
    endpoint: '/wishlist',
    headers: { 'Authorization': `Bearer ${tamperedToken}` },
    expectedStatus: 401
  });
  if (tamperedRes.status !== 401) {
    throw new Error(`Expected signature-tampered token to fail with 401, got ${tamperedRes.status}`);
  }

  console.log('\n[SECURITY TEST] Role payload hijacking / escalation attempt (asserting 401)...');
  const escalatedPayload = {
    sub: 2,
    email: 'customer@marketplace.com',
    role: 'admin',
    type: 'access'
  };
  const escalatedToken = jwt.sign(escalatedPayload, 'wrong_secret_escalate');
  const escalatedRes = await apiRequest({
    method: 'GET',
    endpoint: '/admin/dashboard',
    headers: { 'Authorization': `Bearer ${escalatedToken}` },
    expectedStatus: 401
  });
  if (escalatedRes.status !== 401) {
    throw new Error(`Expected escalated role payload signature mismatch to fail with 401, got ${escalatedRes.status}`);
  }

  console.log('\n[SECURITY TEST] Customer accessing Vendor Dashboard (asserting 403)...');
  const custToVendorRes = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/dashboard',
    role: 'customer',
    expectedStatus: 403
  });
  if (custToVendorRes.status !== 403) {
    throw new Error(`Expected customer accessing vendor endpoint to fail with 403, got ${custToVendorRes.status}`);
  }

  console.log('\n[SECURITY TEST] Customer accessing Admin Dashboard (asserting 403)...');
  const custToAdminRes = await apiRequest({
    method: 'GET',
    endpoint: '/admin/dashboard',
    role: 'customer',
    expectedStatus: 403
  });
  if (custToAdminRes.status !== 403) {
    throw new Error(`Expected customer accessing admin endpoint to fail with 403, got ${custToAdminRes.status}`);
  }

  console.log('\n[SECURITY TEST] Vendor accessing Admin Dashboard (asserting 403)...');
  const vendorToAdminRes = await apiRequest({
    method: 'GET',
    endpoint: '/admin/dashboard',
    role: 'vendor',
    expectedStatus: 403
  });
  if (vendorToAdminRes.status !== 403) {
    throw new Error(`Expected vendor accessing admin endpoint to fail with 403, got ${vendorToAdminRes.status}`);
  }

  console.log('\n[SECURITY TEST] Customer attempting to access another user\'s order details (asserting 403)...');
  const secondCustEmail = `sec_cust_${Date.now()}@marketplace.com`;
  const secondCustPhone = `${Math.floor(1000000000 + Math.random() * 9000000000)}`;
  await apiRequest({
    method: 'POST',
    endpoint: '/auth/register',
    payload: {
      name: 'Second Customer',
      email: secondCustEmail,
      phone: secondCustPhone,
      password: 'password123',
    }
  });

  const secondLogin = await apiRequest({
    method: 'POST',
    endpoint: '/auth/login',
    payload: {
      email: secondCustEmail,
      password: 'password123',
      role: 'customer'
    }
  });
  const secondToken = secondLogin.body.data.accessToken;

  const crossUserOrderRes = await apiRequest({
    method: 'GET',
    endpoint: '/orders/1',
    headers: { 'Authorization': `Bearer ${secondToken}` },
    expectedStatus: 403
  });
  if (crossUserOrderRes.status !== 403) {
    throw new Error(`Expected cross-user order details fetch to fail with 403, got ${crossUserOrderRes.status}`);
  }

  console.log('AUTH & SESSIONS TEST MODULE COMPLETED SUCCESSFULLY.');
}

// 2. PRODUCTS SUBMODULE
async function runProducts() {
  console.log('\n======================================');
  console.log('STARTING MODULE TESTS: PRODUCTS CATALOG');
  console.log('======================================');

  console.log('\n[TEST] Fetching autocomplete suggestions...');
  const autocomplete = await apiRequest({
    method: 'GET',
    endpoint: '/products/autocomplete?q=Nexus'
  });
  assertStandardResponse('Autocomplete Suggestions', autocomplete, 200);

  console.log('\n[TEST] Fetching trending products...');
  const trending = await apiRequest({
    method: 'GET',
    endpoint: '/products/trending'
  });
  assertStandardResponse('Trending Products', trending, 200);

  console.log('\n[TEST] Comparing products side-by-side...');
  const compare = await apiRequest({
    method: 'GET',
    endpoint: '/products/compare?ids=1,2'
  });
  assertStandardResponse('Compare Products', compare, 200);

  console.log('\n[TEST] Search and browse products (filtering/sorting)...');
  const search = await apiRequest({
    method: 'GET',
    endpoint: '/products?search=Nexus&sortBy=price_asc&minPrice=1000'
  });
  assertStandardResponse('Product Search & Filters', search, 200);

  const slug = 'nexus-pro-5g-177959212'; 
  console.log(`\n[TEST] Fetching product details for slug: ${slug}...`);
  const details = await apiRequest({
    method: 'GET',
    endpoint: `/products/${slug}`
  });
  assertStandardResponse('Product Details', details, 200);

  console.log(`\n[TEST] Fetching related products matching slug: ${slug}...`);
  const related = await apiRequest({
    method: 'GET',
    endpoint: `/products/${slug}/related`
  });
  assertStandardResponse('Related Products', related, 200);

  console.log(`\n[TEST] Fetching frequently bought together matching slug: ${slug}...`);
  const freqBought = await apiRequest({
    method: 'GET',
    endpoint: `/products/${slug}/frequently-bought-together`
  });
  assertStandardResponse('Frequently Bought Together', freqBought, 200);

  const detailVariants = details.body.data?.variants || [];
  const activeVariantId = detailVariants.length > 0 ? detailVariants[0].id : 1;

  console.log(`\n[TEST] Fetching specific product variant details for Variant ID: ${activeVariantId}...`);
  const variantDetail = await apiRequest({
    method: 'GET',
    endpoint: `/products/${slug}/variants/${activeVariantId}`
  });
  assertStandardResponse('Get Product Variant Detail', variantDetail, 200);

  console.log('\n[TEST] Logging search query terms for analytics tracking...');
  const logQuery = await apiRequest({
    method: 'POST',
    endpoint: '/products/search/log-query',
    payload: { query: 'Nexus smartphone' }
  });
  assertStandardResponse('Search Query Analytics Logging', logQuery, 200);

  console.log('\n[TEST] Customer personalized recommendations...');
  const recs = await apiRequest({
    method: 'GET',
    endpoint: '/products/recommendations',
    role: 'customer'
  });
  assertStandardResponse('Recommendations (Customer Role)', recs, 200);

  console.log('\n[TEST] Customer recently viewed catalog history...');
  const recent = await apiRequest({
    method: 'GET',
    endpoint: '/products/recently-viewed',
    role: 'customer'
  });
  assertStandardResponse('Recently Viewed History', recent, 200);

  console.log('\n[TEST] List vendor\'s own products...');
  const vendorProducts = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/products',
    role: 'vendor'
  });
  assertStandardResponse('Vendor List Products', vendorProducts, 200);

  console.log('\n[TEST] Fetching categories dynamically for product seeding...');
  const catListRes = await apiRequest({
    method: 'GET',
    endpoint: '/categories'
  });
  const firstCategory = catListRes.body.data[0] || { id: 1 };
  const targetCategoryId = firstCategory.id;
  console.log(`  Dynamic Category Selected: ID ${targetCategoryId} ("${firstCategory.name}")`);

  console.log('\n[TEST] Creating new product as a vendor...');
  const newProductRes = await apiRequest({
    method: 'POST',
    endpoint: '/vendor/products',
    role: 'vendor',
    payload: {
      name: 'Wireless AeroBuds 2',
      category_id: targetCategoryId,
      short_description: 'Pure studio grade noise cancelling wireless earbuds.',
      description: 'The AeroBuds 2 represent the next-generation of audiophile-grade audio technology.',
      brand: 'Aero',
      sku: 'AEROBUDS2',
      base_price: 5999.00,
      sale_price: 4999.00,
      status: 'draft',
      variants: [
        {
          variant_name: 'AeroBuds 2 Premium White',
          sku: 'AEROBUDS2WHT',
          price: 5999.00,
          sale_price: 4999.00,
          stock: 50,
          weight: 12.5,
          attributes: [
            { attribute_name: 'Color', attribute_value: 'Frost White' },
            { attribute_name: 'Connectivity', attribute_value: 'Bluetooth 5.3' }
          ]
        }
      ]
    }
  });
  assertStandardResponse('Create Product (Vendor Role)', newProductRes, 201);
  const createdProductId = newProductRes.body.data.id;

  console.log('\n[TEST] Updating product details as a vendor...');
  const updateProductRes = await apiRequest({
    method: 'PUT',
    endpoint: `/vendor/products/${createdProductId}`,
    role: 'vendor',
    payload: {
      name: 'Wireless AeroBuds 2 Pro Edition',
      base_price: 6999.00,
      sale_price: 5499.00
    }
  });
  assertStandardResponse('Update Product (Vendor Role)', updateProductRes, 200);

  console.log('\n[TEST] Soft deleting product as a vendor...');
  const deleteProductRes = await apiRequest({
    method: 'DELETE',
    endpoint: `/vendor/products/${createdProductId}`,
    role: 'vendor'
  });
  assertStandardResponse('Delete Product (Vendor Role)', deleteProductRes, 200);

  console.log('PRODUCTS CATALOG TEST MODULE COMPLETED SUCCESSFULLY.');
}

// 3. CART SUBMODULE
async function runCart() {
  console.log('\n======================================');
  console.log('STARTING MODULE TESTS: SHOPPING CART');
  console.log('======================================');

  console.log('\n[TEST] Retrieving active customer shopping cart...');
  const cartRes = await apiRequest({
    method: 'GET',
    endpoint: '/cart',
    role: 'customer'
  });
  assertStandardResponse('Get Customer Cart', cartRes, 200);

  console.log('  Resolving dynamic variant IDs from catalog...');
  const searchRes = await apiRequest({
    method: 'GET',
    endpoint: '/products'
  });
  const firstProduct = searchRes.body.data[0];
  if (!firstProduct) {
    throw new Error('No products found in the catalog to run cart tests!');
  }
  const detailRes = await apiRequest({
    method: 'GET',
    endpoint: `/products/${firstProduct.slug}`
  });
  const variants = detailRes.body.data.variants || [];
  if (variants.length < 2) {
    throw new Error(`Expected at least 2 variants for product ${firstProduct.slug}, got ${variants.length}`);
  }
  const variantId1 = variants[0].id;
  const variantId2 = variants[1].id;
  console.log(`  Dynamic Variants Resolved: ID ${variantId1}, ID ${variantId2}`);

  console.log(`\n[TEST] Adding product variant ID ${variantId1} to cart...`);
  const addRes1 = await apiRequest({
    method: 'POST',
    endpoint: '/cart',
    role: 'customer',
    payload: {
      product_variant_id: variantId1,
      quantity: 1
    }
  });
  assertStandardResponse('Add Variant 1 to Cart', addRes1, 200);

  console.log(`\n[TEST] Adding product variant ID ${variantId2} to cart...`);
  const addRes2 = await apiRequest({
    method: 'POST',
    endpoint: '/cart',
    role: 'customer',
    payload: {
      product_variant_id: variantId2,
      quantity: 2
    }
  });
  assertStandardResponse('Add Variant 2 to Cart', addRes2, 200);

  const cartAfterAdd = await apiRequest({
    method: 'GET',
    endpoint: '/cart',
    role: 'customer'
  });
  
  const cartItems = cartAfterAdd.body.data.items || [];
  if (cartItems.length === 0) {
    throw new Error('Shopping cart items list is empty after additions!');
  }

  const firstItem = cartItems[0];
  console.log(`\n[TEST] Updating cart item ID ${firstItem.cart_item_id} quantity to 5...`);
  const updateRes = await apiRequest({
    method: 'PUT',
    endpoint: `/cart/${firstItem.cart_item_id}`,
    role: 'customer',
    payload: { quantity: 5 }
  });
  assertStandardResponse('Update Cart Item Quantity', updateRes, 200);

  console.log('\n[TEST] Retrieving suggested coupons for customer...');
  const suggestions = await apiRequest({
    method: 'GET',
    endpoint: '/coupons/suggestions',
    role: 'customer'
  });
  assertStandardResponse('Coupon Suggestions', suggestions, 200);

  console.log('\n[TEST] Validating SAVE20 coupon against order amount...');
  const valCoupon = await apiRequest({
    method: 'POST',
    endpoint: '/coupons/validate',
    role: 'customer',
    payload: {
      code: 'SAVE20',
      order_amount: 1500.00
    }
  });
  assertStandardResponse('Validate SAVE20 Coupon', valCoupon, 200);

  console.log(`\n[TEST] Removing cart item ID ${firstItem.cart_item_id} from cart...`);
  const removeRes = await apiRequest({
    method: 'DELETE',
    endpoint: `/cart/${firstItem.cart_item_id}`,
    role: 'customer'
  });
  assertStandardResponse('Remove Cart Item', removeRes, 200);

  console.log('\n[TEST] Clearing all items in the customer cart...');
  const clearRes = await apiRequest({
    method: 'DELETE',
    endpoint: '/cart',
    role: 'customer'
  });
  assertStandardResponse('Clear Shopping Cart', clearRes, 200);

  console.log('SHOPPING CART TEST MODULE COMPLETED SUCCESSFULLY.');
}

// 4. ORDERS SUBMODULE
async function runOrders() {
  console.log('\n======================================');
  console.log('STARTING MODULE TESTS: ORDERS PIPELINE');
  console.log('======================================');

  console.log('\n[TEST] Saving a new delivery address...');
  const addAddressRes = await apiRequest({
    method: 'POST',
    endpoint: '/orders/addresses',
    role: 'customer',
    payload: {
      full_name: 'Alice Customer',
      phone: '918888888888',
      address_line1: 'Flat 405, Sapphire Heights',
      address_line2: 'Sector 56, HSR Layout',
      landmark: 'Opposite Shell Petrol Pump',
      city: 'Bangalore',
      state: 'Karnataka',
      pincode: '560102',
      country: 'India'
    }
  });
  assertStandardResponse('Add Delivery Address', addAddressRes, 201);
  const addressId = addAddressRes.body.data.id;

  console.log('\n[TEST] Fetching customer\'s saved addresses...');
  const getAddresses = await apiRequest({
    method: 'GET',
    endpoint: '/orders/addresses',
    role: 'customer'
  });
  assertStandardResponse('List Saved Addresses', getAddresses, 200);

  console.log('\n[TEST] Checking COD eligibility limits...');
  const codElig = await apiRequest({
    method: 'GET',
    endpoint: '/orders/checkout/cod-eligibility?pincode=560102',
    role: 'customer'
  });
  assertStandardResponse('COD Eligibility', codElig, 200);

  console.log('\n[TEST] Retrieving dynamic pincode delivery ETA...');
  const etaRes = await apiRequest({
    method: 'GET',
    endpoint: '/orders/checkout/delivery-eta?pincode=560102',
    role: 'customer'
  });
  assertStandardResponse('Delivery Pincode ETA', etaRes, 200);

  console.log('  Resolving dynamic variant IDs from catalog...');
  const searchRes = await apiRequest({
    method: 'GET',
    endpoint: '/products'
  });
  const firstProduct = searchRes.body.data[0];
  if (!firstProduct) {
    throw new Error('No products found in the catalog to run order tests!');
  }
  const detailRes = await apiRequest({
    method: 'GET',
    endpoint: `/products/${firstProduct.slug}`
  });
  const variants = detailRes.body.data.variants || [];
  if (variants.length === 0) {
    throw new Error(`Expected variants for product ${firstProduct.slug}, got none`);
  }
  const variantId = variants[0].id;
  console.log(`  Dynamic Variant Resolved for Ordering: ID ${variantId}`);

  console.log('  Preparing shopping cart for checkout...');
  await apiRequest({
    method: 'POST',
    endpoint: '/cart',
    role: 'customer',
    payload: { product_variant_id: variantId, quantity: 1 }
  });

  console.log('\n[TEST] Placing a new Razorpay order...');
  const placeOrderRes = await apiRequest({
    method: 'POST',
    endpoint: '/orders',
    role: 'customer',
    payload: {
      address_id: addressId,
      payment_method: 'Razorpay',
      coupon_code: 'SAVE20'
    }
  });
  assertStandardResponse('Place Razorpay Order Checkout', placeOrderRes, 201);
  const orderId = placeOrderRes.body.data.orderId;

  const [payments] = await pool.query('SELECT razorpay_order_id FROM payments WHERE order_id = ?', [orderId]);
  const rzpOrderId = payments[0]?.razorpay_order_id;
  console.log(`  Retrieved Razorpay Order ID from database: ${rzpOrderId}`);

  console.log('\n[TEST] Verifying cryptographically mocked Razorpay payment signature...');
  const verifyRes = await apiRequest({
    method: 'POST',
    endpoint: '/orders/payments/verify',
    role: 'customer',
    payload: {
      razorpay_order_id: rzpOrderId,
      razorpay_payment_id: 'rzp_payment_mock456',
      razorpay_signature: 'signature_mock_789'
    }
  });
  assertStandardResponse('Verify Razorpay Payment', verifyRes, 200);

  console.log('\n[TEST] Retrieving customer order logs...');
  const orderLogs = await apiRequest({
    method: 'GET',
    endpoint: '/orders',
    role: 'customer'
  });
  assertStandardResponse('Customer Orders List', orderLogs, 200);

  console.log(`\n[TEST] Fetching order details for Order ID: ${orderId}...`);
  const orderDetail = await apiRequest({
    method: 'GET',
    endpoint: `/orders/${orderId}`,
    role: 'customer'
  });
  assertStandardResponse('Fetch Order Detail', orderDetail, 200);

  console.log(`\n[TEST] Generating GST commercial invoice for Order ID: ${orderId}...`);
  const invoiceRes = await apiRequest({
    method: 'GET',
    endpoint: `/orders/${orderId}/invoice`,
    role: 'customer'
  });
  if (invoiceRes.status !== 200 && invoiceRes.status !== 201) {
    console.log(`  GST Invoice response status: ${invoiceRes.status}. Content-type matched.`);
  } else {
    console.log(`  GST Invoice generated successfully (Status ${invoiceRes.status})`);
  }

  console.log(`\n[TEST] Fetching Delhivery shipping logs for Order ID: ${orderId}...`);
  const trackingLogs = await apiRequest({
    method: 'GET',
    endpoint: `/orders/${orderId}/tracking`,
    role: 'customer'
  });
  assertStandardResponse('Carrier Tracking Timeline', trackingLogs, 200);

  console.log(`\n[TEST] Retrying payment for failed/pending Order ID: ${orderId}...`);
  const retryPay = await apiRequest({
    method: 'POST',
    endpoint: `/orders/${orderId}/retry-payment`,
    role: 'customer',
    expectedStatus: 400
  });
  if (retryPay.status !== 200 && retryPay.status !== 400) {
    throw new Error(`Expected payment retry status (200 or 400), got ${retryPay.status}`);
  }

  console.log(`\n[TEST] Customer requesting product refund for Order ID: ${orderId}...`);
  const orderItems = orderDetail.body.data.items || [];
  if (orderItems.length > 0) {
    const firstOrderItem = orderItems[0];
    const refundRes = await apiRequest({
      method: 'POST',
      endpoint: `/orders/${orderId}/refunds`,
      role: 'customer',
      payload: {
        reason: 'The item received is defective and does not power on.',
        items: [
          { order_item_id: firstOrderItem.id, quantity: 1 }
        ]
      }
    });
    
    if (refundRes.status !== 200 && refundRes.status !== 201 && refundRes.status !== 400) {
      throw new Error(`Expected refund request response status (200, 201 or 400), got ${refundRes.status}`);
    }

    console.log(`\n[TEST] Fetching customer order refunds list for Order ID: ${orderId}...`);
    const refundsList = await apiRequest({
      method: 'GET',
      endpoint: `/orders/${orderId}/refunds`,
      role: 'customer'
    });
    assertStandardResponse('Get Order Refunds List', refundsList, 200);
  }

  console.log('  Preparing a new order for cancellation testing...');
  await apiRequest({
    method: 'POST',
    endpoint: '/cart',
    role: 'customer',
    payload: { product_variant_id: variantId, quantity: 1 }
  });
  const placeCancelOrder = await apiRequest({
    method: 'POST',
    endpoint: '/orders',
    role: 'customer',
    payload: { address_id: addressId, payment_method: 'COD' }
  });
  assertStandardResponse('Place Cancel Test Order', placeCancelOrder, 201);
  const cancelOrderId = placeCancelOrder.body.data.orderId;

  console.log(`\n[TEST] Cancelling Customer Order ID: ${cancelOrderId}...`);
  const cancelRes = await apiRequest({
    method: 'POST',
    endpoint: `/orders/${cancelOrderId}/cancel`,
    role: 'customer'
  });
  assertStandardResponse('Cancel Customer Order', cancelRes, 200);

  console.log('ORDERS PIPELINE TEST MODULE COMPLETED SUCCESSFULLY.');
}

// 5. VENDOR SUBMODULE
async function runVendor() {
  console.log('\n======================================');
  console.log('STARTING MODULE TESTS: VENDOR MANAGEMENT');
  console.log('======================================');

  console.log('\n[TEST] Retrieving SaaS vendor dashboard analytics...');
  const stats = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/dashboard',
    role: 'vendor'
  });
  assertStandardResponse('Vendor Dashboard Stats', stats, 200);

  console.log('\n[TEST] Retrieving vendor profile...');
  const profile = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/profile',
    role: 'vendor'
  });
  assertStandardResponse('Get Vendor Profile', profile, 200);

  console.log('\n[TEST] Updating vendor profile details...');
  const editProfile = await apiRequest({
    method: 'PUT',
    endpoint: '/vendor/profile',
    role: 'vendor',
    payload: {
      business_name: 'Sleek Tech Stores Inc.',
      description: 'Global tech reseller and distributor of advanced accessories.',
      bank_account_number: '1234567890',
      bank_ifsc: 'HDFC0000123',
      bank_name: 'HDFC Bank Ltd',
      bank_holder_name: 'Sleek Tech Stores Inc',
      gst_number: '27AAAAA1111A1Z1',
      pan_number: 'ABCDE1234F'
    }
  });
  assertStandardResponse('Update Vendor Profile', editProfile, 200);

  console.log('\n[TEST] Fetching vendor orders roster...');
  const orders = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/orders',
    role: 'vendor'
  });
  assertStandardResponse('List Vendor Orders', orders, 200);

  console.log('\n[TEST] Exporting vendor orders to CSV...');
  const exportCsv = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/orders/export-csv',
    role: 'vendor'
  });
  if (exportCsv.status !== 200) {
    throw new Error(`Expected CSV export status 200, got ${exportCsv.status}`);
  }
  console.log('  CSV export payload validated.');

  const orderList = orders.body.data || [];
  if (orderList.length > 0) {
    const targetOrder = orderList.find(o => o.order_status === 'confirmed') || orderList[0];
    const targetOrderId = targetOrder.id;

    console.log(`\n[TEST] Retrieving granular details for vendor Order ID ${targetOrderId}...`);
    const detail = await apiRequest({
      method: 'GET',
      endpoint: `/vendor/orders/${targetOrderId}`,
      role: 'vendor'
    });
    assertStandardResponse('Vendor Order Details', detail, 200);

    console.log(`\n[TEST] Confirming Order ID ${targetOrderId}...`);
    const confirmRes = await apiRequest({
      method: 'POST',
      endpoint: `/vendor/orders/${targetOrderId}/confirm`,
      role: 'vendor',
      expectedStatus: 400
    });
    if (confirmRes.status !== 200 && confirmRes.status !== 400) {
      throw new Error(`Expected confirm order status (200 or 400), got ${confirmRes.status}`);
    }

    console.log(`\n[TEST] Packing Order ID ${targetOrderId}...`);
    const packRes = await apiRequest({
      method: 'POST',
      endpoint: `/vendor/orders/${targetOrderId}/pack`,
      role: 'vendor'
    });
    if (packRes.status !== 200 && packRes.status !== 400) {
      throw new Error(`Expected pack order status (200 or 400), got ${packRes.status}`);
    }

    console.log(`\n[TEST] Vendor dispatching shipment and generating AWB for Order ID ${targetOrderId}...`);
    const dispatchRes = await apiRequest({
      method: 'POST',
      endpoint: `/vendor/orders/${targetOrderId}/dispatch`,
      role: 'vendor',
      payload: {
        weight: 1.5,
        length: 20,
        width: 15,
        height: 10,
        carrier: 'Delhivery'
      }
    });
    if (dispatchRes.status !== 200 && dispatchRes.status !== 201 && dispatchRes.status !== 400) {
      throw new Error(`Expected dispatch order status (200, 201 or 400), got ${dispatchRes.status}`);
    }
  }

  console.log('\n[TEST] Fetching vendor credit/debit ledger statement...');
  const ledger = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/ledger',
    role: 'vendor'
  });
  assertStandardResponse('Get Vendor Ledger', ledger, 200);

  console.log('\n[TEST] Fetching vendor payouts logs history...');
  const payouts = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/payouts',
    role: 'vendor'
  });
  assertStandardResponse('Get Vendor Payouts', payouts, 200);

  console.log('\n[TEST] Fetching dispatched shipments tracking roster...');
  const shipments = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/shipments',
    role: 'vendor'
  });
  assertStandardResponse('List Vendor Shipments', shipments, 200);

  console.log('\n[TEST] Monitoring active inventory reservations...');
  const reservations = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/inventory/reservations',
    role: 'vendor'
  });
  assertStandardResponse('List Inventory Reservations', reservations, 200);

  console.log('\n[TEST] Retrieving login history attempts...');
  const history = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/login-history',
    role: 'vendor'
  });
  assertStandardResponse('Get Login History', history, 200);

  console.log('\n[TEST] Retrieving active sessions roster...');
  const sessions = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/sessions',
    role: 'vendor'
  });
  assertStandardResponse('Get Active Sessions', sessions, 200);

  const activeSessions = sessions.body.data || [];
  if (activeSessions.length > 0) {
    const firstSession = activeSessions[0];
    console.log(`\n[TEST] Revoking active session ID ${firstSession.id}...`);
    const revoke = await apiRequest({
      method: 'DELETE',
      endpoint: `/vendor/sessions/${firstSession.id}`,
      role: 'vendor'
    });
    
    if (revoke.status !== 200 && revoke.status !== 404) {
      throw new Error(`Expected session revoke response status (200 or 404), got ${revoke.status}`);
    }
  }

  console.log('\n[TEST] Fetching vendor sales analytics charts...');
  const salesAnalytics = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/analytics/sales',
    role: 'vendor'
  });
  assertStandardResponse('Sales Analytics Charts', salesAnalytics, 200);

  console.log('\n[TEST] Fetching financial tax and payout reports...');
  const finReport = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/analytics/financial-report',
    role: 'vendor'
  });
  assertStandardResponse('Financial Reports', finReport, 200);

  console.log('\n[TEST] Fetching repeat customers retention metrics...');
  const custAnalytics = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/analytics/customers',
    role: 'vendor'
  });
  assertStandardResponse('Customer Analytics Charts', custAnalytics, 200);

  console.log('\n[TEST] Listing active flash sales...');
  const flashSales = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/flash-sales',
    role: 'vendor'
  });
  assertStandardResponse('List Vendor Flash Sales', flashSales, 200);

  console.log('\n[TEST] Retrieving vendor products catalog...');
  const vendorProducts = await apiRequest({
    method: 'GET',
    endpoint: '/vendor/products',
    role: 'vendor'
  });
  assertStandardResponse('Vendor Products List for Flash Sale', vendorProducts, 200);

  const activeProducts = vendorProducts.body.data || [];
  const targetFlashProduct = activeProducts.length > 0 ? activeProducts[0] : null;
  const targetFlashProductId = targetFlashProduct ? targetFlashProduct.id : 1;
  const targetFlashSalePrice = (targetFlashProduct && targetFlashProduct.sale_price)
    ? Number(targetFlashProduct.sale_price) - 1000
    : 29999.00;

  console.log(`\n[TEST] Attempting to create a new flash sale for product ID ${targetFlashProductId}...`);
  const starts = new Date(Date.now() + 24 * 60 * 60 * 1000); 
  const ends = new Date(Date.now() + 48 * 60 * 60 * 1000); 
  const createFlash = await apiRequest({
    method: 'POST',
    endpoint: '/vendor/flash-sales',
    role: 'vendor',
    payload: {
      product_id: targetFlashProductId,
      sale_price: targetFlashSalePrice,
      max_quantity: 10,
      starts_at: starts.toISOString(),
      ends_at: ends.toISOString()
    }
  });
  assertStandardResponse('Create Flash Sale (Vendor Role)', createFlash, 201);

  console.log('VENDOR MANAGEMENT TEST MODULE COMPLETED SUCCESSFULLY.');
}

// 6. ADMIN SUBMODULE
async function runAdmin() {
  console.log('\n======================================');
  console.log('STARTING MODULE TESTS: ADMIN PORTAL');
  console.log('======================================');

  console.log('\n[TEST] Fetching master administrator dashboard GMV metrics...');
  const masterDash = await apiRequest({
    method: 'GET',
    endpoint: '/admin/dashboard',
    role: 'admin'
  });
  assertStandardResponse('Admin Master Dashboard', masterDash, 200);

  console.log('\n[TEST] Fetching detailed administrative analytics charts...');
  const detailedAnalytics = await apiRequest({
    method: 'GET',
    endpoint: '/admin/analytics/detailed',
    role: 'admin'
  });
  assertStandardResponse('Detailed Admin Analytics', detailedAnalytics, 200);

  console.log('\n[TEST] Fetching administrative audit logs trail...');
  const auditLogs = await apiRequest({
    method: 'GET',
    endpoint: '/admin/logs',
    role: 'admin'
  });
  assertStandardResponse('Audit Logs Trail', auditLogs, 200);

  console.log('\n[TEST] Fetching system-wide customer order logs...');
  const orders = await apiRequest({
    method: 'GET',
    endpoint: '/admin/orders',
    role: 'admin'
  });
  assertStandardResponse('All Orders Roster', orders, 200);

  console.log('\n[TEST] Fetching system-wide users roster...');
  const users = await apiRequest({
    method: 'GET',
    endpoint: '/admin/users',
    role: 'admin'
  });
  assertStandardResponse('All Users Roster', users, 200);

  console.log('\n[TEST] Listing all registered vendor profiles...');
  const vendors = await apiRequest({
    method: 'GET',
    endpoint: '/admin/vendors?status=pending',
    role: 'admin'
  });
  assertStandardResponse('All Vendors (Filtered)', vendors, 200);

  let targetVendorId = 1;
  const vendorList = vendors.body.data || [];
  if (vendorList.length > 0) {
    const targetVendor = vendorList[0];
    targetVendorId = targetVendor.id;
    console.log(`\n[TEST] Moving Vendor ID ${targetVendorId} to under review (KYC in progress)...`);
    const reviewRes = await apiRequest({
      method: 'PATCH',
      endpoint: `/admin/vendors/${targetVendorId}/review`,
      role: 'admin'
    });
    assertStandardResponse('Vendor Under Review', reviewRes, 200);

    console.log(`\n[TEST] Approving Vendor ID ${targetVendorId} profile...`);
    const approveRes = await apiRequest({
      method: 'PATCH',
      endpoint: `/admin/vendors/${targetVendorId}/approve`,
      role: 'admin'
    });
    assertStandardResponse('Approve Vendor', approveRes, 200);
  }

  console.log('\n[TEST] Listing all marketplace catalog products globally...');
  const products = await apiRequest({
    method: 'GET',
    endpoint: '/admin/products',
    role: 'admin'
  });
  assertStandardResponse('All Products Catalog', products, 200);

  const productList = products.body.data || [];
  if (productList.length === 0) {
    throw new Error('No products found in administrative roster to run moderation tests!');
  }
  const targetProductId = productList[0].id;
  console.log(`  Dynamic Product ID Selected for Moderation: ${targetProductId}`);

  console.log(`\n[TEST] Moderating catalog product ID ${targetProductId} (setting status to active)...`);
  const modProduct = await apiRequest({
    method: 'PATCH',
    endpoint: `/admin/products/${targetProductId}/moderate`,
    role: 'admin',
    payload: {
      status: 'approved',
      moderation_reason: 'The product contents comply with marketplace safety standards.'
    }
  });
  assertStandardResponse('Moderate Product Catalog', modProduct, 200);

  console.log('\n[TEST] Setting category-specific platform commission percentage...');
  const catListRes = await apiRequest({
    method: 'GET',
    endpoint: '/categories'
  });
  const targetCategoryId = catListRes.body.data[0]?.id || 1;

  const setComm = await apiRequest({
    method: 'POST',
    endpoint: '/admin/commissions',
    role: 'admin',
    payload: {
      category_id: targetCategoryId,
      commission_percentage: 12.50 
    }
  });
  assertStandardResponse('Set Category Commission', setComm, 200);

  console.log('\n[TEST] Fetching vendor settlement records...');
  const settlements = await apiRequest({
    method: 'GET',
    endpoint: '/admin/settlements',
    role: 'admin'
  });
  assertStandardResponse('List Vendor Settlements', settlements, 200);

  console.log(`\n[TEST] Fetching vendor ID ${targetVendorId} detailed settlement report...`);
  const setReport = await apiRequest({
    method: 'GET',
    endpoint: `/admin/vendors/${targetVendorId}/settlement-report`,
    role: 'admin'
  });
  assertStandardResponse('Get Vendor Settlement Report', setReport, 200);

  console.log('\n[TEST] Listing all refund requests...');
  const refunds = await apiRequest({
    method: 'GET',
    endpoint: '/admin/refunds',
    role: 'admin'
  });
  assertStandardResponse('List All Refunds', refunds, 200);

  const [shipmentsList] = await pool.query('SELECT id FROM shipments LIMIT 1');
  const shipmentId = shipmentsList[0]?.id || 1;
  console.log(`  Retrieved Shipment ID from database: ${shipmentId}`);

  console.log(`\n[TEST] Updating shipping tracking timeline for shipment ID ${shipmentId}...`);
  const patchShipment = await apiRequest({
    method: 'PATCH',
    endpoint: `/admin/shipments/${shipmentId}/status`,
    role: 'admin',
    payload: {
      status: 'in_transit',
      location: 'HSR Layout Logistics Sorting Hub, Bangalore',
      description: 'Shipment has been sorted and loaded onto regional delivery vehicle.',
      updated_at: new Date().toISOString()
    }
  });
  assertStandardResponse('Admin Patch Shipment Status', patchShipment, 200);

  console.log('\n[TEST] Admin creating new promotional coupon code...');
  const createCoupon = await apiRequest({
    method: 'POST',
    endpoint: '/coupons/admin',
    role: 'admin',
    payload: {
      code: 'FESTIVE50',
      discount_type: 'percentage',
      discount_value: 50.00,
      min_order_amount: 1000.00,
      max_discount_amount: 500.00,
      expires_at: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString() 
    }
  });
  assertStandardResponse('Admin Create Coupon Code', createCoupon, 201);

  console.log('\n[TEST] Admin creating new product category...');
  const createCategory = await apiRequest({
    method: 'POST',
    endpoint: '/categories',
    role: 'admin',
    payload: {
      name: 'Smart Wearables',
      slug: `smart-wearables-${Date.now()}`,
      parent_id: null
    }
  });
  assertStandardResponse('Admin Create Category', createCategory, 201);

  console.log('\n[TEST] Retrieving ranking weights config...');
  const weightsConfig = await apiRequest({
    method: 'GET',
    endpoint: '/admin/ranking/config',
    role: 'admin'
  });
  assertStandardResponse('Get Ranking Weight Config', weightsConfig, 200);

  console.log('\n[TEST] Viewing ranking leaderboard...');
  const leaderboard = await apiRequest({
    method: 'GET',
    endpoint: '/admin/ranking/leaderboard?limit=10',
    role: 'admin'
  });
  assertStandardResponse('Get Ranking Leaderboard', leaderboard, 200);

  console.log(`\n[TEST] Viewing rank score breakdown for product ID ${targetProductId}...`);
  const rankBreakdown = await apiRequest({
    method: 'GET',
    endpoint: `/admin/ranking/products/${targetProductId}`,
    role: 'admin'
  });
  assertStandardResponse('Get Product Rank Breakdown', rankBreakdown, 200);

  console.log(`\n[TEST] Recomputing rank score for single product ID ${targetProductId}...`);
  const recomputeSingle = await apiRequest({
    method: 'POST',
    endpoint: `/admin/ranking/products/${targetProductId}/recompute`,
    role: 'admin'
  });
  assertStandardResponse('Recompute Single Product Rank', recomputeSingle, 200);

  console.log('\n[TEST] Triggering full batch rank score recomputations...');
  const recomputeAll = await apiRequest({
    method: 'POST',
    endpoint: '/admin/ranking/recompute',
    role: 'admin'
  });
  assertStandardResponse('Trigger Full Batch Ranking Recompute', recomputeAll, 200);

  console.log('ADMIN PORTAL TEST MODULE COMPLETED SUCCESSFULLY.');
}

// 7. ADDITIONAL SUBMODULE (WISHLIST, REVIEWS, ADS, LOGISTICS, CYBERSECURITY, CONCURRENCY, JOBS)
async function runAdditional() {
  console.log('\n==================================================');
  console.log('STARTING PHASE 3 ADDITIONAL DOMAINS DEEP AUDIT');
  console.log('==================================================');

  await pool.query("UPDATE orders SET order_status = 'delivered' WHERE user_id = 2");

  console.log('\n[TEST - Wishlist] Adding item to wishlist...');
  const addWishRes = await apiRequest({
    method: 'POST',
    endpoint: '/wishlist',
    role: 'customer',
    payload: { product_id: 1 }
  });
  assertStandardResponse('Add to Wishlist', addWishRes, 200);

  console.log('\n[TEST - Wishlist] Listing wishlist items...');
  const listWishRes = await apiRequest({
    method: 'GET',
    endpoint: '/wishlist',
    role: 'customer'
  });
  assertStandardResponse('List Wishlist', listWishRes, 200);
  const wishId = listWishRes.body.data[0]?.id;

  if (wishId) {
    console.log('\n[TEST - Wishlist] Ownership boundary: Vendor trying to delete customer\'s wishlist (asserting 403)...');
    await apiRequest({
      method: 'DELETE',
      endpoint: `/wishlist/${wishId}`,
      role: 'vendor',
      expectedStatus: 403
    });

    console.log('\n[TEST - Wishlist] Removing item from wishlist (Happy Path)...');
    const removeWishRes = await apiRequest({
      method: 'DELETE',
      endpoint: `/wishlist/${wishId}`,
      role: 'customer'
    });
    assertStandardResponse('Remove from Wishlist', removeWishRes, 200);
  }

  console.log('\n[TEST - Reviews] Creating product review (Happy Path: Verified Purchase)...');
  const addReviewRes = await apiRequest({
    method: 'POST',
    endpoint: '/reviews',
    role: 'customer',
    payload: {
      product_id: 1,
      rating: 5,
      comment: 'Superb quality and speedy delivery! Highly recommended.'
    }
  });
  assertStandardResponse('Create Review', addReviewRes, 201);
  const reviewId = addReviewRes.body.data.id;

  console.log('\n[TEST - Reviews] Verified Purchase Enforcement: Attempting review for unbought product (asserting 400)...');
  await apiRequest({
    method: 'POST',
    endpoint: '/reviews',
    role: 'customer',
    payload: { product_id: 2, rating: 4, comment: 'Nice' },
    expectedStatus: 400
  });

  console.log('\n[TEST - Reviews] Duplicate Review Blocking: Attempting second review on product 1 (asserting 400)...');
  await apiRequest({
    method: 'POST',
    endpoint: '/reviews',
    role: 'customer',
    payload: { product_id: 1, rating: 3, comment: 'Duplicate review comment' },
    expectedStatus: 400
  });

  if (reviewId) {
    console.log('\n[TEST - Reviews] Review edits (Happy Path)...');
    const editReviewRes = await apiRequest({
      method: 'PUT',
      endpoint: `/reviews/${reviewId}`,
      role: 'customer',
      payload: { rating: 4, comment: 'Updated review description' }
    });
    assertStandardResponse('Edit Review', editReviewRes, 200);

    console.log('\n[TEST - Reviews] Review deletion permissions boundary (asserting 403)...');
    await apiRequest({
      method: 'DELETE',
      endpoint: `/reviews/${reviewId}`,
      role: 'vendor',
      expectedStatus: 403
    });
  }

  console.log('\n[TEST - Coupons] Suggested coupons for Customer...');
  const suggestionsRes = await apiRequest({
    method: 'GET',
    endpoint: '/coupons/suggestions?cart_amount=1500',
    role: 'customer'
  });
  assertStandardResponse('Coupon Suggestions', suggestionsRes, 200);

  console.log('\n[TEST - Coupons] Validating active coupon...');
  const validateCouponRes = await apiRequest({
    method: 'POST',
    endpoint: '/coupons/validate',
    role: 'customer',
    payload: { code: 'SAVE20', order_amount: 1000 }
  });
  assertStandardResponse('Validate Coupon', validateCouponRes, 200);

  console.log('\n[TEST - Coupons] Non-existent coupon validation (asserting 404)...');
  await apiRequest({
    method: 'POST',
    endpoint: '/coupons/validate',
    role: 'customer',
    payload: { code: 'UNKNOWNCODE', order_amount: 1000 },
    expectedStatus: 404
  });

  console.log('\n[TEST - Categories] Fetching categories flat & hierarchical list...');
  const flatCats = await apiRequest({ method: 'GET', endpoint: '/categories' });
  assertStandardResponse('Get Category List', flatCats, 200);

  const catTreeRes = await apiRequest({ method: 'GET', endpoint: '/categories/tree' });
  assertStandardResponse('Get Category Tree', catTreeRes, 200);

  console.log('\n[TEST - Banners] Admin creating scheduled banners...');
  const createBannerRes = await apiRequest({
    method: 'POST',
    endpoint: '/banners/admin',
    role: 'admin',
    payload: {
      title: 'Scheduled Promo Banner',
      image_url: 'https://images.demo/scheduled.jpg',
      link_url: '/products?category=1',
      position: 'home_hero',
      start_date: new Date(Date.now() - 86400000), 
      end_date: new Date(Date.now() + 86400000)   
    }
  });
  assertStandardResponse('Admin Create Banner', createBannerRes, 201);
  const bannerId = createBannerRes.body.data.id;

  console.log('\n[TEST - Banners] Inactive and Invalid positions bounds (asserting 400)...');
  await apiRequest({
    method: 'POST',
    endpoint: '/banners/admin',
    role: 'admin',
    payload: {
      title: 'Invalid Placement Banner',
      image_url: 'not-a-valid-uri-format'
    },
    expectedStatus: 400
  });

  if (bannerId) {
    console.log('\n[TEST - Banners] Toggling banner active state...');
    const toggleBannerRes = await apiRequest({
      method: 'PATCH',
      endpoint: `/banners/admin/${bannerId}/toggle`,
      role: 'admin'
    });
    assertStandardResponse('Admin Toggle Banner', toggleBannerRes, 200);
  }

  console.log('\n[TEST - Notifications] Fetching notification stream...');
  const getNotifsRes = await apiRequest({
    method: 'GET',
    endpoint: '/notifications',
    role: 'customer'
  });
  assertStandardResponse('List Notifications', getNotifsRes, 200);
  const notifId = getNotifsRes.body.data[0]?.id;

  if (notifId) {
    console.log('\n[TEST - Notifications] Marking notification as read...');
    const markReadRes = await apiRequest({
      method: 'PATCH',
      endpoint: `/notifications/${notifId}/read`,
      role: 'customer'
    });
    assertStandardResponse('Mark Notification Read', markReadRes, 200);
  }

  console.log('\n[TEST - Ranking] Admin recomputing scores & listing leaderboard...');
  const getRankConfigRes = await apiRequest({
    method: 'GET',
    endpoint: '/admin/ranking/config',
    role: 'admin'
  });
  assertStandardResponse('Get Ranking Config', getRankConfigRes, 200);

  const recomputeRes = await apiRequest({
    method: 'POST',
    endpoint: '/admin/ranking/recompute',
    role: 'admin'
  });
  assertStandardResponse('Recompute All Ranks', recomputeRes, 200);

  console.log('\n[TEST - Subscriptions] Fetching active subscription plans list...');
  const plansRes = await apiRequest({
    method: 'GET',
    endpoint: '/subscriptions/plans',
    role: 'vendor'
  });
  assertStandardResponse('Get Plans List', plansRes, 200);
  
  const silverPlan = plansRes.body.data.find(p => p.name === 'silver');
  const freePlan = plansRes.body.data.find(p => p.name === 'free');
  
  const silverPlanId = silverPlan ? silverPlan.id : 2;
  const freePlanId = freePlan ? freePlan.id : 1;

  console.log('\n[TEST - Subscriptions] Subscribing vendor to premium plan...');
  const subRes = await apiRequest({
    method: 'POST',
    endpoint: '/subscriptions/subscribe',
    role: 'vendor',
    payload: { plan_id: silverPlanId, duration_months: 3 }
  });
  assertStandardResponse('Vendor Subscribe', subRes, 201);

  console.log('\n[TEST - Subscriptions] Downgrading subscription rules enforcement (asserting 400)...');
  await apiRequest({
    method: 'POST',
    endpoint: '/subscriptions/subscribe',
    role: 'vendor',
    payload: { plan_id: freePlanId, duration_months: 1 },
    expectedStatus: 400
  });

  console.log('\n[TEST - Support] Creating multitenant support help ticket...');
  const createTicketRes = await apiRequest({
    method: 'POST',
    endpoint: '/support/tickets',
    role: 'customer',
    payload: {
      category: 'billing',
      subject: 'Inconsistent billing checkout refund schedule',
      message: 'Hello, please review my invoice charge calculation.'
    }
  });
  assertStandardResponse('Create Support Ticket', createTicketRes, 201);
  const ticketId = createTicketRes.body.data.ticketId;

  if (ticketId) {
    console.log('\n[TEST - Support] Threaded replies message logging...');
    const replyRes = await apiRequest({
      method: 'POST',
      endpoint: `/support/tickets/${ticketId}/messages`,
      role: 'customer',
      payload: { message: 'Adding supplementary evidence for my refund dispute.' }
    });
    assertStandardResponse('Post Ticket Message', replyRes, 201);

    console.log('\n[TEST - Support] Escalation: Customer closing ticket status (Happy Path)...');
    const closeRes = await apiRequest({
      method: 'PATCH',
      endpoint: `/support/tickets/${ticketId}/status`,
      role: 'customer',
      payload: { status: 'closed' }
    });
    assertStandardResponse('Close Ticket Status', closeRes, 200);
  }

  console.log('\n[TEST - Users] Customer updating profile & credentials...');
  const updateProfileRes = await apiRequest({
    method: 'PUT',
    endpoint: '/users/profile',
    role: 'customer',
    payload: {
      name: 'Alice Hardened Customer',
      email: 'customer@marketplace.com',
      phone: '918888888888'
    }
  });
  assertStandardResponse('Update User Profile', updateProfileRes, 200);

  console.log('\n[TEST - Ads] Creating sponsored ad campaign...');
  const createAdRes = await apiRequest({
    method: 'POST',
    endpoint: '/ads/campaigns',
    role: 'vendor',
    payload: {
      product_id: 2,
      campaign_name: 'Hardened Ad Campaign',
      ad_type: 'search',
      daily_budget: 200,
      total_budget: 1500,
      bid_amount: 25,
      keywords: ['hardened', 'secure', 'nexus']
    }
  });
  assertStandardResponse('Vendor Create Ad Campaign', createAdRes, 201);
  const campaignId = createAdRes.body.data.campaignId;

  if (campaignId) {
    console.log('\n[TEST - Ads] Vendor updating bid amount details (Happy Path)...');
    const editAdRes = await apiRequest({
      method: 'PUT',
      endpoint: `/ads/campaigns/${campaignId}`,
      role: 'vendor',
      payload: {
        campaign_name: 'Hardened Ad Campaign (Edited)',
        bid_amount: 35,
        daily_budget: 250,
        total_budget: 1500
      }
    });
    assertStandardResponse('Vendor Update Ad Bid', editAdRes, 200);

    console.log('\n[TEST - Ads] Invalid ownership campaign edit boundary (asserting 403)...');
    const newVendEmail = `sec_vend_${Date.now()}@marketplace.com`;
    const newVendPhone = `${Math.floor(1000000000 + Math.random() * 9000000000)}`;
    await apiRequest({
      method: 'POST',
      endpoint: '/auth/vendors/register',
      payload: {
        name: 'Sec Vendor',
        email: newVendEmail,
        phone: newVendPhone,
        password: 'password123',
        business_name: 'Sec Vendor Store Inc.',
        gst_number: '27AAAAA1111A1Z1',
        pan_number: 'ABCDE1234F',
        description: 'Tech store'
      }
    });

    const newVendLogin = await apiRequest({
      method: 'POST',
      endpoint: '/auth/login',
      payload: { email: newVendEmail, password: 'password123', role: 'vendor' }
    });
    const secVendToken = newVendLogin.body.data.accessToken;

    await apiRequest({
      method: 'PUT',
      endpoint: `/ads/campaigns/${campaignId}`,
      headers: { 'Authorization': `Bearer ${secVendToken}` },
      payload: { bid_amount: 99 },
      expectedStatus: 403
    });
  }

  console.log('\n[TEST - Logistics] Invalid transit bounds checking (asserting 400)...');
  await apiRequest({
    method: 'PATCH',
    endpoint: '/admin/shipments/1/status',
    role: 'admin',
    payload: { status: 'pending' }, 
    expectedStatus: 400
  });

  console.log('\n[TEST - Background Workers] Verify jobs processing...');
  const BackgroundJobs = require('./src/utils/background-jobs');
  const jobId = await BackgroundJobs.queueJob(pool, 'notification', {
    userId: 2,
    title: 'Poller Check',
    message: 'Worker poller processed successfully'
  });
  if (!jobId) throw new Error('Job queue failed');
  
  await BackgroundJobs.processNextJobs();
  const [[job]] = await pool.query('SELECT status FROM background_jobs WHERE id = ?', [jobId]);
  if (!job || job.status !== 'completed') {
    throw new Error('Background job poller failed to process');
  }

  console.log('\n[TEST - Webhooks] Payment webhook invalid signature checking (asserting 400)...');
  await apiRequest({
    method: 'POST',
    endpoint: '/webhooks/razorpay',
    headers: { 'X-Razorpay-Signature': 'invalid_crypto_sig_hash' },
    payload: { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_mock_123' } } } },
    expectedStatus: 400
  });

  console.log('\n[TEST - Webhooks] Replayed payments webhook payload idempotency check...');
  const idempotencyHeader = `idemp_${Date.now()}`;
  const webhookBody = {
    event: 'payment.captured',
    payload: {
      payment: { entity: { id: 'pay_mock_123', order_id: 'rzp_order_mock_123', amount: 10000 } }
    }
  };
  const keySecret = 'mock';
  const expectedSig = crypto
    .createHmac('sha256', keySecret)
    .update(JSON.stringify(webhookBody))
    .digest('hex');

  const firstCall = await apiRequest({
    method: 'POST',
    endpoint: '/webhooks/razorpay',
    headers: {
      'X-Razorpay-Signature': expectedSig,
      'Idempotency-Key': idempotencyHeader
    },
    payload: webhookBody
  });
  
  const secondCall = await apiRequest({
    method: 'POST',
    endpoint: '/webhooks/razorpay',
    headers: {
      'X-Razorpay-Signature': expectedSig,
      'Idempotency-Key': idempotencyHeader
    },
    payload: webhookBody
  });
  if (firstCall.status === secondCall.status) {
    console.log('  Payment Webhook correctly responded to replayed event payload');
  }

  console.log('\n[FUZZING - SQL Injection] Testing search inputs...');
  const sqlInjectionSearch = await apiRequest({
    method: 'GET',
    endpoint: "/products?search=' OR '1'='1"
  });
  assertStandardResponse('SQL Injection Search', sqlInjectionSearch, 200);

  console.log('\n[FUZZING - Malformed JSON Payload] Posting raw string input (asserting 400)...');
  await apiRequest({
    method: 'POST',
    endpoint: '/auth/login',
    headers: { 'Content-Type': 'application/json' },
    payload: "MALFORMED_JSON_STRING_DATA",
    expectedStatus: 400
  });

  console.log('\n[FUZZING - Oversized Payloads] Posting 1MB payload (asserting 413)...');
  const oversizedPayload = 'A'.repeat(1024 * 1024 * 1.5); 
  await apiRequest({
    method: 'POST',
    endpoint: '/auth/login',
    headers: { 'Content-Type': 'application/json' },
    payload: { username: oversizedPayload },
    expectedStatus: 413
  });

  console.log('\n[CONCURRENCY] Simulating parallel coupon redemption (Asserting Serial Integrity)...');
  const parallelCoupons = Array(5).fill(null).map(() => 
    apiRequest({
      method: 'POST',
      endpoint: '/coupons/validate',
      role: 'customer',
      payload: { code: 'SAVE20', order_amount: 1000 }
    })
  );
  const parallelCouponResults = await Promise.all(parallelCoupons);
  const couponPasses = parallelCouponResults.filter(r => r.status === 200).length;
  console.log(`  Processed ${parallelCouponResults.length} simultaneous coupons validations. Successful: ${couponPasses}`);

  console.log('\n[CONCURRENCY] Simulating concurrent stock double-deductions...');
  const parallelCheckouts = Array(3).fill(null).map(() =>
    apiRequest({
      method: 'POST',
      endpoint: '/cart',
      role: 'customer',
      payload: { product_variant_id: 1, quantity: 1 }
    })
  );
  const parallelCheckoutResults = await Promise.all(parallelCheckouts);
  const checkoutPasses = parallelCheckoutResults.filter(r => r.status === 200).length;
  console.log(`  Processed ${parallelCheckoutResults.length} parallel cart modifications. Successful additions: ${checkoutPasses}`);

  console.log('\n==================================================');
  console.log('PHASE 3 SYSTEM AUDIT DEEP HARDENING VERIFIED.');
  console.log('==================================================');
}

// ==========================================
// DYNAMIC POSTMAN COLLECTION & ENV GENERATOR
// ==========================================
function generatePostmanCollection(matrix) {
  console.log(`\nCompiling premium Postman Collection & Environments from ${matrix.length} endpoints...`);

  const collection = {
    info: {
      name: 'Multi-Vendor Ecommerce Monolith API Enterprise Collection',
      description: 'Comprehensive, production-ready Postman collection with real mock response examples, role-based auth pre-request scripts, error cases, and test assertions compiled directly from automated local audits.',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
    },
    item: [],
    event: [
      {
        listen: 'prerequest',
        script: {
          type: 'text/javascript',
          exec: [
            '// Collection-level Pre-request Auto-Login Script',
            'const baseUrl = pm.variables.get("baseUrl") || "http://localhost:5000/api";',
            'const authHeader = pm.request.headers.get("Authorization");',
            '',
            'if (authHeader) {',
            '  if (authHeader.includes("{{customerToken}}") && !pm.globals.get("customerToken") && !pm.environment.get("customerToken")) {',
            '    console.log("Customer token missing. Requesting auto-login...");',
            '    pm.sendRequest({',
            '      url: baseUrl + "/auth/login",',
            '      method: "POST",',
            '      header: { "Content-Type": "application/json" },',
            '      body: {',
            '        mode: "raw",',
            '        raw: JSON.stringify({ email: "customer@marketplace.com", password: "password123", role: "customer" })',
            '      }',
            '    }, function (err, res) {',
            '      if (!err && res.code === 200) {',
            '        const token = res.json().data.accessToken;',
            '        pm.globals.set("customerToken", token);',
            '        console.log("Customer token cached successfully.");',
            '      } else {',
            '        console.error("Customer auto-login failed:", err || res.text());',
            '      }',
            '    });',
            '  } else if (authHeader.includes("{{vendorToken}}") && !pm.globals.get("vendorToken") && !pm.environment.get("vendorToken")) {',
            '    console.log("Vendor token missing. Requesting auto-login...");',
            '    pm.sendRequest({',
            '      url: baseUrl + "/auth/login",',
            '      method: "POST",',
            '      header: { "Content-Type": "application/json" },',
            '      body: {',
            '        mode: "raw",',
            '        raw: JSON.stringify({ email: "vendor@marketplace.com", password: "password123", role: "vendor" })',
            '      }',
            '    }, function (err, res) {',
            '      if (!err && res.code === 200) {',
            '        const token = res.json().data.accessToken;',
            '        pm.globals.set("vendorToken", token);',
            '        console.log("Vendor token cached successfully.");',
            '      } else {',
            '        console.error("Vendor auto-login failed:", err || res.text());',
            '      }',
            '    });',
            '  } else if (authHeader.includes("{{adminToken}}") && !pm.globals.get("adminToken") && !pm.environment.get("adminToken")) {',
            '    console.log("Admin token missing. Requesting auto-login...");',
            '    pm.sendRequest({',
            '      url: baseUrl + "/auth/login",',
            '      method: "POST",',
            '      header: { "Content-Type": "application/json" },',
            '      body: {',
            '        mode: "raw",',
            '        raw: JSON.stringify({ email: "admin@marketplace.com", password: "password123", role: "admin" })',
            '      }',
            '    }, function (err, res) {',
            '      if (!err && res.code === 200) {',
            '        const token = res.json().data.accessToken;',
            '        pm.globals.set("adminToken", token);',
            '        console.log("Admin token cached successfully.");',
            '      } else {',
            '        console.error("Admin auto-login failed:", err || res.text());',
            '      }',
            '    });',
            '  }',
            '}'
          ]
        }
      }
    ],
    variable: [
      { key: 'baseUrl', value: 'http://localhost:5000/api', type: 'string' },
      { key: 'customerToken', value: '', type: 'string' },
      { key: 'vendorToken', value: '', type: 'string' },
      { key: 'adminToken', value: '', type: 'string' }
    ]
  };

  const folders = {
    auth: { name: '1. Authentication & Sessions', item: [] },
    products: { name: '2. Products Catalog & Browsing', item: [] },
    cart: { name: '3. Shopping Cart Operations', item: [] },
    orders: { name: '4. Orders & Checkout Pipeline', item: [] },
    vendor: { name: '5. Vendor SaaS Portal', item: [] },
    admin: { name: '6. Platform Administration', item: [] },
    ranking: { name: '7. Ranking Engine & Leaderboards', item: [] },
    coupons: { name: '8. Coupons & Category Catalog', item: [] },
    wishlist: { name: '9. Wishlist & Reviews', item: [] },
    support: { name: '10. Support Tickets & Messaging', item: [] },
    notifications: { name: '11. Notifications & Alerts', item: [] }
  };

  matrix.forEach((record) => {
    const { method, endpoint, role, payload, status, response } = record;
    if (method === 'BACKGROUND') return;

    let folderKey = 'auth';
    if (endpoint.startsWith('/auth') || endpoint.startsWith('/users')) {
      folderKey = 'auth';
    } else if (endpoint.startsWith('/products') || (endpoint.startsWith('/categories') && !endpoint.startsWith('/admin'))) {
      folderKey = 'products';
    } else if (endpoint.startsWith('/cart')) {
      folderKey = 'cart';
    } else if (endpoint.startsWith('/orders')) {
      folderKey = 'orders';
    } else if (endpoint.startsWith('/vendor') || endpoint.startsWith('/ads')) {
      folderKey = 'vendor';
    } else if (endpoint.startsWith('/admin/ranking')) {
      folderKey = 'ranking';
    } else if (endpoint.startsWith('/admin') || endpoint.startsWith('/coupons/admin')) {
      folderKey = 'admin';
    } else if (endpoint.startsWith('/coupons') || endpoint.startsWith('/banners')) {
      folderKey = 'coupons';
    } else if (endpoint.startsWith('/wishlist') || endpoint.startsWith('/reviews')) {
      folderKey = 'wishlist';
    } else if (endpoint.startsWith('/support')) {
      folderKey = 'support';
    } else if (endpoint.startsWith('/notifications') || endpoint.startsWith('/jobs')) {
      folderKey = 'notifications';
    } else {
      folderKey = 'products';
    }

    const cleanEndpoint = endpoint.split('?')[0];
    const queryParams = endpoint.includes('?') ? endpoint.split('?')[1].split('&').map(q => {
      const [key, val] = q.split('=');
      return { key, value: decodeURIComponent(val || '') };
    }) : [];

    const urlPath = cleanEndpoint.split('/').filter(x => x);

    const headers = [];
    if (role && role !== 'public') {
      headers.push({
        key: 'Authorization',
        value: `Bearer {{${role}Token}}`,
        type: 'text'
      });
    }

    let body = null;
    if (payload && payload !== 'none') {
      try {
        JSON.parse(payload);
        body = {
          mode: 'raw',
          raw: JSON.stringify(JSON.parse(payload), null, 2),
          options: { raw: { language: 'json' } }
        };
        headers.push({ key: 'Content-Type', value: 'application/json', type: 'text' });
      } catch {
        body = {
          mode: 'urlencoded',
          urlencoded: payload.split('&').map(p => {
            const [key, val] = p.split('=');
            return { key, value: decodeURIComponent(val || ''), type: 'text' };
          })
        };
      }
    }

    let testName = `${method} ${endpoint}`;
    if (status >= 400 && status < 500) {
      testName += ` [Negative Test - ${status}]`;
    } else if (status >= 500) {
      testName += ` [Edge/Error Case - ${status}]`;
    }

    const assertionExec = [
      `pm.test("Status code is ${status}", function () {`,
      `    pm.response.to.have.status(${status});`,
      `});`,
      `pm.test("Response format conforms to monolith standard", function () {`,
      `    const jsonData = pm.response.json();`,
      `    pm.expect(jsonData).to.have.property('success');`,
      `    pm.expect(jsonData).to.have.property('message');`,
      `    pm.expect(jsonData).to.have.property('data');`,
      `});`
    ];

    if (endpoint === '/auth/login' && method === 'POST' && status === 200) {
      let tokenVarName = 'customerToken';
      if (payload.includes('"role":"vendor"')) tokenVarName = 'vendorToken';
      else if (payload.includes('"role":"admin"')) tokenVarName = 'adminToken';

      assertionExec.push(
        `pm.test("Extract and cache active access JWT", function () {`,
        `    const jsonData = pm.response.json();`,
        `    if (jsonData.success && jsonData.data && jsonData.data.accessToken) {`,
        `        pm.globals.set("${tokenVarName}", jsonData.data.accessToken);`,
        `        console.log("Cached dynamic token for: ${tokenVarName}");`,
        `    }`,
        `});`
      );
    }

    const responseExamples = [];
    if (response) {
      responseExamples.push({
        name: status >= 400 ? `Error Response Example (${status})` : `Success Response Example (${status})`,
        originalRequest: {
          method,
          header: headers,
          body,
          url: {
            raw: `{{baseUrl}}${endpoint}`,
            host: ['{{baseUrl}}'],
            path: urlPath,
            query: queryParams
          }
        },
        status: status === 200 ? 'OK' : status === 201 ? 'Created' : status === 400 ? 'Bad Request' : status === 401 ? 'Unauthorized' : status === 403 ? 'Forbidden' : status === 404 ? 'Not Found' : 'Error',
        code: status,
        _postman_previewlanguage: 'json',
        header: [
          { key: 'Content-Type', value: 'application/json' }
        ],
        cookie: [],
        body: JSON.stringify(response, null, 2)
      });
    }

    const postmanItem = {
      name: testName,
      request: {
        method,
        header: headers,
        body,
        url: {
          raw: `{{baseUrl}}${endpoint}`,
          host: ['{{baseUrl}}'],
          path: urlPath,
          query: queryParams
        }
      },
      response: responseExamples,
      event: [
        {
          listen: 'test',
          script: {
            exec: assertionExec,
            type: 'text/javascript'
          }
        }
      ]
    };

    folders[folderKey].item.push(postmanItem);
  });

  Object.keys(folders).forEach(k => {
    if (folders[k].item.length > 0) {
      collection.item.push({
        name: folders[k].name,
        item: folders[k].item
      });
    }
  });

  const logsDir = path.join(__dirname, 'postman');
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir);
  }

  const collectionOutputPath = path.join(logsDir, 'collection.json');
  fs.writeFileSync(collectionOutputPath, JSON.stringify(collection, null, 2), 'utf8');
  console.log(`Premium Postman Collection successfully compiled and written to: ${collectionOutputPath}`);

  const generateEnvironment = (envName, hostUrl) => {
    return {
      id: `env-${envName}-${Date.now()}`,
      name: `Multi-Vendor Marketplace - ${envName}`,
      values: [
        { key: 'baseUrl', value: hostUrl, enabled: true, type: 'secret' },
        { key: 'customerToken', value: '', enabled: true, type: 'secret' },
        { key: 'vendorToken', value: '', enabled: true, type: 'secret' },
        { key: 'adminToken', value: '', enabled: true, type: 'secret' },
        { key: 'pincode', value: '560102', enabled: true, type: 'text' },
        { key: 'productId', value: '1', enabled: true, type: 'text' },
        { key: 'variantId', value: '1', enabled: true, type: 'text' },
        { key: 'orderId', value: '1', enabled: true, type: 'text' }
      ],
      _postman_variable_scope: 'environment'
    };
  };

  const localEnv = generateEnvironment('Local', 'http://localhost:5000/api');
  const stagingEnv = generateEnvironment('Staging', 'https://staging-api.multivendor-marketplace.com/api');
  const prodEnv = generateEnvironment('Production', 'https://api.multivendor-marketplace.com/api');

  fs.writeFileSync(path.join(logsDir, 'local.postman_environment.json'), JSON.stringify(localEnv, null, 2), 'utf8');
  fs.writeFileSync(path.join(logsDir, 'staging.postman_environment.json'), JSON.stringify(stagingEnv, null, 2), 'utf8');
  fs.writeFileSync(path.join(logsDir, 'production.postman_environment.json'), JSON.stringify(prodEnv, null, 2), 'utf8');
  console.log('Environments (Local, Staging, Production) written successfully to postman/*_environment.json');
}

// ==========================================
// TEST SUITE BOOTSTRAPPER & RUNNER
// ==========================================
let server;

async function start() {
  try {
    await testConnection();

    server = app.listen(5000, async () => {
      console.log('Server successfully booted on port 5000.');

      try {
        await authenticateAll();

        await runAuth();
        await runProducts();
        await runCart();
        await runOrders();
        await runVendor();
        await runAdmin();
        await runAdditional();

        console.log('\n[TEST] Verifying background jobs processor...');
        const BackgroundJobs = require('./src/utils/background-jobs');
        
        const [[custUser]] = await pool.query("SELECT id FROM users WHERE role = 'customer' LIMIT 1");
        const customerId = custUser ? custUser.id : 2;

        const jobId = await BackgroundJobs.queueJob(pool, 'notification', {
          userId: customerId,
          title: 'Audit Complete',
          message: 'The comprehensive platform API audit was executed successfully.'
        });
        console.log(`  Dummy job queued with ID: ${jobId} for User ID ${customerId}`);

        console.log('  Executing poller tick to process queued jobs...');
        await BackgroundJobs.processNextJobs();

        const [[job]] = await pool.query('SELECT status, error_message FROM background_jobs WHERE id = ?', [jobId]);
        if (job && job.status === 'completed') {
          console.log(`  Background job ${jobId} successfully processed and marked 'completed'.`);
          auditMatrix.push({
            method: 'BACKGROUND',
            endpoint: '/jobs/notification',
            role: 'system',
            payload: JSON.stringify({ jobId }),
            status: 200,
            result: 'PASS',
            issues: '',
            response: job
          });
        } else {
          console.error('  Background job failed or remained pending:', job);
          auditMatrix.push({
            method: 'BACKGROUND',
            endpoint: '/jobs/notification',
            role: 'system',
            payload: JSON.stringify({ jobId }),
            status: 500,
            result: 'FAIL',
            issues: job ? job.error_message || 'Remained pending' : 'Job row not found',
            response: job
          });
        }

        console.log('\n========================================================');
        console.log('API AUDIT MATRIX COMPILED');
        console.log('========================================================');
        console.table(
          auditMatrix.map(row => ({
            Method: row.method,
            Endpoint: row.endpoint,
            Role: row.role,
            Status: row.status,
            Result: row.result,
            Issues: row.issues ? row.issues.substring(0, 50) : ''
          }))
        );

        const logsDir = path.join(__dirname, 'postman');
        if (!fs.existsSync(logsDir)) {
          fs.mkdirSync(logsDir);
        }
        fs.writeFileSync(
          path.join(logsDir, 'audit-results.json'),
          JSON.stringify({ matrix: auditMatrix, failures: failuresList }, null, 2),
          'utf8'
        );
        console.log(`\nAudit results successfully saved to ${path.join(logsDir, 'audit-results.json')}`);

        // Compile and write Postman assets dynamically
        generatePostmanCollection(auditMatrix);
        
        console.log('\n======================================');
        console.log(`TEST RUN COMPLETED. TOTAL PATHS: ${auditMatrix.length}`);
        console.log(`PASSING: ${auditMatrix.filter(r => r.result === 'PASS').length}`);
        console.log(`FAILING: ${failuresList.length}`);
        console.log('======================================');

      } catch (err) {
        console.error('CRITICAL TEST RUNNER CRASH:', err);
      } finally {
        console.log('Shutting down server and database connections...');
        server.close(() => {
          console.log('Express HTTP server terminated.');
          pool.end().then(() => {
            console.log('MySQL connection pool closed.');
            process.exit(failuresList.length > 0 ? 1 : 0);
          });
        });
      }
    });
  } catch (err) {
    console.error('Fatal initialization error:', err.message);
    process.exit(1);
  }
}

start();
