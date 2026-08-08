# 📬 Mail Gent — Autonomous Daily Email Processing & Summarization Agent

An autonomous Node.js email processing agent built for **Emmanuel Ugwuagba** (IEEE Student Branch Media Lead). It fetches unread emails daily, heavily prioritizes **IEEE** communications, passes email content to **Google Gemini AI** for structured JSON analysis & form pre-filling extractions, and delivers formatted executive alerts via **WhatsApp** (Twilio API).

---

## 🌟 Key Features

1. **Autonomous Daily Fetching**: Connects securely via IMAP to pull unread emails received in the last 24 hours.
2. **IEEE Prioritization**: Automatically flags and prioritizes IEEE emails at the very top of your WhatsApp summary report.
3. **Structured AI Summarization (Gemini API)**: Uses Google Gemini AI with **Structured JSON Outputs (`responseSchema`)** to produce:
   - **Importance Score** (1-10 rating).
   - **Executive Summary** (2-3 concise sentences).
   - **Step-by-step Call to Action list**.
   - **Event & Registration Extractions** with pre-filled profile details (*Emmanuel Ugwuagba*, *ESUT*, *IEEE Student Branch Media Lead*).
4. **WhatsApp Markdown Notifications**: Sends clean, readable, formatted alerts via Twilio WhatsApp API (with auto-chunking for long digests).
5. **Render-Ready Deployment**: Configured to run as a **Background Worker** or **Web Service** on Render using `node-cron`.

---

## 📂 Project Architecture & File Structure

```
Mail Gent/
├── package.json               # Dependencies and CLI run scripts
├── .env.example               # Template for environment variables
├── config.js                  # Centralized configuration & user context
├── emailClient.js             # IMAP mail fetcher & IEEE keyword flagger
├── geminiProcessor.js         # Gemini API client with Structured JSON schema & retries
├── whatsappNotifier.js       # WhatsApp markdown formatter & Twilio message chunker
├── index.js                   # Main application entry point & cron scheduler
└── README.md                  # Complete documentation and setup guide
```

---

## 🛠️ Prerequisites & API Setup Guide

### 1. Google Gemini API Key Setup
1. Go to [Google AI Studio](https://aistudio.google.com/).
2. Log in with your Google account.
3. Click **"Get API Key"** and select or create a project.
4. Copy your API key and set it as `GEMINI_API_KEY` in your `.env` file.

---

### 2. Email Integration (Gmail IMAP Setup)

For Gmail, standard password authentication is disabled. You must generate an **App Password**:

1. Ensure **2-Step Verification** is enabled on your Google Account:
   - Go to [Google Account Security](https://myaccount.google.com/security).
2. Under "How you sign in to Google", select **2-Step Verification**.
3. Scroll to the bottom and select **App passwords**.
4. Type an app name (e.g., `Mail Gent Agent`) and click **Create**.
5. Copy the generated 16-character password (without spaces).
6. Set the following in your `.env` file:
   ```env
   IMAP_HOST=imap.gmail.com
   IMAP_PORT=993
   IMAP_TLS=true
   IMAP_USER=your_email@gmail.com
   IMAP_PASSWORD=your_16_char_app_password
   IMAP_MAILBOX=INBOX
   ```

> *Note: For Outlook, Yahoo, or custom domain email hosts, use your provider's IMAP host and port (e.g., `outlook.office365.com` port 993).*

---

### 3. Twilio WhatsApp API Setup

1. Create a free account at [Twilio](https://www.twilio.com/).
2. In the Twilio Console Dashboard, locate your **Account SID** and **Auth Token**.
3. Navigate to **Messaging > Try it out > Send a WhatsApp message** to set up the **Twilio WhatsApp Sandbox**:
   - Send the join code (e.g., `join <sandbox-word>`) from your WhatsApp number to the Twilio WhatsApp Sandbox number (`+1 415 523 8886`).
4. Set the following in your `.env` file:
   ```env
   TWILIO_ACCOUNT_SID=ACXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
   TWILIO_AUTH_TOKEN=your_auth_token_here
   TWILIO_WHATSAPP_NUMBER=whatsapp:+14155238886
   RECIPIENT_WHATSAPP_NUMBER=whatsapp:+2348012345678
   ```

---

## 🔑 Environment Variables Reference

| Variable Name | Description | Default / Example |
| :--- | :--- | :--- |
| `IMAP_HOST` | IMAP server hostname | `imap.gmail.com` |
| `IMAP_PORT` | IMAP server port | `993` |
| `IMAP_TLS` | Enable TLS encryption | `true` |
| `IMAP_USER` | Email account username | `example@gmail.com` |
| `IMAP_PASSWORD` | IMAP password or App Password | `xxxx xxxx xxxx xxxx` |
| `IMAP_MAILBOX` | Folder to read unread emails from | `INBOX` |
| `GEMINI_API_KEY` | Google Gemini API Key | `AIzaSy...` |
| `GEMINI_MODEL` | Gemini AI model identifier | `gemini-2.5-flash` |
| `TWILIO_ACCOUNT_SID` | Twilio Account SID | `ACxxxx...` |
| `TWILIO_AUTH_TOKEN` | Twilio Auth Token | `xxxx...` |
| `TWILIO_WHATSAPP_NUMBER` | Twilio WhatsApp sender number | `whatsapp:+14155238886` |
| `RECIPIENT_WHATSAPP_NUMBER` | Your WhatsApp number with country code | `whatsapp:+2348012345678` |
| `USER_FULL_NAME` | Name for form pre-filling | `Emmanuel Ugwuagba` |
| `USER_UNIVERSITY` | University/Institution | `ESUT` |
| `USER_ROLE` | User role | `IEEE Student Branch Media Lead` |
| `CRON_SCHEDULE` | Cron schedule expression | `0 8 * * *` (Daily at 8:00 AM) |
| `TIMEZONE` | Cron schedule timezone | `Africa/Lagos` |

---

## 🚀 Local Installation & Manual Run

1. **Clone or navigate to the project folder:**
   ```bash
   cd "Mail Gent"
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure Environment Variables:**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` with your actual API keys and IMAP settings.

4. **Test Immediate Manual Execution (`--now` flag):**
   ```bash
   npm run run-once
   ```
   *This immediately connects to your inbox, fetches unread emails, runs Gemini AI analysis, and sends a WhatsApp message.*

5. **Start Continuous Cron Background Worker:**
   ```bash
   npm start
   ```

---

## 🤖 System Prompt for Gemini API

The Gemini API is configured with a strict System Prompt and Structured JSON Schema (`responseSchema`) inside `geminiProcessor.js`:

```javascript
const SYSTEM_PROMPT = `
You are an expert executive email analyst and autonomous assistant for Emmanuel Ugwuagba.
Your role is to analyze incoming emails and return a strict, valid JSON response summarizing the email content, evaluating urgency/importance, detecting IEEE affiliation, identifying step-by-step action items, and extracting event registration context with pre-filled form fields.

USER CONTEXT FOR PRE-FILLING FORMS:
- Full Name: Emmanuel Ugwuagba
- University/Institution: ESUT
- Role/Position: IEEE Student Branch Media Lead

INSTRUCTIONS:
1. Importance Score (1-10): Rate urgency from 1 to 10. Give IEEE emails at least +2 importance boost.
2. Summary: Provide a 2-3 sentence concise executive summary.
3. IEEE Detection (is_ieee): Set to true if email originates from or mentions IEEE.
4. Call to Action (call_to_action): Step-by-step required tasks.
5. Registration Data (registration_data): Extract event name, date, link, and pre-fill form fields using Emmanuel's context.
`;
```

---

## ☁️ Deploying to Render (Background Worker / Web Service)

### Option A: Render Web Service (Recommended for Free Tier)
Render's Web Service plan allows continuous node execution and provides free hosting with health checks.

1. **Push your code to GitHub / GitLab:**
   ```bash
   git init
   git add .
   git commit -m "Initial commit of Mail Gent agent"
   git remote add origin https://github.com/your-username/mail-gent.git
   git push -u origin main
   ```

2. **Create New Web Service on Render:**
   - Log into [Render Dashboard](https://dashboard.render.com/).
   - Click **New +** > **Web Service**.
   - Connect your GitHub repository.
   - Configure the service settings:
     - **Name**: `mail-gent-agent`
     - **Environment**: `Node`
     - **Build Command**: `npm install`
     - **Start Command**: `npm start`
   - Scroll to **Environment Variables** and add all key-value pairs from your `.env` file (`IMAP_USER`, `IMAP_PASSWORD`, `GEMINI_API_KEY`, `TWILIO_ACCOUNT_SID`, etc.).
   - Click **Create Web Service**.

### Option B: Render Background Worker
If you have a Render paid plan, you can deploy as a dedicated **Background Worker**:
- **Start Command**: `npm start`
- **Worker Instance**: Background Worker instance handles `node-cron` without needing a port listener.

---

## 🧪 Error Handling & Reliability Features

- **Empty Inbox Safety**: Gracefully handles 0 unread emails without throwing errors.
- **API Rate Limiting & Retries**: `geminiProcessor.js` implements exponential backoff retries (HTTP 429 / 5xx error recovery).
- **WhatsApp Message Chunking**: Automatically breaks long digests exceeding WhatsApp's character limit into clean numbered parts (`[Part 1/2]`, `[Part 2/2]`).
- **Connection Cleanup**: Ensures IMAP connections are safely closed in `finally` blocks.

---

## 👤 Author & Support
Created for **Emmanuel Ugwuagba**  
*Role*: IEEE Student Branch Media Lead, ESUT  
*Tech Stack*: Node.js, Google Gemini AI API, IMAP (`imap-simple`), Twilio WhatsApp API, Render.
