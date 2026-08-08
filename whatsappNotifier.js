/**
 * whatsappNotifier.js
 * 
 * WhatsApp Formatting & Delivery Engine.
 * Compiles processed JSON email analyses into structured WhatsApp markdown messages.
 * Places IEEE emails at the very top, followed by high-priority non-IEEE emails.
 * Handles Twilio WhatsApp API dispatching with message chunking for long payloads.
 */

const twilio = require('twilio');
const config = require('./config');

/**
 * Formats a single analyzed email into WhatsApp Markdown syntax.
 */
function formatSingleEmail(email, index) {
  const ieeeBadge = email.is_ieee ? '⚡ *[IEEE PRIORITY]*' : '';
  const score = (typeof email.importance_score === 'number' && !isNaN(email.importance_score)) 
    ? email.importance_score 
    : (email.is_ieee ? 8 : 5);
  
  const scoreStars = '⭐'.repeat(Math.min(Math.max(Math.round(score / 2), 1), 5));
  
  let block = `*${index}. ${email.subject}*\n`;
  if (ieeeBadge) block += `${ieeeBadge}\n`;
  block += `👤 *From:* ${email.from}\n`;
  block += `🔥 *Importance Score:* ${score}/10 (${scoreStars})\n`;
  block += `📝 *Summary:* ${email.summary}\n`;

  // Action Items / Call to Action
  if (email.call_to_action && email.call_to_action.length > 0) {
    block += `🎯 *Call to Action / Next Steps:*\n`;
    email.call_to_action.forEach((action) => {
      block += `   • ${action}\n`;
    });
  }

  // Event & Form Registration Data
  const reg = email.registration_data;
  if (reg && reg.has_form) {
    block += `📋 *Event / Registration Form:* ${reg.event_name || 'Event Link Available'}\n`;
    if (reg.event_date) block += `   📅 *Date:* ${reg.event_date}\n`;
    if (reg.event_link) block += `   🔗 *Link:* ${reg.event_link}\n`;
    
    const fields = reg.prefilled_fields || {};
    block += `   ✍️ *Pre-filled Profile Details:*\n`;
    block += `      • Name: ${fields.full_name || config.userContext.fullName}\n`;
    block += `      • Institution: ${fields.university || config.userContext.university}\n`;
    block += `      • Role: ${fields.role || config.userContext.role}\n`;
  }

  block += `\n` + `─`.repeat(25) + `\n`;
  return block;
}

/**
 * Formats an array of analyzed emails into a complete, structured WhatsApp message.
 * IEEE emails are prioritized at the top, followed by high-priority non-IEEE emails.
 * 
 * @param {Array<Object>} analyzedEmails - List of email analysis objects from Gemini.
 * @returns {String} Complete formatted WhatsApp Markdown string.
 */
function buildWhatsAppDigest(analyzedEmails) {
  const dateStr = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });

  if (!analyzedEmails || analyzedEmails.length === 0) {
    return `📬 *DAILY EMAIL DIGEST* (${dateStr})\n\n` +
           `✨ *Status:* All caught up! No unread emails were received in the last 24 hours.\n\n` +
           `🤖 _Mail Gent Autonomous Agent_`;
  }

  // 1. Separate into IEEE and non-IEEE lists
  const ieeeEmails = analyzedEmails
    .filter(e => e.is_ieee)
    .sort((a, b) => (b.importance_score || 8) - (a.importance_score || 8));

  const highPriorityNonIEEE = analyzedEmails
    .filter(e => !e.is_ieee && (e.importance_score || 5) >= 7)
    .sort((a, b) => (b.importance_score || 5) - (a.importance_score || 5));

  const regularEmails = analyzedEmails
    .filter(e => !e.is_ieee && (e.importance_score || 5) < 7)
    .sort((a, b) => (b.importance_score || 5) - (a.importance_score || 5));

  let message = `📬 *DAILY EXECUTIVE EMAIL DIGEST*\n📅 ${dateStr}\n`;
  message += `📊 *Total Processed:* ${analyzedEmails.length} | *IEEE Flagged:* ${ieeeEmails.length}\n`;
  message += `═════════════════════════\n\n`;

  let itemCounter = 1;

  // SECTION 1: IEEE Priority Emails (Top of the WhatsApp message)
  if (ieeeEmails.length > 0) {
    message += `🌟 *IEEE HIGH-PRIORITY EMAILS (${ieeeEmails.length})*\n\n`;
    ieeeEmails.forEach(email => {
      message += formatSingleEmail(email, itemCounter++);
    });
  }

  // SECTION 2: High Priority Non-IEEE Emails (Importance >= 7)
  if (highPriorityNonIEEE.length > 0) {
    message += `📌 *IMPORTANT GENERAL EMAILS (${highPriorityNonIEEE.length})*\n\n`;
    highPriorityNonIEEE.forEach(email => {
      message += formatSingleEmail(email, itemCounter++);
    });
  }

  // SECTION 3: Standard / Low Priority Emails
  if (regularEmails.length > 0) {
    message += `📑 *OTHER EMAILS (${regularEmails.length})*\n\n`;
    regularEmails.forEach(email => {
      message += formatSingleEmail(email, itemCounter++);
    });
  }

  message += `\n🤖 _Sent autonomously by Mail Gent Agent for Emmanuel Ugwuagba_`;
  return message;
}

/**
 * Splits a long text message into chunks of maximum length (e.g. 1500 chars)
 * without breaking line blocks.
 * 
 * @param {String} fullText - The complete message text.
 * @param {Number} maxChunkSize - Max length per message chunk (default 1500 for safety).
 * @returns {Array<String>} Array of message chunk strings.
 */
function chunkWhatsAppMessage(fullText, maxChunkSize = 1500) {
  if (fullText.length <= maxChunkSize) {
    return [fullText];
  }

  const chunks = [];
  const lines = fullText.split('\n');
  let currentChunk = '';

  for (const line of lines) {
    if ((currentChunk + '\n' + line).length > maxChunkSize) {
      chunks.push(currentChunk.trim());
      currentChunk = line;
    } else {
      currentChunk += (currentChunk ? '\n' : '') + line;
    }
  }

  if (currentChunk.trim().length > 0) {
    chunks.push(currentChunk.trim());
  }

  return chunks.map((chunk, index) => `📱 *[Part ${index + 1}/${chunks.length}]*\n\n` + chunk);
}

/**
 * Delivers formatted WhatsApp message(s) via Twilio API.
 * 
 * @param {Array<Object>} analyzedEmails - Array of email objects from Gemini.
 * @returns {Promise<Boolean>} True if sent successfully.
 */
async function sendWhatsAppNotification(analyzedEmails) {
  const fullMessage = buildWhatsAppDigest(analyzedEmails);
  const chunks = chunkWhatsAppMessage(fullMessage);

  console.log(`[WHATSAPP NOTIFIER] Preparing to send ${chunks.length} message chunk(s) via Twilio...`);

  const client = (config.twilio.accountSid && config.twilio.authToken)
    ? twilio(config.twilio.accountSid, config.twilio.authToken)
    : null;

  if (!client) {
    console.warn('[WHATSAPP NOTIFIER WARNING] Twilio credentials missing in configuration!');
    console.log('\n--- PRINTING LOCAL DIGEST OUTPUT ---\n');
    console.log(fullMessage);
    console.log('\n--- END LOCAL DIGEST OUTPUT ---\n');
    return false;
  }

  const fromNumber = config.twilio.fromNumber.startsWith('whatsapp:')
    ? config.twilio.fromNumber
    : `whatsapp:${config.twilio.fromNumber}`;

  const toNumber = config.twilio.toNumber.startsWith('whatsapp:')
    ? config.twilio.toNumber
    : `whatsapp:${config.twilio.toNumber}`;

  try {
    for (let i = 0; i < chunks.length; i++) {
      const response = await client.messages.create({
        from: fromNumber,
        to: toNumber,
        body: chunks[i]
      });

      console.log(`[WHATSAPP NOTIFIER] Sent chunk ${i + 1}/${chunks.length}. Twilio SID: ${response.sid}`);
    }

    console.log('[WHATSAPP NOTIFIER] All WhatsApp notifications delivered successfully! 🎉');
    return true;

  } catch (error) {
    console.error('[WHATSAPP NOTIFIER ERROR] Twilio dispatch notice:', error.message);
    if (error.message.includes('ContentSid Required')) {
      console.warn('📌 Note: Twilio WhatsApp Sandbox requires your phone (+2348022530136) to send "join <sandbox-code>" to +1 415 523 8886 to receive freeform WhatsApp messages.');
    }
    console.log('\n--- PRINTING DIGEST OUTPUT ---\n');
    console.log(fullMessage);
    return false;
  }
}

module.exports = {
  buildWhatsAppDigest,
  chunkWhatsAppMessage,
  sendWhatsAppNotification
};
