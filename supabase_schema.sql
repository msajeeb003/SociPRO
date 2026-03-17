-- SociPRO Supabase Database Schema
-- Run this block in the Supabase SQL Editor to initialize the tables

-- 1. Trends Table
CREATE TABLE IF NOT EXISTS trends (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  source TEXT,
  url TEXT,
  snippet TEXT,
  trend_score INTEGER DEFAULT 0,
  virality_score REAL DEFAULT 0,
  dominant_trigger TEXT,
  discovered_at TIMESTAMPTZ DEFAULT now(),
  niche TEXT
);

-- 2. Scripts Table
CREATE TABLE IF NOT EXISTS scripts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trend_id UUID REFERENCES trends(id) ON DELETE CASCADE,
  type TEXT DEFAULT 'short' CHECK (type IN ('short', 'long')),
  hook TEXT,
  meat JSONB,
  cta TEXT,
  caption TEXT,
  hashtags JSONB,
  full_json JSONB,
  estimated_duration INTEGER,
  tone TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Posts Table
CREATE TABLE IF NOT EXISTS posts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  script_id UUID REFERENCES scripts(id) ON DELETE CASCADE,
  trend_id UUID REFERENCES trends(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('instagram', 'youtube', 'facebook')),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'scheduled', 'publishing', 'published', 'failed')),
  post_json JSONB,
  media_path TEXT,
  platform_post_id TEXT,
  platform_url TEXT,
  scheduled_for TEXT,
  published_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. Pipeline Runs Table
CREATE TABLE IF NOT EXISTS pipeline_runs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  status TEXT DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed')),
  trends_found INTEGER DEFAULT 0,
  stories_selected INTEGER DEFAULT 0,
  scripts_generated INTEGER DEFAULT 0,
  posts_created INTEGER DEFAULT 0,
  posts_published INTEGER DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMPTZ DEFAULT now(),
  completed_at TIMESTAMPTZ,
  duration_ms INTEGER
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status);
CREATE INDEX IF NOT EXISTS idx_posts_platform ON posts(platform);
CREATE INDEX IF NOT EXISTS idx_runs_status ON pipeline_runs(status);
