/**
 * SociPRO — Express API Server
 * Serves the dashboard UI and provides REST endpoints for the pipeline.
 */

const express = require('express');
const path = require('path');
const config = require('./config');
const db = require('./db');
const { startScheduler, getSchedulerStatus } = require('./scheduler');
const { runPipeline } = require('./pipeline');
const analytics = require('./modules/analytics');
const { publishAll } = require('./modules/publisher');

const app = express();

// ── Middleware ──
app.use(express.json());

// In Vercel, we must ensure db is initialized before handling requests
app.use(async (req, res, next) => {
  if (process.env.VERCEL && req.path.startsWith('/api')) {
    try {
      await db.initDatabase();
    } catch (err) {
      console.error('[API] DB init error:', err);
    }
  }
  next();
});

app.use(express.static(path.resolve(__dirname, '..', 'public')));

// ── API Routes ──────────────────────────────────────────────

/**
 * GET /api/status — Server health & current state.
 */
app.get('/api/status', (req, res) => {
  const runs = db.getRecentRuns(1);
  const pendingPosts = db.getPendingPosts();
  const scheduler = getSchedulerStatus();

  res.json({
    status: 'ok',
    mode: config.mode,
    niche: config.niche,
    uptime: process.uptime(),
    scheduler,
    lastRun: runs[0] || null,
    pendingPosts: pendingPosts.length,
    autoPostEnabled: config.autoPostEnabled,
    timestamp: new Date().toISOString(),
  });
});

/**
 * GET /api/runs — Recent pipeline run history.
 */
app.get('/api/runs', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 20;
  const runs = db.getRecentRuns(limit);
  res.json({ runs, total: runs.length });
});

/**
 * GET /api/posts — Posts list (all statuses).
 */
app.get('/api/posts', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 50;
  const posts = db.getRecentPosts(limit);

  // Parse JSON fields for the response
  const parsed = posts.map((post) => ({
    ...post,
    post_json: post.post_json ? JSON.parse(post.post_json) : null,
  }));

  res.json({ posts: parsed, total: parsed.length });
});

/**
 * GET /api/trends — Latest discovered trends.
 */
app.get('/api/trends', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 30;
  const trends = db.getRecentTrends(limit);
  res.json({ trends, total: trends.length });
});

/**
 * POST /api/pipeline/run — Manually trigger a pipeline run.
 */
app.post('/api/pipeline/run', async (req, res) => {
  const { storyCount = 3, format = 'short', autoPublish = false } = req.body || {};

  console.log(`\n[API] Manual pipeline run triggered (stories: ${storyCount}, format: ${format})`);

  try {
    const result = await runPipeline({ storyCount, format, autoPublish });
    res.json({ success: true, result });
  } catch (error) {
    console.error('[API] Pipeline run failed:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/posts/:id/publish — Manually publish a specific post.
 */
app.post('/api/posts/:id/publish', async (req, res) => {
  const { id } = req.params;
  console.log(`[API] Manual publish requested for post: ${id}`);

  try {
    const posts = db.getRecentPosts(1000);
    const post = posts.find((p) => p.id === id);

    if (!post) {
      return res.status(404).json({ success: false, error: 'Post not found' });
    }

    const postData = post.post_json ? JSON.parse(post.post_json) : null;
    if (!postData) {
      return res.status(400).json({ success: false, error: 'No post data available' });
    }

    // Build a minimal formatted post for the publisher
    const formattedPost = {
      storyTitle: postData.storyTitle || 'Unknown',
      instagram: postData,
      youtube: postData,
      facebook: postData,
    };

    const result = await publishAll(formattedPost);
    db.updatePostStatus(id, result[post.platform]?.success ? 'published' : 'failed', result[post.platform] || {});

    res.json({ success: true, result });
  } catch (error) {
    console.error('[API] Publish failed:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/posts/:id/edit — Edit a pending post.
 */
app.post('/api/posts/:id/edit', (req, res) => {
  const { id } = req.params;
  const updates = req.body;
  try {
    const posts = db.getRecentPosts(1000);
    const post = posts.find((p) => p.id === id);
    if (!post) {
      return res.status(404).json({ success: false, error: 'Post not found' });
    }
    const currentData = post.post_json ? JSON.parse(post.post_json) : {};
    const newData = { ...currentData, ...updates };
    db.updatePostData(id, newData);
    res.json({ success: true });
  } catch (error) {
    console.error('[API] Edit failed:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/analytics — Fetch combined platform statistics
 */
app.get('/api/analytics', async (req, res) => {
  try {
    const stats = await analytics.getCombinedStats();
    res.json(stats);
  } catch (error) {
    console.error('[API] Analytics fetch failed:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/settings — Retrieve current API keys and config.
 */
app.get('/api/settings', (req, res) => {
  res.json({
    niche: config.niche,
    mode: config.mode,
    autoPostEnabled: config.autoPostEnabled,
    geminiApiKey: config.geminiApiKey,
    metaAccessToken: config.meta.accessToken,
    metaPageId: config.meta.pageId,
    igBusinessAccountId: config.meta.igBusinessAccountId,
    youtubeApiKey: config.youtube.apiKey,
    youtubeClientId: config.youtube.clientId,
    youtubeClientSecret: config.youtube.clientSecret,
    youtubeRefreshToken: config.youtube.refreshToken,
    newsdataApiKey: config.newsdataApiKey
  });
});

/**
 * POST /api/settings — Update API keys and config in the .env file.
 */
app.post('/api/settings', (req, res) => {
  try {
    const updates = req.body;
    
    // Map JSON payload keys to .env variable names
    const envMap = {
      niche: 'NICHE',
      mode: 'MODE',
      autoPostEnabled: 'AUTO_POST_ENABLED',
      geminiApiKey: 'GEMINI_API_KEY',
      metaAccessToken: 'META_ACCESS_TOKEN',
      metaPageId: 'META_PAGE_ID',
      igBusinessAccountId: 'IG_BUSINESS_ACCOUNT_ID',
      youtubeApiKey: 'YOUTUBE_API_KEY',
      youtubeClientId: 'YOUTUBE_CLIENT_ID',
      youtubeClientSecret: 'YOUTUBE_CLIENT_SECRET',
      youtubeRefreshToken: 'YOUTUBE_REFRESH_TOKEN',
      newsdataApiKey: 'NEWSDATA_API_KEY'
    };

    const envUpdates = {};
    for (const [key, value] of Object.entries(updates)) {
      if (envMap[key] !== undefined) {
        envUpdates[envMap[key]] = value;
      }
    }

    config.updateEnv(envUpdates);
    res.json({ success: true, message: 'Settings saved successfully' });
  } catch (error) {
    console.error('[API] Failed to update settings:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── Fallback: serve dashboard for any non-API route ──
app.get('*', (req, res) => {
  res.sendFile(path.resolve(__dirname, '..', 'public', 'index.html'));
});

// ── Start Server ────────────────────────────────────────────

async function start() {
  // Initialize database
  await db.initDatabase();

  app.listen(config.port, () => {
    console.log('\n╔══════════════════════════════════════════╗');
    console.log('║          SociPRO — Server Running         ║');
    console.log('╠══════════════════════════════════════════╣');
    console.log(`║  URL:    http://localhost:${config.port}            ║`);
    console.log(`║  Mode:   ${config.mode.padEnd(31)}║`);
    console.log(`║  Niche:  ${config.niche.padEnd(31).slice(0, 31)}║`);
    console.log(`║  Auto:   ${String(config.autoPostEnabled).padEnd(31)}║`);
    console.log('╚══════════════════════════════════════════╝\n');

    // Start the cron scheduler
    startScheduler();
  });
}

if (!process.env.VERCEL) {
  start();
}

module.exports = app;
