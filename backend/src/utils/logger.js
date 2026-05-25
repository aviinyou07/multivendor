const winston = require('winston');
const config = require('../config/env');
const AuditLogger = require('./audit');

const enumerateErrorFormat = winston.format((info) => {
  if (info instanceof Error) {
    Object.assign(info, { message: info.stack });
  }
  return info;
});


class DbLogTransport extends winston.Transport {
  log(info, callback) {
    setImmediate(() => {
      this.emit('logged', info);
    });

    const level = info.level || 'info';
    const message = info.message || '';
    const context = {
      timestamp: info.timestamp,
      ...info,
    };
    delete context.level;
    delete context.message;
    delete context.timestamp;

    
    AuditLogger.logSystemMessage(level, message, context).catch(() => {});

    callback();
  }
}

const logger = winston.createLogger({
  level: config.env === 'development' ? 'debug' : 'info',
  format: winston.format.combine(
    enumerateErrorFormat(),
    config.env === 'development' ? winston.format.colorize() : winston.format.uncolorize(),
    winston.format.splat(),
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.printf(({ timestamp, level, message }) => `${timestamp} [${level}]: ${message}`)
  ),
  transports: [
    new winston.transports.Console({
      stderrLevels: ['error'],
    }),
    new DbLogTransport({
      level: 'warn', 
    }),
  ],
});

module.exports = logger;
