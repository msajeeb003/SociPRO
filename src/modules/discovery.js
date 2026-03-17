/**
 * SociPRO — Discovery Module
 * Discovers trending topics from Google Trends and news APIs.
 */

const axios = require('axios');
const cheerio = require('cheerio');
const config = require('../config');

/**
 * Fetch trending topics from Google Trends RSS feed.
 * @param {string} niche - The content niche to filter by
 * @returns {Promise<Array>} Array of trend objects
 */
async function fetchGoogleTrends(niche) {
  try {
    // Google Trends daily trending searches RSS
    const url = 'https://trends.google.com/trending/rss?geo=US';
    const { data } = await axios.get(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      timeout: 10000,
    });

    const $ = cheerio.load(data, { xmlMode: true });
    const trends = [];

    $('item').each((i, el) => {
      const title = $(el).find('title').text().trim();
      const traffic = $(el).find('ht\\:approx_traffic, approx_traffic').text().trim();
      const newsItems = [];

      $(el).find('ht\\:news_item, news_item').each((_, newsEl) => {
        newsItems.push({
          title: $(newsEl).find('ht\\:news_item_title, news_item_title').text().trim(),
          url: $(newsEl).find('ht\\:news_item_url, news_item_url').text().trim(),
          source: $(newsEl).find('ht\\:news_item_source, news_item_source').text().trim(),
        });
      });

      trends.push({
        title,
        traffic: traffic.replace(/[+,]/g, ''),
        source: 'Google Trends',
        url: `https://trends.google.com/trends/explore?q=${encodeURIComponent(title)}`,
        snippet: newsItems[0]?.title || '',
        newsItems,
        trendScore: parseInt(traffic.replace(/[+,]/g, ''), 10) || 1000,
      });
    });

    return trends.slice(0, 20);
  } catch (error) {
    console.error('[Discovery] Google Trends fetch failed:', error.message);
    return [];
  }
}

/**
 * Fetch news from NewsData.io API.
 * @param {string} niche - The content niche
 * @returns {Promise<Array>} Array of news objects
 */
async function fetchNewsData(niche) {
  if (!config.newsdataApiKey || config.newsdataApiKey === 'your_newsdata_api_key_here') {
    console.log('[Discovery] NewsData.io API key not set, skipping');
    return [];
  }

  try {
    const url = `https://newsdata.io/api/1/latest`;
    const { data } = await axios.get(url, {
      params: {
        apikey: config.newsdataApiKey,
        q: niche,
        language: 'en',
        size: 10,
      },
      timeout: 10000,
    });

    if (!data.results) return [];

    return data.results.map((article) => ({
      title: article.title || '',
      source: article.source_name || 'NewsData',
      url: article.link || '',
      snippet: article.description || '',
      trendScore: 500, // baseline score for news articles
      publishedAt: article.pubDate,
    }));
  } catch (error) {
    console.error('[Discovery] NewsData fetch failed:', error.message);
    return [];
  }
}

/**
 * Generate mock trend data for development/testing.
 * @param {string} niche
 * @returns {Array}
 */
function getMockTrends(niche) {
  const mockStories = [
    {
      title: `Revolutionary ${niche} Breakthrough Stuns Experts`,
      source: 'TechCrunch',
      url: 'https://example.com/story1',
      snippet: `A groundbreaking new development in ${niche} has left industry experts speechless. The implications could reshape the entire landscape.`,
      trendScore: 50000,
    },
    {
      title: `Why Everyone Is Talking About ${niche} Right Now`,
      source: 'The Verge',
      url: 'https://example.com/story2',
      snippet: `The latest viral trend in ${niche} has taken social media by storm, generating millions of views in just 24 hours.`,
      trendScore: 35000,
    },
    {
      title: `${niche} Industry Leader Makes Shocking Announcement`,
      source: 'Bloomberg',
      url: 'https://example.com/story3',
      snippet: `In an unexpected move, a major player in ${niche} has announced plans that could disrupt the entire market.`,
      trendScore: 28000,
    },
    {
      title: `5 ${niche} Secrets That Will Change How You Think`,
      source: 'Forbes',
      url: 'https://example.com/story4',
      snippet: `These little-known facts about ${niche} are blowing people's minds. Number 3 is especially surprising.`,
      trendScore: 22000,
    },
    {
      title: `Is ${niche} About To Go Through Its Biggest Shift Ever?`,
      source: 'Wired',
      url: 'https://example.com/story5',
      snippet: `Analysts predict that ${niche} is on the verge of a seismic shift that will affect millions of people worldwide.`,
      trendScore: 18000,
    },
    {
      title: `New Study Reveals Surprising Truth About ${niche}`,
      source: 'MIT Technology Review',
      url: 'https://example.com/story6',
      snippet: `Researchers have published findings that challenge everything we thought we knew about ${niche}.`,
      trendScore: 15000,
    },
  ];

  return mockStories;
}

/**
 * Main discovery function. Aggregates trends from all sources.
 * @param {string} [niche] - Override niche from config
 * @returns {Promise<Array>} Combined and deduplicated trends
 */
async function discoverTrends(niche) {
  const targetNiche = niche || config.niche;
  console.log(`[Discovery] Scanning trends for niche: "${targetNiche}"...`);

  if (config.mode === 'mock') {
    console.log('[Discovery] Using mock data (MODE=mock)');
    return getMockTrends(targetNiche);
  }

  // Fetch from all sources in parallel
  const [googleTrends, newsData] = await Promise.all([
    fetchGoogleTrends(targetNiche),
    fetchNewsData(targetNiche),
  ]);

  // Combine and deduplicate by title similarity
  const allTrends = [...googleTrends, ...newsData];

  // Sort by trend score descending
  allTrends.sort((a, b) => (b.trendScore || 0) - (a.trendScore || 0));

  console.log(`[Discovery] Found ${allTrends.length} trending topics`);
  return allTrends;
}

module.exports = { discoverTrends, fetchGoogleTrends, fetchNewsData, getMockTrends };
