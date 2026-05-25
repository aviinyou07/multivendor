const { ApiError } = require('./error.middleware');


const allowRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required to access this resource.'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, 'Access denied. You do not have permissions to perform this operation.'));
    }

    return next();
  };
};

module.exports = {
  allowRoles,
};
