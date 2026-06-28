const UsersQueries = require('./queries/users.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');
const bcrypt = require('bcryptjs');

const UsersController = {
  
  getProfile: async (req, res, next) => {
    try {
      const user = await UsersQueries.findUserById(req.user.id);
      if (!user) {
        throw new ApiError(404, 'User profile not found.');
      }
      return res.status(200).json(
        responseHelper.success('User profile resolved successfully.', user)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  updateProfile: async (req, res, next) => {
    const { name, email, phone } = req.body;

    try {
      
      const emailExists = await UsersQueries.checkEmailExists(email, req.user.id);
      if (emailExists) {
        throw new ApiError(400, 'A user with this email address already exists.');
      }

      
      const phoneExists = await UsersQueries.checkPhoneExists(phone, req.user.id);
      if (phoneExists) {
        throw new ApiError(400, 'A user with this phone number already exists.');
      }

      
      await UsersQueries.updateUserProfile(null, req.user.id, { name, email, phone });

      const updated = await UsersQueries.findUserById(req.user.id);

      return res.status(200).json(
        responseHelper.success('User profile updated successfully.', updated)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  updatePassword: async (req, res, next) => {
    const { old_password, new_password } = req.body;

    try {
      
      const user = await UsersQueries.getPasswordHashByUserId(req.user.id);
      if (!user) {
        throw new ApiError(404, 'User not found.');
      }

      
      const isValid = await bcrypt.compare(old_password, user.password_hash);
      if (!isValid) {
        throw new ApiError(400, 'Invalid current password.');
      }

      
      const salt = await bcrypt.genSalt(10);
      const newHash = await bcrypt.hash(new_password, salt);

      await UsersQueries.updateUserPassword(null, req.user.id, newHash);

      return res.status(200).json(
        responseHelper.success('Password updated successfully.')
      );
    } catch (error) {
      return next(error);
    }
  },

  deleteUserById: async (req, res, next) => {
    try {
      const user = await UsersQueries.findUserById(req.user.id);
      if (!user) {
        throw new ApiError(404, 'User not found.');
      }

      await UsersQueries.deleteUserById(req.user.id);

      return res.status(200).json(
        responseHelper.success('User deleted successfully.')
      );
    } catch (error) {
      return next(error);
    }
  },
};






module.exports = UsersController;
