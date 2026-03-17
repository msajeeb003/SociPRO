/**
 * SociPRO — Config Module
 * Loads environment variables and exports a validated config object.
 */

const path = require('path');
const fs = require('fs');
const envPath = path.resolve(__dirname, '..', '.env');
require('dotenv').config({ path: envPath });

const baseDir = process.env.VERCEL ? '/tmp' : path.resolve(__dirname, '..');

const config = {
  // ── General ──
  niche: process.env.NICHE || 'AI technology',
  port: parseInt(process.env.PORT, 10) || 3000,
  mode: process.env.MODE || 'mock', // 'live' or 'mock'

  // ── Paths ──
  outputDir: path.resolve(baseDir, 'output'),
  imagesDir: path.resolve(baseDir, 'output', 'images'),
  videosDir: path.resolve(baseDir, 'output', 'videos'),
  postsDir: path.resolve(baseDir, 'output', 'posts'),
  runsDir: path.resolve(baseDir, 'output', 'runs'),
  dbPath: path.resolve(baseDir, 'socipro.db'),

  // ── AI ──
  geminiApiKey: process.env.GEMINI_API_KEY || '',

  // ── Meta (Facebook + Instagram) ──
  meta: {
    accessToken: process.env.META_ACCESS_TOKEN || '',
    pageId: process.env.META_PAGE_ID || '',
    igBusinessAccountId: process.env.IG_BUSINESS_ACCOUNT_ID || '',
  },

  // ── YouTube ──
  youtube: {
    apiKey: process.env.YOUTUBE_API_KEY || '',
    clientId: process.env.YOUTUBE_CLIENT_ID || '',
    clientSecret: process.env.YOUTUBE_CLIENT_SECRET || '',
    refreshToken: process.env.YOUTUBE_REFRESH_TOKEN || '',
  },

  // ── News APIs ──
  newsdataApiKey: process.env.NEWSDATA_API_KEY || '',

  // ── Supabase ──
  supabase: {
    url: process.env.SUPABASE_URL || '',
    key: process.env.SUPABASE_ANON_KEY || '',
  },

  // ── Scheduling ──
  discoveryIntervalHours: parseInt(process.env.DISCOVERY_INTERVAL_HOURS, 10) || 6,
  autoPostEnabled: process.env.AUTO_POST_ENABLED === 'true',

  // ── Platform Optimal Posting Times (UTC offsets applied at runtime) ──
  postingSchedule: {
    instagram: { times: ['07:00', '12:00', '19:00'], maxPerDay: 2 },
    youtube:   { times: ['14:00', '16:00'],          maxPerDay: 2 },
    facebook:  { times: ['13:00', '15:00'],          maxPerDay: 2 },
  },
};

/**
 * Ensure output directories exist.
 */
function ensureDirectories() {
  const fs = require('fs');
  const dirs = [config.outputDir, config.imagesDir, config.videosDir, config.postsDir, config.runsDir];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      try {
        fs.mkdirSync(dir, { recursive: true });
      } catch (err) {
        console.warn(`[Config] Failed to create directory ${dir}: ${err.message}`);
      }
    }
  }
}

// Create dirs on import
ensureDirectories();

/**
 * Updates the .env file with new values and reloads them into the running config.
 * @param {Object} updates - Key-value pairs to update in the .env file.
 */
function updateEnv(updates) {
  let envContent = '';
  if (fs.existsSync(envPath)) {
    envContent = fs.readFileSync(envPath, 'utf8');
  }

  // Update existing or add new
  for (const [key, value] of Object.entries(updates)) {
    const regex = new RegExp(`^${key}=.*$`, 'm');
    const newValue = `${key}=${value}`;

    if (regex.test(envContent)) {
      envContent = envContent.replace(regex, newValue);
    } else {
      envContent += `\n${newValue}`;
    }

    // Update current process env
    process.env[key] = value;
  }

  try {
    fs.writeFileSync(envPath, envContent.trim() + '\n', 'utf8');
  } catch (err) {
    console.warn('[Config] Could not persist .env (expected in serverless):', err.message);
  }

  // Reload necessary dynamic config properties
  config.niche = process.env.NICHE || config.niche;
  config.mode = process.env.MODE || config.mode;
  config.autoPostEnabled = process.env.AUTO_POST_ENABLED === 'true';
  config.geminiApiKey = process.env.GEMINI_API_KEY || config.geminiApiKey;
  config.meta.accessToken = process.env.META_ACCESS_TOKEN || config.meta.accessToken;
  config.meta.pageId = process.env.META_PAGE_ID || config.meta.pageId;
  config.meta.igBusinessAccountId = process.env.IG_BUSINESS_ACCOUNT_ID || config.meta.igBusinessAccountId;
  config.youtube.apiKey = process.env.YOUTUBE_API_KEY || config.youtube.apiKey;
  config.youtube.clientId = process.env.YOUTUBE_CLIENT_ID || config.youtube.clientId;
  config.youtube.clientSecret = process.env.YOUTUBE_CLIENT_SECRET || config.youtube.clientSecret;
  config.youtube.refreshToken = process.env.YOUTUBE_REFRESH_TOKEN || config.youtube.refreshToken;
  config.newsdataApiKey = process.env.NEWSDATA_API_KEY || config.newsdataApiKey;
  config.supabase.url = process.env.SUPABASE_URL || config.supabase.url;
  config.supabase.key = process.env.SUPABASE_ANON_KEY || config.supabase.key;
}

config.updateEnv = updateEnv;
module.exports = config;
