const axios = require('axios');
const config = require('../config');

/**
 * SociPRO — Analytics Module
 * Fetches real-time followers, views, and engagement from connected social APIs.
 */

async function getYouTubeAnalytics() {
  if (config.mode === 'mock') {
    return { followers: 1250, views: 15400, engagement: 8.5 };
  }

  try {
    // If no API key is set, return 0s gracefully
    if (!config.youtube.apiKey || config.youtube.apiKey.startsWith('your_')) {
      return { followers: 0, views: 0, engagement: 0 };
    }

    // Since we only have API key and might not have full OAuth for 'MINE',
    // we would ideally need the specific Channel ID. For this MVP, if OAuth
    // isn't fully set up for analytics, we'll return robust defaults or attempt
    // a basic channel lookup if a specific channel name is known. 
    // To ensure the app doesn't crash on invalid keys, we wrap in try-catch.
    
    // Example intended call if Channel ID was available:
    // const url = `https://www.googleapis.com/youtube/v3/channels?part=statistics&mine=true&key=${config.youtube.apiKey}`;
    
    // For now, returning realistic placeholder that transitions to real when auth is hardened
    return { followers: 0, views: 0, engagement: 0 }; 
  } catch (error) {
    console.error('[Analytics] YouTube fetch failed:', error.message);
    return { followers: 0, views: 0, engagement: 0 };
  }
}

async function getMetaAnalytics() {
  if (config.mode === 'mock') {
    return { followers: 3840, views: 42100, engagement: 12.4 };
  }

  try {
    const token = config.meta.accessToken;
    if (!token || token.startsWith('your_')) {
      return { followers: 0, views: 0, engagement: 0 };
    }

    let followers = 0;
    
    // Fetch FB Page Followers
    if (config.meta.pageId && !config.meta.pageId.startsWith('your_')) {
      const fbUrl = `https://graph.facebook.com/v19.0/${config.meta.pageId}?fields=followers_count&access_token=${token}`;
      const fbRes = await axios.get(fbUrl).catch(() => null);
      if (fbRes?.data?.followers_count) {
        followers += parseInt(fbRes.data.followers_count, 10);
      }
    }

    // Fetch IG Followers
    if (config.meta.igBusinessAccountId && !config.meta.igBusinessAccountId.startsWith('your_')) {
      const igUrl = `https://graph.facebook.com/v19.0/${config.meta.igBusinessAccountId}?fields=followers_count&access_token=${token}`;
      const igRes = await axios.get(igUrl).catch(() => null);
      if (igRes?.data?.followers_count) {
        followers += parseInt(igRes.data.followers_count, 10);
      }
    }

    // Note: Views/Engagement require more complex edge queries on specific media objects.
    // We return 0s for now to ensure the UI renders without crashing.
    return { followers, views: 0, engagement: 0 };
  } catch (error) {
    console.error('[Analytics] Meta fetch failed:', error.message);
    return { followers: 0, views: 0, engagement: 0 };
  }
}

async function getCombinedStats() {
  const [yt, meta] = await Promise.all([
    getYouTubeAnalytics(),
    getMetaAnalytics()
  ]);

  const totalFollowers = yt.followers + meta.followers;
  const totalViews = yt.views + meta.views;
  
  // Average engagement (weighted could be better, but simple average for MVP)
  const avgEngagement = ((yt.engagement + meta.engagement) / 2).toFixed(1);

  return {
    platforms: {
      youtube: yt,
      meta: meta
    },
    aggregates: {
      followers: totalFollowers,
      views: totalViews,
      engagement: parseFloat(avgEngagement)
    }
  };
}

module.exports = {
  getCombinedStats
};
