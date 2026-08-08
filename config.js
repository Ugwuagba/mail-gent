/**
 * config.js
 * 
 * Centralized Configuration Manager & User Context Profile.
 * Reads environment variables from .env / host environment.
 */

require('dotenv').config();

module.exports = {
  // 1. IMAP Settings
  imap: {
    user: process.env.IMAP_USER || '',
    password: process.env.IMAP_PASSWORD || '',
    host: process.env.IMAP_HOST || 'imap.gmail.com',
    port: parseInt(process.env.IMAP_PORT, 10) || 993,
    tls: process.env.IMAP_TLS !== 'false',
    mailbox: process.env.IMAP_MAILBOX || 'INBOX',
    connTimeout: 15000,
    authTimeout: 10000,
  },

  // 2. Google Gemini AI Settings
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    maxRetries: 3,
    baseRetryDelayMs: 2000,
  },

  // 3. Twilio / WhatsApp Settings
  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID || '',
    authToken: process.env.TWILIO_AUTH_TOKEN || '',
    fromNumber: process.env.TWILIO_WHATSAPP_NUMBER || '',
    toNumber: process.env.RECIPIENT_WHATSAPP_NUMBER || '',
  },

  // 4. User Profile Context for Form Pre-filling
  userContext: {
    fullName: process.env.USER_FULL_NAME || 'Emmanuel Ugwuagba',
    university: process.env.USER_UNIVERSITY || 'ESUT',
    role: process.env.USER_ROLE || 'IEEE Student Branch Media Lead',
  },

  // 5. App & Cron Settings
  scheduler: {
    cronExpression: process.env.CRON_SCHEDULE || '0 8 * * *',
    timezone: process.env.TIMEZONE || 'Africa/Lagos',
  },

  /**
   * Validate that all critical environment variables are set before proceeding.
   */
  validate() {
    const requiredVars = [
      'IMAP_USER',
      'IMAP_PASSWORD',
      'GEMINI_API_KEY',
      'TWILIO_ACCOUNT_SID',
      'TWILIO_AUTH_TOKEN',
      'TWILIO_WHATSAPP_NUMBER',
      'RECIPIENT_WHATSAPP_NUMBER'
    ];

    const missing = requiredVars.filter((varName) => !process.env[varName]);
    if (missing.length > 0) {
      console.warn(`\n⚠️  [CONFIG NOTICE] The following environment variables are missing:\n   - ${missing.join('\n   - ')}\nSet them in your Render Dashboard or local .env file.\n`);
    }
  }
};
