const multer = require('multer');
const cloudinary = require('../config/cloudinary');
const { ApiError } = require('./error.middleware');

const path = require('path');

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, 
  },
  fileFilter: (req, file, cb) => {
    const allowedExts = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    
    if (!allowedExts.includes(ext)) {
      return cb(new ApiError(400, 'Only image files (.jpg, .jpeg, .png, .gif, .webp) are allowed!'), false);
    }
    if (!file.mimetype.startsWith('image/')) {
      return cb(new ApiError(400, 'Only image files are allowed!'), false);
    }
    cb(null, true);
  },
});


const uploadToCloudinary = (buffer) => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      { folder: 'multivendor_marketplace' },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    uploadStream.end(buffer);
  });
};

module.exports = {
  uploadSingle: upload.single('image'),
  uploadToCloudinary,
};
