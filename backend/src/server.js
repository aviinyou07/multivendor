const app = require('./app');
const config = require('./config/env');
const { testConnection } = require('./config/db');
const logger = require('./utils/logger');

let server;


const exitHandler = () => {
  if (server) {
    server.close(() => {
      logger.info('HTTP Server stopped.');
      process.exit(1);
    });
  } else {
    process.exit(1);
  }
};

const unexpectedErrorHandler = (error) => {
  logger.error('CRITICAL UNEXPECTED ERROR: %o', error);
  exitHandler();
};

process.on('uncaughtException', unexpectedErrorHandler);
process.on('unhandledRejection', unexpectedErrorHandler);

process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Cleaning up resources...');
  if (server) {
    server.close();
  }
});

const startServer = async () => {
  try {
    
    await testConnection();

    
    const BackgroundJobs = require('./utils/background-jobs');
    BackgroundJobs.startRunner(5000);

    
    server = app.listen(config.port, () => {
      logger.info(`Multi-Vendor API server is listening on port ${config.port} inside [${config.env}] mode.`);
    });
  } catch (error) {
    logger.error('Fatal initialization error, shutting down: %s', error.stack || error.message);
    process.exit(1);
  }
};

startServer();
