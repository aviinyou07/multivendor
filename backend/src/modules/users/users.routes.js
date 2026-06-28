const express = require('express');
const UsersController = require('./users.controller');
const auth = require('../../middlewares/auth.middleware');
const validate = require('../../middlewares/validate.middleware');
const { updateProfileSchema, updatePasswordSchema } = require('../../utils/users.validators');

const router = express.Router();


router.use(auth);


router.get(
  '/profile',
  UsersController.getProfile
);


router.put(
  '/profile',
  validate(updateProfileSchema),
  UsersController.updateProfile
);


router.patch(
  '/password',
  validate(updatePasswordSchema),
  UsersController.updatePassword
);


router.delete(
  '/profile',
  UsersController.deleteProfile
);



module.exports = router;
