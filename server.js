#!/usr/bin/env node

const http = require('http');
const https = require('https');
const querystring = require('querystring');

const BREVO_API_KEY = process.env.BREVO_API_KEY || 'YOUR_BREVO_API_KEY';
const TO_EMAIL = process.env.TO_EMAIL || 'jon.erik@applause.no';
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || 'YOUR_TELEGRAM_BOT_TOKEN';
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID || 'YOUR_TELEGRAM_CHAT_ID';

const PORT = 3000;

function sendEmail(formData) {
  return new Promise((resolve, reject) => {
    const emailData = JSON.stringify({
      sender: { name: 'Applause Website', email: 'jon.erik@applause.no' },
      to: [{ email: TO_EMAIL, name: 'Jon Nordskog' }],
      replyTo: { email: formData.email, name: formData.name },
      subject: `New Contact Form: ${formData.name} from ${formData.company || 'N/A'}`,
      htmlContent: `<h2>New Contact Form Submission</h2><p><strong>Name:</strong> ${formData.name}</p><p><strong>Email:</strong> ${formData.email}</p><p><strong>Company:</strong> ${formData.company || 'Not provided'}</p><p><strong>Message:</strong></p><p>${formData.message.replace(/\n/g, '<br>')}</p><hr><p><em>Submitted from applause.no contact form</em></p>`
    });

    const options = {
      hostname: 'api.brevo.com',
      port: 443,
      path: '/v3/smtp/email',
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': BREVO_API_KEY,
        'content-type': 'application/json',
        'Content-Length': emailData.length
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(JSON.parse(data));
        } else {
          reject(new Error(`Email failed: ${res.statusCode} ${data}`));
        }
      });
    });

    req.on('error', reject);
    req.write(emailData);
    req.end();
  });
}

function sendTelegram(formData) {
  return new Promise((resolve, reject) => {
    const message = `🎯 *New Applause Contact Form!*

📧 *Name:* ${formData.name}
✉️ *Email:* ${formData.email}
🏢 *Company:* ${formData.company || 'Not provided'}

💬 *Message:*
${formData.message}

---
Reply directly to: ${formData.email}`;

    const telegramData = querystring.stringify({
      chat_id: TELEGRAM_CHAT_ID,
      text: message,
      parse_mode: 'Markdown'
    });

    const options = {
      hostname: 'api.telegram.org',
      port: 443,
      path: `/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': telegramData.length
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(JSON.parse(data));
        } else {
          reject(new Error(`Telegram failed: ${res.statusCode} ${data}`));
        }
      });
    });

    req.on('error', reject);
    req.write(telegramData);
    req.end();
  });
}

const server = http.createServer(async (req, res) => {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  if (req.method === 'POST' && req.url === '/submit') {
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', async () => {
      try {
        const formData = JSON.parse(body);

        // Validate
        if (!formData.name || !formData.email || !formData.message) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Missing required fields' }));
          return;
        }

        // Send both notifications
        await Promise.all([
          sendEmail(formData),
          sendTelegram(formData)
        ]);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, message: 'Form submitted successfully!' }));
      } catch (error) {
        console.error('Error:', error);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to send notifications' }));
      }
    });
  } else {
    res.writeHead(404);
    res.end('Not Found');
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Form backend running on http://0.0.0.0:${PORT}`);
  console.log(`Listening for POST requests on /submit`);
});
