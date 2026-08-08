/**
 * emailClient.js
 * 
 * IMAP Email Fetcher & IEEE Filter Service.
 * Connects to IMAP mailbox, fetches unread emails received in the last 24 hours,
 * parses raw MIME emails using `mailparser`, flags IEEE emails, and manages socket cleanup.
 */

const imaps = require('imap-simple');
const { simpleParser } = require('mailparser');
const config = require('./config');

/**
 * Normalizes text for keyword matching.
 */
const containsIEEEKeyword = (text) => {
  if (!text) return false;
  return /\bieee\b/i.test(text);
};

/**
 * Clean and truncate raw text to maintain efficiency when sending to Gemini API.
 */
const sanitizeBodyText = (text, maxLength = 8000) => {
  if (!text) return '';
  // Remove excessive spaces, blank lines, and non-printable characters
  let cleaned = text
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (cleaned.length > maxLength) {
    cleaned = cleaned.substring(0, maxLength) + '\n... [Email Content Truncated]';
  }
  return cleaned;
};

/**
 * Fetches unread emails from the past 24 hours from the IMAP mailbox.
 * 
 * @returns {Promise<Array<Object>>} Array of parsed email objects.
 */
async function fetchUnreadEmailsFromPast24Hours() {
  console.log(`[EMAIL CLIENT] Connecting to IMAP server ${config.imap.host}:${config.imap.port}...`);

  const imapConfig = {
    imap: {
      user: config.imap.user,
      password: config.imap.password,
      host: config.imap.host,
      port: config.imap.port,
      tls: config.imap.tls,
      authTimeout: config.imap.authTimeout,
      tlsOptions: { rejectUnauthorized: false } // Ensures compatibility across mail providers
    }
  };

  let connection;

  try {
    connection = await imaps.connect(imapConfig);
    console.log(`[EMAIL CLIENT] Connected successfully. Opening mailbox '${config.imap.mailbox}'...`);

    await connection.openBox(config.imap.mailbox);

    // Calculate timestamp for 24 hours ago
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // IMAP search criteria: UNSEEN (unread) AND received SINCE 24 hours ago
    const searchCriteria = [
      'UNSEEN',
      ['SINCE', twentyFourHoursAgo]
    ];

    const fetchOptions = {
      bodies: ['HEADER', 'TEXT', ''],
      struct: true,
      markSeen: false // Do not automatically mark as read; keep unread or handle manually
    };

    console.log(`[EMAIL CLIENT] Searching unread emails since: ${twentyFourHoursAgo.toISOString()}`);
    const messages = await connection.search(searchCriteria, fetchOptions);

    if (!messages || messages.length === 0) {
      console.log('[EMAIL CLIENT] 📭 Inbox is empty or no unread emails found from the last 24 hours.');
      await connection.end();
      return [];
    }

    console.log(`[EMAIL CLIENT] Found ${messages.length} unread message(s). Parsing content...`);

    const parsedEmails = [];

    for (const item of messages) {
      try {
        // Extract raw RFC822 body source
        const allParts = item.parts.find(part => part.which === '');
        const rawHeader = item.parts.find(part => part.which === 'HEADER');
        const rawContent = allParts ? allParts.body : (rawHeader ? rawHeader.body : '');

        // Parse RFC822 MIME structure using mailparser
        const parsed = await simpleParser(rawContent);

        const subject = parsed.subject || '(No Subject)';
        const from = parsed.from ? (parsed.from.text || parsed.from.value[0]?.address || 'Unknown Sender') : 'Unknown Sender';
        const date = parsed.date || new Date();
        const textBody = parsed.text || parsed.html || '';
        const cleanedBody = sanitizeBodyText(textBody);

        // Preliminary IEEE Detection check
        const isIEEE = containsIEEEKeyword(subject) ||
                       containsIEEEKeyword(from) ||
                       containsIEEEKeyword(textBody);

        parsedEmails.push({
          uid: item.attributes.uid,
          messageId: parsed.messageId || `uid-${item.attributes.uid}`,
          from,
          subject,
          date: date.toISOString(),
          body: cleanedBody,
          is_ieee_flag: isIEEE
        });

      } catch (parseError) {
        console.error(`[EMAIL CLIENT] Error parsing message UID ${item.attributes?.uid}:`, parseError.message);
        // Fallback for unparseable raw message
        parsedEmails.push({
          uid: item.attributes?.uid,
          messageId: `uid-${item.attributes?.uid}`,
          from: 'Unknown',
          subject: 'Unparseable Email',
          date: new Date().toISOString(),
          body: 'Could not parse email body.',
          is_ieee_flag: false
        });
      }
    }

    console.log(`[EMAIL CLIENT] Successfully parsed ${parsedEmails.length} email(s). IEEE flagged count: ${parsedEmails.filter(e => e.is_ieee_flag).length}`);

    await connection.end();
    return parsedEmails;

  } catch (error) {
    console.error('[EMAIL CLIENT ERROR] Failed during IMAP operation:', error.message);
    if (connection) {
      try { await connection.end(); } catch (_) {}
    }
    throw error;
  }
}

module.exports = {
  fetchUnreadEmailsFromPast24Hours
};
