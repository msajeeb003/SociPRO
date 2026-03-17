/**
 * SociPRO — Story Selector Module
 * Scores stories on emotional triggers (Awe, Anger, Utility) and selects the top N.
 */

const config = require('../config');

// Emotional trigger keyword dictionaries
const TRIGGER_KEYWORDS = {
  awe: [
    'breakthrough', 'revolutionary', 'unprecedented', 'stunning', 'incredible',
    'mind-blowing', 'game-changing', 'first-ever', 'record-breaking', 'historic',
    'unbelievable', 'amazing', 'astonishing', 'groundbreaking', 'extraordinary',
    'transformed', 'disrupted', 'innovation', 'discover', 'secret',
  ],
  anger: [
    'outrage', 'scandal', 'exposed', 'corrupt', 'fraud', 'shocking',
    'controversy', 'backlash', 'furious', 'disgusting', 'unacceptable',
    'betrayed', 'exploited', 'lie', 'scam', 'cover-up', 'banned',
    'censored', 'violated', 'crisis', 'threat', 'catastrophe',
  ],
  utility: [
    'how to', 'tips', 'guide', 'secrets', 'hack', 'strategy',
    'step-by-step', 'tutorial', 'proven', 'effective', 'easy',
    'free', 'save', 'earn', 'boost', 'improve', 'optimize',
    'mistakes', 'avoid', 'best', 'top', 'ultimate', 'essential',
  ],
};

// Weights for each trigger type (based on viral research)
const TRIGGER_WEIGHTS = {
  awe: 1.3,
  anger: 1.5,    // Anger spreads fastest
  utility: 1.2,  // Utility gets most saves
};

/**
 * Score a story based on emotional trigger keywords.
 * @param {Object} story - Story object with title and snippet
 * @returns {Object} Story with scores attached
 */
function scoreStory(story) {
  const text = `${story.title} ${story.snippet}`.toLowerCase();
  const scores = {};
  let totalScore = 0;
  const triggersFound = [];

  for (const [trigger, keywords] of Object.entries(TRIGGER_KEYWORDS)) {
    let count = 0;
    for (const keyword of keywords) {
      if (text.includes(keyword.toLowerCase())) {
        count++;
        triggersFound.push({ trigger, keyword });
      }
    }
    scores[trigger] = count * TRIGGER_WEIGHTS[trigger];
    totalScore += scores[trigger];
  }

  // Boost by trend score (normalized to 0-10 range)
  const trendBoost = Math.min((story.trendScore || 0) / 10000, 10);
  totalScore += trendBoost;

  return {
    ...story,
    emotionalScores: scores,
    triggersFound,
    viralityScore: Math.round(totalScore * 100) / 100,
    dominantTrigger: Object.entries(scores).sort((a, b) => b[1] - a[1])[0]?.[0] || 'utility',
  };
}

/**
 * Use Gemini API for advanced emotional analysis (when available).
 * Falls back to keyword scoring if API is unavailable.
 * @param {Array} stories - Array of story objects
 * @returns {Promise<Array>} Stories with AI-enhanced scores
 */
async function aiEnhancedScoring(stories) {
  if (!config.geminiApiKey || config.geminiApiKey === 'your_gemini_api_key_here') {
    return stories.map(scoreStory);
  }

  try {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const genAI = new GoogleGenerativeAI(config.geminiApiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

    const prompt = `You are a viral content analyst. Score each story below on three emotional triggers (Awe, Anger, Utility) from 0-10. Return ONLY valid JSON.

Stories:
${stories.map((s, i) => `${i + 1}. "${s.title}" - ${s.snippet}`).join('\n')}

Return format:
[{"index": 1, "awe": 7, "anger": 2, "utility": 5, "dominantTrigger": "awe", "viralPotential": 8}]`;

    const result = await model.generateContent(prompt);
    const text = result.response.text();

    // Extract JSON from response
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      const aiScores = JSON.parse(jsonMatch[0]);

      return stories.map((story, i) => {
        const aiScore = aiScores.find((s) => s.index === i + 1) || {};
        const keywordScored = scoreStory(story);

        return {
          ...keywordScored,
          emotionalScores: {
            awe: (aiScore.awe || 0) * TRIGGER_WEIGHTS.awe,
            anger: (aiScore.anger || 0) * TRIGGER_WEIGHTS.anger,
            utility: (aiScore.utility || 0) * TRIGGER_WEIGHTS.utility,
          },
          viralityScore: (aiScore.viralPotential || keywordScored.viralityScore) + (keywordScored.viralityScore * 0.3),
          dominantTrigger: aiScore.dominantTrigger || keywordScored.dominantTrigger,
          aiScored: true,
        };
      });
    }
  } catch (error) {
    console.error('[Selector] AI scoring failed, falling back to keywords:', error.message);
  }

  return stories.map(scoreStory);
}

/**
 * Select the top N stories by virality score.
 * @param {Array} trends - Array of trend/story objects
 * @param {number} [count=3] - Number of stories to select
 * @returns {Promise<Array>} Top stories sorted by virality
 */
async function selectTopStories(trends, count = 3) {
  console.log(`[Selector] Scoring ${trends.length} stories for emotional triggers...`);

  const scored = await aiEnhancedScoring(trends);

  // Sort by virality score descending
  scored.sort((a, b) => b.viralityScore - a.viralityScore);

  const selected = scored.slice(0, count);

  for (const story of selected) {
    console.log(`  ✓ [${story.dominantTrigger.toUpperCase()}] Score: ${story.viralityScore} — "${story.title}"`);
  }

  return selected;
}

module.exports = { selectTopStories, scoreStory, aiEnhancedScoring };
