const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { pool } = require('../../config/db');
const AuthQueries = require('./queries/auth.queries');
const jwtHelper = require('../../utils/jwt');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');
const logger = require('../../utils/logger');
const { sendMail } = require('../../config/email');
const { welcomeEmail, forgotPasswordEmail } = require('../../utils/email.templates');


const AuthController = {
  
  registerCustomer: async (req, res, next) => {
    const { name, email, phone, password } = req.body;
    const connection = await pool.getConnection();

    try {
      
      const existingEmail = await AuthQueries.findUserByEmail(email);
      if (existingEmail) {
        throw new ApiError(400, 'A user with this email address already exists.');
      }

      const existingPhone = await AuthQueries.findUserByPhone(phone);
      if (existingPhone) {
        throw new ApiError(400, 'A user with this phone number already exists.');
      }

      
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);

      
      await connection.beginTransaction();

      const userId = await AuthQueries.createUser(connection, {
        name,
        email,
        phone,
        passwordHash,
        role: 'customer',
      });

      
      await AuthQueries.createCart(connection, userId);

      await connection.commit();

      logger.info(`Customer registered successfully: ID ${userId}`);

      
      sendMail(
        email,
        'Welcome to MultiVendor Marketplace!',
        welcomeEmail(name)
      ).catch(() => {});

      return res.status(201).json(
        responseHelper.success('Registration successful.', {
          id: userId,
          name,
          email,
          phone,
          role: 'customer',
        })
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },

  
  registerVendor: async (req, res, next) => {
    const { name, email, phone, password, business_name, gst_number, pan_number, description } = req.body;
    const connection = await pool.getConnection();

    try {
      
      const existingEmail = await AuthQueries.findUserByEmail(email);
      if (existingEmail) {
        throw new ApiError(400, 'A user with this email address already exists.');
      }

      const existingPhone = await AuthQueries.findUserByPhone(phone);
      if (existingPhone) {
        throw new ApiError(400, 'A user with this phone number already exists.');
      }

      
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);

      
      await connection.beginTransaction();

      const userId = await AuthQueries.createUser(connection, {
        name,
        email,
        phone,
        passwordHash,
        role: 'vendor',
      });

      const vendorId = await AuthQueries.createVendor(connection, {
        userId,
        businessName: business_name,
        gstNumber: gst_number,
        panNumber: pan_number,
        description,
      });

      await connection.commit();

      logger.info(`Vendor registered successfully: User ID ${userId}, Vendor Profile ID ${vendorId}`);

      return res.status(201).json(
        responseHelper.success('Vendor registration submitted successfully. Your profile is pending administrator review.', {
          userId,
          vendorId,
          businessName: business_name,
          status: 'pending',
        })
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },

  
  login: async (req, res, next) => {
    const { email, password, role } = req.body;

    try {
      
      const user = await AuthQueries.findUserByEmail(email);

      
      if (!user || user.role !== role) {
        logger.warn(`Failed login attempt: User/Role mismatch for email ${email} and role ${role}`);
        
        if (user) {
          AuthQueries.recordLoginHistory(
            user.id,
            req.ip || null,
            req.headers['user-agent'] || null,
            'failed'
          ).catch(() => {});
        }
        throw new ApiError(401, 'Invalid email or password.');
      }

      
      const isPasswordValid = await bcrypt.compare(password, user.password_hash);
      if (!isPasswordValid) {
        logger.warn(`Failed login attempt: Password invalid for email ${email}`);
        
        AuthQueries.recordLoginHistory(
          user.id,
          req.ip || null,
          req.headers['user-agent'] || null,
          'failed'
        ).catch(() => {});
        throw new ApiError(401, 'Invalid email or password.');
      }

      
      if (!user.is_active) {
        throw new ApiError(403, 'Account is suspended. Please contact customer support.');
      }

      
      const { accessToken, refreshToken, expiresAt } = jwtHelper.generateAuthTokens(user);

      
      const ipAddress = req.ip || req.headers['x-forwarded-for'] || null;
      const userAgent = req.headers['user-agent'] || null;

      await AuthQueries.saveUserSession({
        userId: user.id,
        refreshToken,
        userAgent,
        ipAddress,
        expiresAt,
      });

      logger.info(`User logged in successfully: ID ${user.id} [${role}]`);

      
      AuthQueries.recordLoginHistory(
        user.id,
        req.ip || null,
        req.headers['user-agent'] || null,
        'success'
      ).catch(() => {});

      return res.status(200).json(
        responseHelper.success('Login successful.', {
          accessToken,
          refreshToken,
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            isVerified: user.is_verified,
          },
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  refreshToken: async (req, res, next) => {
    const { refreshToken } = req.body;

    try {
      
      const decoded = jwt.decode(refreshToken);
      if (!decoded || !decoded.role || !decoded.sub || decoded.type !== 'refresh') {
        throw new ApiError(401, 'Invalid session token payload.');
      }

      
      const verified = jwtHelper.verifyToken(refreshToken, decoded.role);

      
      const session = await AuthQueries.findSessionByToken(refreshToken);
      if (!session) {
        logger.warn(`Refresh token replay attack or invalid session detected for user id ${verified.sub}`);
        throw new ApiError(401, 'Session invalid or already logged out.');
      }

      
      if (new Date(session.expires_at) < new Date()) {
        await AuthQueries.deleteSessionByToken(refreshToken);
        throw new ApiError(401, 'Session expired. Please log in again.');
      }

      
      const user = await AuthQueries.findUserById(verified.sub);

      if (!user || !user.is_active) {
        throw new ApiError(401, 'User no longer active or account removed.');
      }

      
      const tokens = jwtHelper.generateAuthTokens(user);

      
      const ipAddress = req.ip || req.headers['x-forwarded-for'] || null;
      const userAgent = req.headers['user-agent'] || null;

      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();

        
        await AuthQueries.deleteSessionByToken(refreshToken, connection);

        
        await AuthQueries.saveUserSession({
          userId: user.id,
          refreshToken: tokens.refreshToken,
          userAgent,
          ipAddress,
          expiresAt: tokens.expiresAt,
        }, connection);

        await connection.commit();
      } catch (err) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }

      logger.info(`Session successfully refreshed and rotated for user id ${user.id}`);

      return res.status(200).json(
        responseHelper.success('Token refreshed successfully.', {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        })
      );
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError || error instanceof jwt.JsonWebTokenError) {
        return next(new ApiError(401, 'Invalid or expired session token.'));
      }
      return next(error);
    }
  },

  
  logout: async (req, res, next) => {
    const { refreshToken } = req.body;

    try {
      const deleted = await AuthQueries.deleteSessionByToken(refreshToken);
      if (!deleted) {
        throw new ApiError(400, 'Failed to log out. Session not found.');
      }

      logger.info('User session revoked successfully.');

      return res.status(200).json(
        responseHelper.success('Logged out successfully.')
      );
    } catch (error) {
      return next(error);
    }
  },
  
  forgotPassword: async (req, res, next) => {
    const { email } = req.body;
    try {
      
      const user = await AuthQueries.findUserByEmail(email);

      
      if (!user) {
        logger.warn(`[ForgotPassword] Attempt for unknown email: ${email}`);
        return res.status(200).json(
          responseHelper.success('If an account with that email exists, a reset OTP has been sent.')
        );
      }

      
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const otpHash = await bcrypt.hash(otp, 10);
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000); 

      
      await AuthQueries.deletePasswordResets(user.id);
      await AuthQueries.createPasswordReset({
        userId: user.id,
        otpHash,
        expiresAt,
      });

      
      sendMail(
        email,
        'Your Password Reset OTP — MultiVendor Marketplace',
        forgotPasswordEmail(user.name, otp)
      ).catch(() => {});

      logger.info(`[ForgotPassword] OTP generated for user ID ${user.id}`);

      return res.status(200).json(
        responseHelper.success('If an account with that email exists, a reset OTP has been sent.')
      );
    } catch (error) {
      return next(error);
    }
  },

  
  resetPassword: async (req, res, next) => {
    const { email, otp, new_password } = req.body;
    try {
      
      const user = await AuthQueries.findUserByEmail(email);
      if (!user) {
        throw new ApiError(400, 'Invalid request. Please restart the password reset flow.');
      }

      
      const resetRecord = await AuthQueries.findActivePasswordReset(user.id);

      if (!resetRecord) {
        throw new ApiError(400, 'No active password reset request found. Please request a new OTP.');
      }

      
      if (new Date(resetRecord.expires_at) < new Date()) {
        await AuthQueries.deletePasswordResetRecord(resetRecord.id);
        throw new ApiError(400, 'OTP has expired. Please request a new one.');
      }

      
      const isOtpValid = await bcrypt.compare(otp, resetRecord.otp_hash);
      if (!isOtpValid) {
        throw new ApiError(400, 'Invalid OTP. Please check and try again.');
      }

      
      const salt = await bcrypt.genSalt(10);
      const newPasswordHash = await bcrypt.hash(new_password, salt);

      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        await AuthQueries.updateUserPassword(connection, user.id, newPasswordHash);
        await AuthQueries.markPasswordResetUsed(connection, resetRecord.id);
        
        await AuthQueries.deleteUserSessions(user.id, connection);
        await connection.commit();
      } catch (err) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }

      logger.info(`[ResetPassword] Password reset successfully for user ID ${user.id}`);

      return res.status(200).json(
        responseHelper.success('Password reset successfully. Please log in with your new password.')
      );
    } catch (error) {
      return next(error);
    }
  },
};

module.exports = AuthController;
