const { ApiError } = require('./error.middleware');


const validate = (schema, source = 'body') => {
  return (req, res, next) => {
    const dataToValidate = req[source];
    const { value, error } = schema.validate(dataToValidate, {
      abortEarly: false,
      allowUnknown: true,
      stripUnknown: true,
    });

    if (error) {
      
      const errorDetails = error.details.map((detail) => ({
        field: detail.path.join('.'),
        message: detail.message,
      }));

      const apiError = new ApiError(400, 'Validation Error');
      apiError.errors = errorDetails; 
      return next(apiError);
    }

    
    req[source] = value;
    return next();
  };
};

module.exports = validate;
