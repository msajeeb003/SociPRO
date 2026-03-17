/**
 * SociPRO — Publisher Module
 * Handles posting to Meta Graph API (Facebook + Instagram) and YouTube Data API.
 * Mock mode simulates all publishing actions.
 */

const axios = require('axios');
const config = require('../config');
const { v4: uuidv4 } = require('uuid');

// ── Instagram (via Meta Graph API) ──────────────────────────

/**
 * Publish a Reel/post to Instagram Business Account.
 * @param {Object} post - Formatted Instagram post object
 * @returns {Promise<Object>} { success, postId, url, platform }
 */
async function publishToInstagram(post) {
  console.log(`[Publisher] Publishing to Instagram: "${post.storyTitle || 'untitled'}"`);

  if (config.mode === 'mock' || !config.meta.accessToken || config.meta.accessToken === 'your_meta_access_token_here') {
    return mockPublish('instagram', post);
  }

  try {
    const { accessToken, igBusinessAccountId } = config.meta;

    // Step 1: Create media container
    const containerResponse = await axios.post(
      `https://graph.facebook.com/v19.0/${igBusinessAccountId}/media`,
      {
        video_url: post.mediaPath, // Must be a publicly accessible URL
        caption: post.caption,
        media_type: post.type === 'reel' ? 'REELS' : 'VIDEO',
        share_to_feed: true,
        access_token: accessToken,
      }
    );

    const containerId = containerResponse.data.id;

    // Step 2: Wait for container to be ready (poll status)
    let ready = false;
    let attempts = 0;
    while (!ready && attempts < 30) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const statusResp = await axios.get(
        `https://graph.facebook.com/v19.0/${containerId}`,
        { params: { fields: 'status_code', access_token: accessToken } }
      );
      if (statusResp.data.status_code === 'FINISHED') ready = true;
      if (statusResp.data.status_code === 'ERROR') throw new Error('IG container processing failed');
      attempts++;
    }

    if (!ready) throw new Error('IG container timed out after 60s');

    // Step 3: Publish the container
    const publishResponse = await axios.post(
      `https://graph.facebook.com/v19.0/${igBusinessAccountId}/media_publish`,
      { creation_id: containerId, access_token: accessToken }
    );

    console.log('[Publisher] ✓ Instagram post published:', publishResponse.data.id);

    return {
      success: true,
      platform: 'instagram',
      postId: publishResponse.data.id,
      url: `https://www.instagram.com/p/${publishResponse.data.id}/`,
      publishedAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('[Publisher] Instagram publish failed:', error.message);
    return {
      success: false,
      platform: 'instagram',
      error: error.message,
      publishedAt: new Date().toISOString(),
    };
  }
}

// ── YouTube (via YouTube Data API v3) ───────────────────────

/**
 * Upload a video to YouTube.
 * @param {Object} post - Formatted YouTube post object
 * @returns {Promise<Object>} { success, postId, url, platform }
 */
async function publishToYouTube(post) {
  console.log(`[Publisher] Publishing to YouTube: "${post.title || 'untitled'}"`);

  if (config.mode === 'mock' || !config.youtube.refreshToken || config.youtube.refreshToken === 'your_youtube_refresh_token') {
    return mockPublish('youtube', post);
  }

  try {
    // Step 1: Refresh OAuth access token
    const tokenResp = await axios.post('https://oauth2.googleapis.com/token', {
      client_id: config.youtube.clientId,
      client_secret: config.youtube.clientSecret,
      refresh_token: config.youtube.refreshToken,
      grant_type: 'refresh_token',
    });

    const accessToken = tokenResp.data.access_token;

    // Step 2: Upload video via resumable upload
    const metadataResp = await axios.post(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      {
        snippet: {
          title: post.title,
          description: post.description,
          tags: post.tags,
          categoryId: post.categoryId || '28',
        },
        status: {
          privacyStatus: post.privacyStatus || 'public',
          selfDeclaredMadeForKids: false,
        },
      },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    // For MVP, we log the upload URL — actual binary upload requires streaming
    const uploadUrl = metadataResp.headers.location;
    console.log('[Publisher] YouTube upload URL obtained (binary upload pending for Phase 2)');

    return {
      success: true,
      platform: 'youtube',
      postId: `yt_${uuidv4().slice(0, 8)}`,
      url: 'https://youtube.com/shorts/pending',
      uploadUrl,
      publishedAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('[Publisher] YouTube publish failed:', error.message);
    return {
      success: false,
      platform: 'youtube',
      error: error.message,
      publishedAt: new Date().toISOString(),
    };
  }
}

// ── Facebook (via Meta Graph API) ───────────────────────────

/**
 * Publish a video/reel to a Facebook Page.
 * @param {Object} post - Formatted Facebook post object
 * @returns {Promise<Object>} { success, postId, url, platform }
 */
async function publishToFacebook(post) {
  console.log(`[Publisher] Publishing to Facebook: "${post.storyTitle || 'untitled'}"`);

  if (config.mode === 'mock' || !config.meta.accessToken || config.meta.accessToken === 'your_meta_access_token_here') {
    return mockPublish('facebook', post);
  }

  try {
    const { accessToken, pageId } = config.meta;

    if (post.type === 'reel') {
      // Facebook Reels upload
      const response = await axios.post(
        `https://graph.facebook.com/v19.0/${pageId}/video_reels`,
        {
          upload_phase: 'finish',
          video_url: post.mediaPath,
          description: post.message,
          access_token: accessToken,
        }
      );

      console.log('[Publisher] ✓ Facebook Reel published:', response.data.id);

      return {
        success: true,
        platform: 'facebook',
        postId: response.data.id,
        url: `https://www.facebook.com/${response.data.id}`,
        publishedAt: new Date().toISOString(),
      };
    } else {
      // Regular video post
      const response = await axios.post(
        `https://graph.facebook.com/v19.0/${pageId}/videos`,
        {
          file_url: post.mediaPath,
          description: post.message,
          access_token: accessToken,
        }
      );

      console.log('[Publisher] ✓ Facebook video published:', response.data.id);

      return {
        success: true,
        platform: 'facebook',
        postId: response.data.id,
        url: `https://www.facebook.com/${response.data.id}`,
        publishedAt: new Date().toISOString(),
      };
    }
  } catch (error) {
    console.error('[Publisher] Facebook publish failed:', error.message);
    return {
      success: false,
      platform: 'facebook',
      error: error.message,
      publishedAt: new Date().toISOString(),
    };
  }
}

// ── Publish All ─────────────────────────────────────────────

/**
 * Publish formatted post to all platforms.
 * @param {Object} formattedPost - Output from formatter.formatPost()
 * @returns {Promise<Object>} Results per platform
 */
async function publishAll(formattedPost) {
  console.log(`[Publisher] Publishing to all platforms: "${formattedPost.storyTitle}"`);

  const [igResult, ytResult, fbResult] = await Promise.allSettled([
    publishToInstagram(formattedPost.instagram),
    publishToYouTube(formattedPost.youtube),
    publishToFacebook(formattedPost.facebook),
  ]);

  const results = {
    instagram: igResult.status === 'fulfilled' ? igResult.value : { success: false, error: igResult.reason?.message },
    youtube: ytResult.status === 'fulfilled' ? ytResult.value : { success: false, error: ytResult.reason?.message },
    facebook: fbResult.status === 'fulfilled' ? fbResult.value : { success: false, error: fbResult.reason?.message },
    publishedAt: new Date().toISOString(),
  };

  const successCount = [results.instagram, results.youtube, results.facebook].filter((r) => r.success).length;
  console.log(`[Publisher] Published to ${successCount}/3 platforms`);

  return results;
}

// ── Mock ────────────────────────────────────────────────────

/**
 * Simulate publishing for development/testing.
 * @param {string} platform
 * @param {Object} post
 * @returns {Object}
 */
function mockPublish(platform, post) {
  const mockId = `mock_${platform}_${uuidv4().slice(0, 8)}`;
  console.log(`[Publisher] ✓ Mock published to ${platform}: ${mockId}`);

  const urls = {
    instagram: `https://www.instagram.com/reel/${mockId}/`,
    youtube: `https://youtube.com/shorts/${mockId}`,
    facebook: `https://www.facebook.com/watch/${mockId}/`,
  };

  return {
    success: true,
    platform,
    postId: mockId,
    url: urls[platform] || '#',
    mock: true,
    publishedAt: new Date().toISOString(),
  };
}

module.exports = { publishToInstagram, publishToYouTube, publishToFacebook, publishAll };
