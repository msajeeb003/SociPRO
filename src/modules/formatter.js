/**
 * SociPRO — Formatter Module
 * Assembles final post payloads as JSON for each target platform.
 * Handles platform-specific formatting (Instagram, YouTube, Facebook).
 */

const path = require('path');
const fs = require('fs');
const config = require('../config');
const { v4: uuidv4 } = require('uuid');

/**
 * Format a post for Instagram Reels.
 * @param {Object} script - Generated script
 * @param {Object} assets - Generated assets (image/video metadata)
 * @param {Object} story - Original story/trend
 * @returns {Object} Instagram-formatted post
 */
function formatInstagramPost(script, assets, story) {
  const hashtags = (script.hashtags || []).slice(0, 30).join(' '); // IG max 30 hashtags
  const caption = `${script.caption || ''}\n\n${hashtags}`.trim();

  return {
    platform: 'instagram',
    type: script.type === 'long' ? 'video' : 'reel',
    caption,
    mediaPath: assets.videoPath || assets.imagePath || '',
    thumbnailPath: assets.thumbnailPath || '',
    aspectRatio: '9:16',
    shareToStory: true,
    storyTitle: story.title,
    metadata: {
      estimatedDuration: script.estimatedDuration || 45,
      tone: script.tone || 'urgent',
      dominantTrigger: story.dominantTrigger || 'utility',
      source: story.source || '',
    },
  };
}

/**
 * Format a post for YouTube (Shorts or long-form).
 * @param {Object} script - Generated script
 * @param {Object} assets - Generated assets
 * @param {Object} story - Original story/trend
 * @returns {Object} YouTube-formatted post
 */
function formatYouTubePost(script, assets, story) {
  const isShort = script.type === 'short';

  const title = isShort
    ? `${story.title} #shorts`
    : (script.title || `${story.title} — Everything You Need To Know`);

  const tags = (script.tags || script.hashtags || []).map((t) => t.replace('#', '')).slice(0, 40);

  const description = isShort
    ? `${script.caption || story.title}\n\n${(script.hashtags || []).join(' ')}`
    : `${script.description || story.snippet || ''}\n\n🔔 Subscribe for more ${config.niche} content!\n\nTimestamps:\n0:00 - Introduction\n1:00 - ${script.sections?.[0]?.heading || 'What Happened'}\n3:00 - ${script.sections?.[1]?.heading || 'Why It Matters'}\n5:00 - ${script.sections?.[2]?.heading || 'What You Should Do'}\n\n${tags.map((t) => `#${t}`).join(' ')}`;

  return {
    platform: 'youtube',
    type: isShort ? 'short' : 'video',
    title: title.slice(0, 100), // YT title max ~100 chars
    description: description.slice(0, 5000),
    tags,
    mediaPath: assets.videoPath || '',
    thumbnailPath: assets.thumbnailPath || assets.imagePath || '',
    categoryId: '28', // Science & Technology (default)
    privacyStatus: 'public',
    isShort,
    storyTitle: story.title,
    metadata: {
      estimatedDuration: script.estimatedDuration || 45,
      tone: script.tone || 'urgent',
    },
  };
}

/**
 * Format a post for Facebook (Reels or long-form).
 * @param {Object} script - Generated script
 * @param {Object} assets - Generated assets
 * @param {Object} story - Original story/trend
 * @returns {Object} Facebook-formatted post
 */
function formatFacebookPost(script, assets, story) {
  // FB caption: shorter, no excessive hashtags (3-5 max)
  const hashtags = (script.hashtags || []).slice(0, 5).join(' ');
  const caption = `${script.caption || story.title}\n\n${hashtags}`.trim();

  return {
    platform: 'facebook',
    type: script.type === 'long' ? 'video' : 'reel',
    message: caption,
    mediaPath: assets.videoPath || assets.imagePath || '',
    thumbnailPath: assets.thumbnailPath || '',
    storyTitle: story.title,
    metadata: {
      estimatedDuration: script.estimatedDuration || 45,
      isEligibleForInStream: (script.estimatedDuration || 0) >= 180, // 3+ min
      tone: script.tone || 'urgent',
    },
  };
}

/**
 * Format the complete post package for all platforms.
 * Saves formatted JSON to output/posts/ directory.
 * @param {Object} script - Generated script
 * @param {Object} assets - Generated assets (image/video metadata)
 * @param {Object} story - Original story/trend
 * @returns {Object} { instagram, youtube, facebook, savedPath, id }
 */
function formatPost(script, assets, story) {
  console.log(`[Formatter] Formatting post for all platforms: "${story.title}"`);

  const postId = uuidv4().slice(0, 8);
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `post_${postId}_${timestamp}.json`;
  const savedPath = path.join(config.postsDir, filename);

  const formatted = {
    id: postId,
    filename,
    storyTitle: story.title,
    scriptType: script.type || 'short',
    createdAt: new Date().toISOString(),
    instagram: formatInstagramPost(script, assets, story),
    youtube: formatYouTubePost(script, assets, story),
    facebook: formatFacebookPost(script, assets, story),
    assets: {
      imagePath: assets.imagePath || null,
      videoPath: assets.videoPath || null,
      thumbnailPath: assets.thumbnailPath || null,
    },
    savedPath,
  };

  // Save to disk
  fs.writeFileSync(savedPath, JSON.stringify(formatted, null, 2));
  console.log(`[Formatter] ✓ Post saved: ${filename}`);

  return formatted;
}

module.exports = { formatPost, formatInstagramPost, formatYouTubePost, formatFacebookPost };
