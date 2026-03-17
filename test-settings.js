const http = require('http');
const data = JSON.stringify({ niche: 'Crypto trading', geminiApiKey: 'test_gemini_key_123' });
const req = http.request({
  hostname: 'localhost',
  port: 3000,
  path: '/api/settings',
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Content-Length': data.length }
}, (res) => {
  let body = '';
  res.on('data', chunk => body += chunk);
  res.on('end', () => console.log('Response:', body));
});
req.on('error', console.error);
req.write(data);
req.end();
