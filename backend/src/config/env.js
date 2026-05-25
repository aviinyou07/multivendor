const dotenv = require('dotenv');
const path = require('path');
const Joi = require('joi');


dotenv.config({ path: path.join(__dirname, '../../.env') });

const envVarsSchema = Joi.object()
  .keys({
    NODE_ENV: Joi.string().valid('production', 'development', 'test').default('development'),
    PORT: Joi.number().default(5000),
    DB_HOST: Joi.string().required().description('Database host address'),
    DB_PORT: Joi.number().default(3306).description('Database port'),
    DB_USER: Joi.string().required().description('Database username'),
    DB_PASSWORD: Joi.string().allow('').default(''),
    DB_NAME: Joi.string().required().description('Database name'),
    DB_CONNECTION_LIMIT: Joi.number().default(10),
    CUSTOMER_JWT_SECRET: Joi.string().required().description('Customer JWT secret'),
    VENDOR_JWT_SECRET: Joi.string().required().description('Vendor JWT secret'),
    ADMIN_JWT_SECRET: Joi.string().required().description('Admin JWT secret'),
    CLOUDINARY_CLOUD_NAME: Joi.string().required(),
    CLOUDINARY_API_KEY: Joi.string().required(),
    CLOUDINARY_API_SECRET: Joi.string().required(),
    RAZORPAY_KEY_ID: Joi.string().required(),
    RAZORPAY_KEY_SECRET: Joi.string().required(),
    
    RAZORPAY_WEBHOOK_SECRET: Joi.string().allow('').default(''),
    CORS_ALLOWED_ORIGINS: Joi.string().allow('').default(''),
    
    SMTP_HOST: Joi.string().allow('').default(''),
    SMTP_PORT: Joi.number().default(587),
    SMTP_USER: Joi.string().allow('').default(''),
    SMTP_PASS: Joi.string().allow('').default(''),
    SMTP_FROM_NAME: Joi.string().allow('').default('MultiVendor Marketplace'),
    SMTP_FROM_EMAIL: Joi.string().allow('').default('noreply@multivendor.com'),
  })
  .unknown();

const { value: envVars, error } = envVarsSchema.prefs({ errors: { label: 'key' } }).validate(process.env);

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

module.exports = {
  env: envVars.NODE_ENV,
  port: envVars.PORT,
  db: {
    host: envVars.DB_HOST,
    port: envVars.DB_PORT,
    user: envVars.DB_USER,
    password: envVars.DB_PASSWORD,
    database: envVars.DB_NAME,
    connectionLimit: envVars.DB_CONNECTION_LIMIT,
  },
  jwt: {
    customerSecret: envVars.CUSTOMER_JWT_SECRET,
    vendorSecret: envVars.VENDOR_JWT_SECRET,
    adminSecret: envVars.ADMIN_JWT_SECRET,
    accessExpirationMinutes: 15,
    refreshExpirationDays: 30,
  },
  cloudinary: {
    cloudName: envVars.CLOUDINARY_CLOUD_NAME,
    apiKey: envVars.CLOUDINARY_API_KEY,
    apiSecret: envVars.CLOUDINARY_API_SECRET,
  },
  cors: {
    allowedOrigins: envVars.CORS_ALLOWED_ORIGINS
      ? envVars.CORS_ALLOWED_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean)
      : [],
  },
  razorpay: {
    keyId: envVars.RAZORPAY_KEY_ID,
    keySecret: envVars.RAZORPAY_KEY_SECRET,
    webhookSecret: envVars.RAZORPAY_WEBHOOK_SECRET,
  },
  email: {
    host: envVars.SMTP_HOST,
    port: envVars.SMTP_PORT,
    user: envVars.SMTP_USER,
    pass: envVars.SMTP_PASS,
    fromName: envVars.SMTP_FROM_NAME,
    fromEmail: envVars.SMTP_FROM_EMAIL,
  },
};
