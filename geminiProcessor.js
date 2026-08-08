/**
 * geminiProcessor.js
 * 
 * Google Gemini AI Batch Summarization & Data Extraction Engine.
 * Aggregates email batches into efficient single-prompt requests using @google/generative-ai
 * to stay well within free-tier API daily quota limits (1-2 API calls vs 30+).
 */

const { GoogleGenerativeAI, SchemaType } = require('@google/generative-ai');
const config = require('./config');

const genAI = new GoogleGenerativeAI(config.gemini.apiKey);

/**
 * System Prompt instructing Gemini on strict JSON batch analysis,
 * IEEE prioritization, and user profile context pre-filling.
 */
const SYSTEM_PROMPT = `
You are an expert executive email analyst and autonomous assistant for Emmanuel Ugwuagba.
Your role is to analyze a list of incoming emails and return a strict JSON ARRAY containing an analysis object for EACH email.

### USER CONTEXT FOR PRE-FILLING FORMS:
- Full Name: ${config.userContext.fullName}
- University/Institution: ${config.userContext.university}
- Role/Position: ${config.userContext.role}

### INSTRUCTIONS FOR EACH EMAIL IN THE BATCH:
1. **email_index**: The 0-based index of the email in the input batch.
2. **importance_score (1-10)**: Rate urgency from 1 (newsletter/spam) to 10 (critical event/immediate action). Give IEEE emails at least +2 importance boost.
3. **summary**: Concise 2-3 sentence executive summary.
4. **is_ieee**: Set to true if email originates from or mentions IEEE.
5. **call_to_action**: Array of step-by-step required action items (empty [] if none).
6. **registration_data**: If email announces an event, webinar, conference, or form, set has_form: true, extract event_name, event_date, event_link, and pre-fill form fields (full_name: "${config.userContext.fullName}", university: "${config.userContext.university}", role: "${config.userContext.role}"). Otherwise set has_form: false.

CRITICAL REQUIREMENT: Your output MUST be a valid JSON array matching the number of input emails.
`;

/**
 * JSON Schema for Batch Analysis Array.
 */
const BATCH_ANALYSIS_SCHEMA = {
  type: SchemaType.ARRAY,
  items: {
    type: SchemaType.OBJECT,
    properties: {
      email_index: { type: SchemaType.INTEGER },
      importance_score: { type: SchemaType.INTEGER },
      summary: { type: SchemaType.STRING },
      is_ieee: { type: SchemaType.BOOLEAN },
      call_to_action: {
        type: SchemaType.ARRAY,
        items: { type: SchemaType.STRING }
      },
      registration_data: {
        type: SchemaType.OBJECT,
        properties: {
          has_form: { type: SchemaType.BOOLEAN },
          event_name: { type: SchemaType.STRING },
          event_date: { type: SchemaType.STRING },
          event_link: { type: SchemaType.STRING },
          prefilled_fields: {
            type: SchemaType.OBJECT,
            properties: {
              full_name: { type: SchemaType.STRING },
              university: { type: SchemaType.STRING },
              role: { type: SchemaType.STRING }
            }
          }
        },
        required: ["has_form"]
      }
    },
    required: ["email_index", "importance_score", "summary", "is_ieee", "call_to_action", "registration_data"]
  }
};

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Analyzes a batch of up to 10 emails in a SINGLE Gemini API request.
 * 
 * @param {Array<Object>} emailBatch - Array of email objects.
 * @returns {Promise<Array<Object>>} Array of analyzed email objects.
 */
async function analyzeBatchWithGemini(emailBatch) {
  const modelName = config.gemini.model;
  let attempts = 0;
  const maxRetries = config.gemini.maxRetries;

  let promptContent = `PLEASE ANALYZE THE FOLLOWING ${emailBatch.length} EMAIL(S):\n\n`;
  emailBatch.forEach((email, idx) => {
    promptContent += `--- EMAIL INDEX [${idx}] ---\n`;
    promptContent += `From: ${email.from}\n`;
    promptContent += `Subject: ${email.subject}\n`;
    promptContent += `Date: ${email.date}\n`;
    promptContent += `Flagged IEEE (Preliminary): ${email.is_ieee_flag ? 'YES' : 'NO'}\n`;
    promptContent += `Content:\n${email.body.substring(0, 1500)}\n\n`;
  });

  while (attempts < maxRetries) {
    attempts++;
    try {
      console.log(`[GEMINI PROCESSOR] Sending batch of ${emailBatch.length} email(s) to Gemini API (${modelName})... Attempt ${attempts}/${maxRetries}`);

      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: SYSTEM_PROMPT,
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: BATCH_ANALYSIS_SCHEMA,
          temperature: 0.2,
        }
      });

      const result = await model.generateContent(promptContent);
      const rawText = result && result.response ? result.response.text() : '[]';

      let parsedArray = [];
      try {
        parsedArray = JSON.parse(rawText);
      } catch (e) {
        const cleanJson = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
        parsedArray = JSON.parse(cleanJson);
      }

      // Map analyzed array back to original email objects
      return emailBatch.map((email, idx) => {
        const analysis = parsedArray.find(item => item.email_index === idx) || parsedArray[idx] || {};
        return {
          uid: email.uid,
          messageId: email.messageId,
          from: email.from,
          subject: email.subject,
          date: email.date,
          importance_score: analysis.importance_score || (email.is_ieee_flag ? 8 : 5),
          summary: analysis.summary || `Notification from ${email.from} regarding "${email.subject}".`,
          is_ieee: Boolean(analysis.is_ieee || email.is_ieee_flag),
          call_to_action: Array.isArray(analysis.call_to_action) ? analysis.call_to_action : (email.is_ieee_flag ? ['Review IEEE email details in inbox.'] : []),
          registration_data: analysis.registration_data || { has_form: false, prefilled_fields: {} }
        };
      });

    } catch (error) {
      console.error(`[GEMINI PROCESSOR ERROR] Batch attempt ${attempts} failed:`, error.message);

      const isRateLimit = error.status === 429 || error.message.includes('429') || error.message.includes('Quota');

      if (isRateLimit && attempts < maxRetries) {
        console.log(`[GEMINI PROCESSOR] Free tier rate limit reached. Waiting 10s before retry...`);
        await sleep(10000);
      } else {
        console.warn(`[GEMINI PROCESSOR] Returning fallback metadata for batch of ${emailBatch.length} email(s).`);
        return emailBatch.map(email => ({
          uid: email.uid,
          messageId: email.messageId,
          from: email.from,
          subject: email.subject,
          date: email.date,
          importance_score: email.is_ieee_flag ? 8 : 5,
          summary: email.is_ieee_flag
            ? `⚡ IEEE Notification from ${email.from} regarding "${email.subject}".`
            : `Notification from ${email.from} regarding "${email.subject}".`,
          is_ieee: email.is_ieee_flag,
          call_to_action: email.is_ieee_flag ? ['Review IEEE email details in inbox.'] : [],
          registration_data: { has_form: false, prefilled_fields: {} }
        }));
      }
    }
  }
}

/**
 * Main batch processing manager. Splits emails into chunks of 8 to optimize token usage & API calls.
 * 
 * @param {Array<Object>} emails - List of parsed emails.
 * @returns {Promise<Array<Object>>} Aggregated analyzed email objects.
 */
async function processEmails(emails) {
  if (!emails || emails.length === 0) {
    return [];
  }

  console.log(`[GEMINI PROCESSOR] Starting optimized batch analysis for ${emails.length} email(s)...`);
  
  const CHUNK_SIZE = 8;
  const allResults = [];

  for (let i = 0; i < emails.length; i += CHUNK_SIZE) {
    const batch = emails.slice(i, i + CHUNK_SIZE);
    console.log(`[GEMINI PROCESSOR] Processing batch ${Math.floor(i / CHUNK_SIZE) + 1}/${Math.ceil(emails.length / CHUNK_SIZE)} (${batch.length} emails)...`);
    const batchResults = await analyzeBatchWithGemini(batch);
    allResults.push(...batchResults);
    if (i + CHUNK_SIZE < emails.length) {
      await sleep(1000);
    }
  }

  return allResults;
}

module.exports = {
  processEmails,
  SYSTEM_PROMPT
};
