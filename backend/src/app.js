const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const config = require('./config/env');
const logger = require('./utils/logger');
const { globalLimiter } = require('./middlewares/rate-limit.middleware');
const { errorHandler, ApiError } = require('./middlewares/error.middleware');
const idempotency = require('./middlewares/idempotency.middleware');
const requestIdMiddleware = require('./middlewares/request-id.middleware');
const rootRouter = require('./routes/index');

const app = express();


app.disable('x-powered-by');


const morganStream = {
  write: (message) => logger.info(message.trim()),
};

morgan.token('id', (req) => req.requestId || '-');
const morganFormat = config.env === 'development'
  ? ':id :method :url :status :response-time ms - :res[content-length]'
  : ':id :remote-addr :method :url :status :response-time ms';
app.use(requestIdMiddleware);
app.use(morgan(morganFormat, { stream: morganStream }));


app.use(helmet());


const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true); 
    const allowed = config.cors.allowedOrigins || [];
    if (allowed.includes(origin) || config.env === 'development') {
      return callback(null, true);
    }
    return callback(new Error('CORS policy: Access denied for this origin.'));
  },
  optionsSuccessStatus: 200,
  credentials: true
};
app.use(cors(corsOptions));


app.use(globalLimiter);


app.use(idempotency);





const RefundController = require('./modules/orders/refund.controller');

app.post(
  '/api/webhooks/razorpay',
  express.raw({ type: 'application/json' }),
  
  (req, res, next) => {
    req.rawBody = req.body.toString('utf8');
    try {
      req.body = JSON.parse(req.rawBody);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON payload' });
    }
    next();
  },
  RefundController.handleWebhook
);




app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));


app.use('/api', rootRouter);


app.use((req, res, next) => {
  next(new ApiError(404, `Route not found: ${req.originalUrl}`));
});


app.use(errorHandler);

module.exports = app;

