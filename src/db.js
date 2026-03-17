/**
 * SociPRO — Database Module
 * SQLite database via sql.js (pure JavaScript, no native deps).
 * Tables: trends, scripts, posts, pipeline_runs
 */

const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const { v4: uuidv4 } = require('uuid');

let db;
let SQL;

/**
 * Initialize the database and create tables if they don't exist.
 * @returns {Promise<Object>} The SQL.js database instance
 */
async function initDatabase() {
  if (db) return db;

  SQL = await initSqlJs();

  // Load existing DB file if it exists, otherwise create new
  if (fs.existsSync(config.dbPath)) {
    const buffer = fs.readFileSync(config.dbPath);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS trends (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      source TEXT,
      url TEXT,
      snippet TEXT,
      trend_score INTEGER DEFAULT 0,
      virality_score REAL DEFAULT 0,
      dominant_trigger TEXT,
      discovered_at TEXT DEFAULT (datetime('now')),
      niche TEXT
    );

    CREATE TABLE IF NOT EXISTS scripts (
      id TEXT PRIMARY KEY,
      trend_id TEXT,
      type TEXT CHECK(type IN ('short', 'long')) DEFAULT 'short',
      hook TEXT,
      meat TEXT,
      cta TEXT,
      caption TEXT,
      hashtags TEXT,
      full_json TEXT,
      estimated_duration INTEGER,
      tone TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (trend_id) REFERENCES trends(id)
    );

    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      script_id TEXT,
      trend_id TEXT,
      platform TEXT CHECK(platform IN ('instagram', 'youtube', 'facebook')) NOT NULL,
      status TEXT CHECK(status IN ('pending', 'scheduled', 'publishing', 'published', 'failed')) DEFAULT 'pending',
      post_json TEXT,
      media_path TEXT,
      platform_post_id TEXT,
      platform_url TEXT,
      scheduled_for TEXT,
      published_at TEXT,
      error_message TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (script_id) REFERENCES scripts(id),
      FOREIGN KEY (trend_id) REFERENCES trends(id)
    );

    CREATE TABLE IF NOT EXISTS pipeline_runs (
      id TEXT PRIMARY KEY,
      status TEXT CHECK(status IN ('running', 'completed', 'failed')) DEFAULT 'running',
      trends_found INTEGER DEFAULT 0,
      stories_selected INTEGER DEFAULT 0,
      scripts_generated INTEGER DEFAULT 0,
      posts_created INTEGER DEFAULT 0,
      posts_published INTEGER DEFAULT 0,
      error_message TEXT,
      started_at TEXT DEFAULT (datetime('now')),
      completed_at TEXT,
      duration_ms INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status);
    CREATE INDEX IF NOT EXISTS idx_posts_platform ON posts(platform);
    CREATE INDEX IF NOT EXISTS idx_runs_status ON pipeline_runs(status);
  `);

  console.log('[DB] Database initialized at', config.dbPath);
  return db;
}

/**
 * Persist the in-memory database to disk.
 */
function saveDatabase() {
  if (!db) return;
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(config.dbPath, buffer);
}

// ── Helper: convert sql.js result set to array of objects ──

function queryAll(sql, params = []) {
  const stmt = getDb().prepare(sql);
  if (params.length) stmt.bind(params);

  const results = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();
  return results;
}

function runSql(sql, params = []) {
  const db = getDb();
  db.run(sql, params);
  saveDatabase();
}

// ── Helper Functions ────────────────────────────────────────

function insertTrend(trend) {
  const id = uuidv4();
  runSql(
    `INSERT OR REPLACE INTO trends (id, title, source, url, snippet, trend_score, virality_score, dominant_trigger, niche)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, trend.title, trend.source, trend.url, trend.snippet, trend.trendScore || 0, trend.viralityScore || 0, trend.dominantTrigger || '', config.niche]
  );
  return id;
}

function insertScript(script, trendId) {
  const id = uuidv4();
  runSql(
    `INSERT INTO scripts (id, trend_id, type, hook, meat, cta, caption, hashtags, full_json, estimated_duration, tone)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, trendId, script.type || 'short',
      script.hook || '', JSON.stringify(script.meat || []),
      script.cta || '', script.caption || '',
      JSON.stringify(script.hashtags || []),
      JSON.stringify(script),
      script.estimatedDuration || 45, script.tone || '',
    ]
  );
  return id;
}

function insertPost(post, scriptId, trendId) {
  const id = uuidv4();
  runSql(
    `INSERT INTO posts (id, script_id, trend_id, platform, status, post_json, media_path, scheduled_for)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, scriptId, trendId, post.platform, 'pending', JSON.stringify(post), post.mediaPath || '', post.scheduledFor || '']
  );
  return id;
}

function updatePostStatus(postId, status, platformData = {}) {
  runSql(
    `UPDATE posts SET status = ?, platform_post_id = ?, platform_url = ?, published_at = ?, error_message = ?
     WHERE id = ?`,
    [
      status,
      platformData.postId || null,
      platformData.url || null,
      status === 'published' ? new Date().toISOString() : null,
      platformData.error || null,
      postId,
    ]
  );
}

function updatePostData(postId, newPostJson) {
  runSql(
    `UPDATE posts SET post_json = ? WHERE id = ?`,
    [JSON.stringify(newPostJson), postId]
  );
}

function logRunStart() {
  const id = uuidv4();
  runSql(`INSERT INTO pipeline_runs (id, status) VALUES (?, 'running')`, [id]);
  return id;
}

function logRunComplete(runId, stats, error = null) {
  runSql(
    `UPDATE pipeline_runs
     SET status = ?, trends_found = ?, stories_selected = ?, scripts_generated = ?,
         posts_created = ?, posts_published = ?, error_message = ?, completed_at = datetime('now'),
         duration_ms = ?
     WHERE id = ?`,
    [
      error ? 'failed' : 'completed',
      stats.trendsFound || 0, stats.storiesSelected || 0,
      stats.scriptsGenerated || 0, stats.postsCreated || 0,
      stats.postsPublished || 0, error,
      stats.durationMs || 0, runId,
    ]
  );
}

function getRecentRuns(limit = 20) {
  return queryAll(`SELECT * FROM pipeline_runs ORDER BY started_at DESC LIMIT ?`, [limit]);
}

function getPendingPosts() {
  return queryAll(`SELECT * FROM posts WHERE status IN ('pending', 'scheduled') ORDER BY created_at DESC`);
}

function getRecentPosts(limit = 50) {
  return queryAll(`SELECT * FROM posts ORDER BY created_at DESC LIMIT ?`, [limit]);
}

function getRecentTrends(limit = 30) {
  return queryAll(`SELECT * FROM trends ORDER BY discovered_at DESC LIMIT ?`, [limit]);
}

function getDb() {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}

module.exports = {
  initDatabase,
  getDb,
  insertTrend,
  insertScript,
  insertPost,
  updatePostStatus,
  updatePostData,
  logRunStart,
  logRunComplete,
  getRecentRuns,
  getPendingPosts,
  getRecentPosts,
  getRecentTrends,
  saveDatabase,
};
