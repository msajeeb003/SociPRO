/**
 * SociPRO — Database Module (Supabase Vercel Version)
 * Uses @supabase/supabase-js for Vercel compatibility.
 * Tables: trends, scripts, posts, pipeline_runs
 */

const { createClient } = require('@supabase/supabase-js');
const { v4: uuidv4 } = require('uuid');
const config = require('./config');

let supabase = null;

/**
 * Initialize the database connection.
 * @returns {Object} The Supabase client instance
 */
async function initDatabase() {
  if (supabase) return supabase;

  if (!config.supabase.url || !config.supabase.key) {
    console.error('[DB] Missing Supabase URL or Anon Key. Database will fail.');
  }

  supabase = createClient(config.supabase.url, config.supabase.key, {
    auth: { persistSession: false },
  });

  console.log('[DB] Supabase client initialized');
  return supabase;
}

/**
 * No-op function since Supabase is cloud-hosted.
 */
function saveDatabase() {
  // Cloud database, no local saving needed.
}

function getDb() {
  if (!supabase) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return supabase;
}

// ── Helper Functions ────────────────────────────────────────

async function insertTrend(trend) {
  const id = uuidv4();
  const db = getDb();
  await db.from('trends').insert({
    id,
    title: trend.title,
    source: trend.source,
    url: trend.url,
    snippet: trend.snippet,
    trend_score: trend.trendScore || 0,
    virality_score: trend.viralityScore || 0,
    dominant_trigger: trend.dominantTrigger || '',
    niche: config.niche,
    discovered_at: new Date().toISOString()
  });
  return id;
}

async function insertScript(script, trendId) {
  const id = uuidv4();
  const db = getDb();
  await db.from('scripts').insert({
    id,
    trend_id: trendId,
    type: script.type || 'short',
    hook: script.hook || '',
    meat: JSON.stringify(script.meat || []),
    cta: script.cta || '',
    caption: script.caption || '',
    hashtags: JSON.stringify(script.hashtags || []),
    full_json: JSON.stringify(script),
    estimated_duration: script.estimatedDuration || 45,
    tone: script.tone || '',
    created_at: new Date().toISOString()
  });
  return id;
}

async function insertPost(post, scriptId, trendId) {
  const id = uuidv4();
  const db = getDb();
  await db.from('posts').insert({
    id,
    script_id: scriptId,
    trend_id: trendId,
    platform: post.platform,
    status: 'pending',
    post_json: JSON.stringify(post),
    media_path: post.mediaPath || '',
    scheduled_for: post.scheduledFor || null,
    created_at: new Date().toISOString()
  });
  return id;
}

async function updatePostStatus(postId, status, platformData = {}) {
  const db = getDb();
  await db.from('posts').update({
    status,
    platform_post_id: platformData.postId || null,
    platform_url: platformData.url || null,
    error_message: platformData.error || null,
    published_at: status === 'published' ? new Date().toISOString() : null,
  }).eq('id', postId);
}

async function updatePostData(postId, newPostJson) {
  const db = getDb();
  await db.from('posts').update({
    post_json: JSON.stringify(newPostJson)
  }).eq('id', postId);
}

async function logRunStart() {
  const id = uuidv4();
  const db = getDb();
  await db.from('pipeline_runs').insert({
    id,
    status: 'running',
    started_at: new Date().toISOString()
  });
  return id;
}

async function logRunComplete(runId, stats, error = null) {
  const db = getDb();
  await db.from('pipeline_runs').update({
    status: error ? 'failed' : 'completed',
    trends_found: stats.trendsFound || 0,
    stories_selected: stats.storiesSelected || 0,
    scripts_generated: stats.scriptsGenerated || 0,
    posts_created: stats.postsCreated || 0,
    posts_published: stats.postsPublished || 0,
    error_message: error || null,
    completed_at: new Date().toISOString(),
    duration_ms: stats.durationMs || 0
  }).eq('id', runId);
}

async function getRecentRuns(limit = 20) {
  const db = getDb();
  const { data } = await db.from('pipeline_runs').select('*').order('started_at', { ascending: false }).limit(limit);
  return data || [];
}

async function getPendingPosts() {
  const db = getDb();
  const { data } = await db.from('posts').select('*').in('status', ['pending', 'scheduled']).order('created_at', { ascending: false });
  return data || [];
}

async function getRecentPosts(limit = 50) {
  const db = getDb();
  const { data } = await db.from('posts').select('*').order('created_at', { ascending: false }).limit(limit);
  return data || [];
}

async function getRecentTrends(limit = 30) {
  const db = getDb();
  const { data } = await db.from('trends').select('*').order('discovered_at', { ascending: false }).limit(limit);
  return data || [];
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
