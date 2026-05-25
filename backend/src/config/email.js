const nodemailer = require('nodemailer');
const config = require('./env');
const logger = require('../utils/logger');


const transporter = nodemailer.createTransport({
  host: config.email.host,
  port: config.email.port,
  secure: config.email.port === 465, 
  auth: {
    user: config.email.user,
    pass: config.email.pass,
  },
});


const sendMail = async (to, subject, html) => {
  
  if (!config.email.host || !config.email.user) {
    logger.warn(`[Email] SMTP not configured. Skipping email to ${to} — Subject: "${subject}"`);
    try {
      const fs = require('fs');
      const otpMatch = html.match(/letter-spacing:12px;">(\d+)</);
      if (otpMatch) {
        fs.writeFileSync('last_otp.txt', otpMatch[1], 'utf8');
      }
    } catch (err) {
      logger.error('Failed to write last_otp.txt: %s', err.message);
    }
    return false;
  }

  try {
    const info = await transporter.sendMail({
      from: `"${config.email.fromName}" <${config.email.fromEmail}>`,
      to,
      subject,
      html,
    });
    logger.info(`[Email] Sent to ${to} — Subject: "${subject}" — MessageID: ${info.messageId}`);
    return true;
  } catch (error) {
    
    logger.error(`[Email] Failed to send to ${to}. Error: ${error.message}`);
    return false;
  }
};

module.exports = { sendMail };
