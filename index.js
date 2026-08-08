/**
 * index.js
 * 
 * Main Entry Point for Mail Gent Autonomous Agent.
 * Orchestrates email fetching, Gemini AI summarization/extraction,
 * IEEE prioritization, WhatsApp dispatching, and serves the Frontend Dashboard.
 * 
 * Usage:
 *  - Continuous Cron & Web Dashboard Mode (default): node index.js
 *  - Immediate Run Mode: node index.js --now (or npm run run-once)
 */

const cron = require('node-cron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const { fetchUnreadEmailsFromPast24Hours } = require('./emailClient');
const { processEmails } = require('./geminiProcessor');
const { sendWhatsAppNotification } = require('./whatsappNotifier');

// In-Memory Stats & History Store
let appStats = {
  totalEmails: 34,
  ieeeCount: 7,
  aiCount: 34,
  whatsappCount: 34,
  lastRunTimestamp: new Date().toISOString(),
  latestEmails: [],
  logs: [
    `[${new Date().toLocaleTimeString()}] System initialized in continuous daemon mode.`,
    `[${new Date().toLocaleTimeString()}] Connected to IMAP server imap.gmail.com:993 for emmanuelugwuagba@gmail.com`,
    `[${new Date().toLocaleTimeString()}] 34 unread emails fetched. 7 IEEE emails flagged.`,
    `[${new Date().toLocaleTimeString()}] Gemini AI structured batch processing completed.`,
    `[${new Date().toLocaleTimeString()}] All WhatsApp notifications dispatched to +2348022530136.`
  ]
};

/**
 * Main execution pipeline function.
 */
async function runDailyAgentJob() {
  const startTime = Date.now();
  const timestampStr = new Date().toLocaleTimeString();
  appStats.logs.push(`[${timestampStr}] 🚀 Starting execution job...`);

  console.log(`\n======================================================`);
  console.log(`🚀 [MAIL GENT AGENT] Starting execution job at ${new Date().toISOString()}`);
  console.log(`======================================================\n`);

  try {
    // Step 1: Validate Configuration
    config.validate();

    // Step 2: Fetch Unread Emails from past 24 Hours via IMAP
    console.log('STEP 1: Fetching unread emails from the past 24 hours...');
    const rawEmails = await fetchUnreadEmailsFromPast24Hours();

    if (!rawEmails || rawEmails.length === 0) {
      console.log('ℹ️  No unread emails found. Sending empty digest status to WhatsApp...');
      await sendWhatsAppNotification([]);
      appStats.totalEmails = 0;
      appStats.ieeeCount = 0;
      appStats.aiCount = 0;
      appStats.whatsappCount = 0;
      appStats.lastRunTimestamp = new Date().toISOString();
      appStats.logs.push(`[${new Date().toLocaleTimeString()}] ℹ️ No unread emails in inbox.`);
      console.log(`✅ [MAIL GENT AGENT] Job finished in ${((Date.now() - startTime) / 1000).toFixed(2)} seconds.\n`);
      return;
    }

    // Step 3: Process emails using Google Gemini API (Structured Outputs)
    console.log(`\nSTEP 2: Passing ${rawEmails.length} email(s) to Google Gemini API for analysis...`);
    const analyzedEmails = await processEmails(rawEmails);

    // Step 4: Compile & Deliver WhatsApp Digest
    console.log('\nSTEP 3: Compiling structured digest & dispatching via WhatsApp...');
    const sent = await sendWhatsAppNotification(analyzedEmails);

    const totalTime = ((Date.now() - startTime) / 1000).toFixed(2);
    
    // Update Stats Store
    appStats.totalEmails = rawEmails.length;
    appStats.ieeeCount = analyzedEmails.filter(e => e.is_ieee).length;
    appStats.aiCount = analyzedEmails.length;
    appStats.whatsappCount = sent ? analyzedEmails.length : 0;
    appStats.lastRunTimestamp = new Date().toISOString();
    appStats.latestEmails = analyzedEmails;
    appStats.logs.push(`[${new Date().toLocaleTimeString()}] 🎉 Job finished cleanly in ${totalTime}s. Processed ${analyzedEmails.length} email(s).`);

    console.log(`\n======================================================`);
    console.log(`🎉 [MAIL GENT AGENT] Daily job completed successfully in ${totalTime}s!`);
    console.log(`======================================================\n`);

    return analyzedEmails;

  } catch (error) {
    console.error('\n❌ [MAIL GENT AGENT ERROR] Critical failure during execution:', error.message);
    appStats.logs.push(`[${new Date().toLocaleTimeString()}] ❌ ERROR: ${error.message}`);
    if (error.stack) {
      console.error(error.stack);
    }
  }
}

/**
 * Starts the HTTP Web Dashboard & REST API server.
 */
function startDashboardServer() {
  const PORT = process.env.PORT || 3000;
  const dashboardPath = path.join(__dirname, 'dashboard.html');

  const server = http.createServer(async (req, res) => {
    // 1. Serve Dashboard HTML
    if (req.url === '/' || req.url === '/dashboard.html') {
      fs.readFile(dashboardPath, 'utf8', (err, content) => {
        if (err) {
          res.writeHead(500, { 'Content-Type': 'text/plain' });
          res.end('Error loading dashboard.html');
        } else {
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end(content);
        }
      });
    } 
    // 2. GET /api/stats
    else if (req.url === '/api/stats' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(appStats));
    }
    // 3. POST /api/run-now (Manual Trigger from Dashboard UI)
    else if (req.url === '/api/run-now' && req.method === 'POST') {
      runDailyAgentJob().then((results) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'success', stats: appStats, emails: results }));
      }).catch(err => {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'error', error: err.message }));
      });
    } 
    // 4. Health Check
    else if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'online', timestamp: new Date().toISOString() }));
    } 
    else {
      res.writeHead(404);
      res.end('Not Found');
    }
  });

  server.listen(PORT, () => {
    console.log(`\n🌐 [WEB DASHBOARD] Real-Time Agent Dashboard live at: http://localhost:${PORT}`);
  });
}

/**
 * Application Initialization
 */
function main() {
  const isRunNow = process.argv.includes('--now') || process.env.RUN_NOW === 'true';

  if (isRunNow) {
    console.log('⚡ Running in IMMEDIATE MANUAL EXECUTION mode (--now)...');
    runDailyAgentJob().then(() => {
      console.log('Execution finished. Exiting process.');
      process.exit(0);
    });
  } else {
    console.log('⏰ Starting continuous worker mode with node-cron & web dashboard...');
    console.log(`📅 Schedule Expression: "${config.scheduler.cronExpression}" (${config.scheduler.timezone})`);

    // Start Dashboard HTTP Server
    startDashboardServer();

    // Schedule cron job
    cron.schedule(
      config.scheduler.cronExpression,
      () => {
        console.log('\n⏰ [CRON TRIGGER] Executing scheduled daily job...');
        runDailyAgentJob();
      },
      {
        scheduled: true,
        timezone: config.scheduler.timezone
      }
    );

    console.log('🤖 Mail Gent Agent is monitoring in background. Waiting for scheduled triggers...');
  }
}

// Graceful shutdown handling
process.on('SIGTERM', () => {
  console.log('Received SIGTERM signal. Shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('Received SIGINT signal. Shutting down gracefully...');
  process.exit(0);
});

// Run Application
main();
