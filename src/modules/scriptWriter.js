/**
 * SociPRO — Script Writer Module
 * Generates viral video scripts using Gemini API.
 */

const config = require('../config');

/**
 * Generate a short-form video script (45 seconds — Reels/Shorts).
 * @param {Object} story - Selected story object
 * @returns {Promise<Object>} Script object with hook, meat, cta, caption, hashtags
 */
async function generateShortScript(story) {
  console.log(`[ScriptWriter] Generating short-form script for: "${story.title}"`);

  if (!config.geminiApiKey || config.geminiApiKey === 'your_gemini_api_key_here') {
    return generateMockScript(story, 'short');
  }

  try {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const genAI = new GoogleGenerativeAI(config.geminiApiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

    const prompt = `You are a viral social media scriptwriter. Write a 45-second video script about this story.

STORY: "${story.title}"
DETAILS: ${story.snippet}
DOMINANT EMOTIONAL TRIGGER: ${story.dominantTrigger || 'awe'}
NICHE: ${config.niche}

FORMAT (follow this EXACTLY):
- HOOK (0-3 seconds): Start with a shocking question or bold statement that stops the scroll. Make it provocative.
- MEAT (3-40 seconds): Exactly 3 bullet points covering the key information. Each should be 1-2 sentences, spoken naturally.  
- CTA (40-45 seconds): End with "Comment what you think below" or similar engagement-driving call to action.
- CAPTION: An engaging Instagram/YouTube caption (2-3 sentences with emojis)
- HASHTAGS: Exactly 15 relevant hashtags

Return ONLY valid JSON in this exact format:
{
  "hook": "The opening line...",
  "meat": ["Point 1...", "Point 2...", "Point 3..."],
  "cta": "The closing call to action...",
  "caption": "The social media caption...",
  "hashtags": ["#hashtag1", "#hashtag2"],
  "estimatedDuration": 45,
  "tone": "urgent/inspiring/informative"
}`;

    const result = await model.generateContent(prompt);
    const text = result.response.text();

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const script = JSON.parse(jsonMatch[0]);
      script.type = 'short';
      script.storyTitle = story.title;
      console.log('[ScriptWriter] ✓ Short-form script generated via Gemini');
      return script;
    }
  } catch (error) {
    console.error('[ScriptWriter] Gemini API failed, using mock:', error.message);
  }

  return generateMockScript(story, 'short');
}

/**
 * Generate a long-form video script (8-15 minutes).
 * @param {Object} story - Selected story object
 * @returns {Promise<Object>} Extended script object
 */
async function generateLongScript(story) {
  console.log(`[ScriptWriter] Generating long-form script for: "${story.title}"`);

  if (!config.geminiApiKey || config.geminiApiKey === 'your_gemini_api_key_here') {
    return generateMockScript(story, 'long');
  }

  try {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const genAI = new GoogleGenerativeAI(config.geminiApiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

    const prompt = `You are a YouTube content creator. Write an 8-minute video script about this story.

STORY: "${story.title}"
DETAILS: ${story.snippet}
NICHE: ${config.niche}

STRUCTURE:
- HOOK (0-30s): Attention-grabbing opening that creates curiosity
- INTRO (30s-1min): Context setting, why this matters
- SECTION 1 (1-3min): Deep dive into the main story
- SECTION 2 (3-5min): Analysis and implications  
- SECTION 3 (5-7min): What this means for you / practical takeaways
- CTA (7-8min): Subscribe, comment, share
- TITLE: An SEO-optimized, clickable title
- DESCRIPTION: YouTube description with keywords
- TAGS: 20 relevant tags

Return ONLY valid JSON:
{
  "title": "Video title...",
  "hook": "Opening line...",
  "intro": "Context paragraph...",
  "sections": [
    {"heading": "Section 1 Title", "content": "Full script..."},
    {"heading": "Section 2 Title", "content": "Full script..."},
    {"heading": "Section 3 Title", "content": "Full script..."}
  ],
  "cta": "Subscribe and comment...",
  "description": "YouTube description...",
  "tags": ["tag1", "tag2"],
  "estimatedDuration": 480,
  "tone": "educational"
}`;

    const result = await model.generateContent(prompt);
    const text = result.response.text();

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const script = JSON.parse(jsonMatch[0]);
      script.type = 'long';
      script.storyTitle = story.title;
      console.log('[ScriptWriter] ✓ Long-form script generated via Gemini');
      return script;
    }
  } catch (error) {
    console.error('[ScriptWriter] Gemini long-form failed, using mock:', error.message);
  }

  return generateMockScript(story, 'long');
}

/**
 * Generate mock scripts for development.
 * @param {Object} story
 * @param {string} type - 'short' or 'long'
 * @returns {Object}
 */
function generateMockScript(story, type) {
  console.log(`[ScriptWriter] Using mock ${type}-form script`);

  if (type === 'short') {
    return {
      type: 'short',
      storyTitle: story.title,
      hook: `Did you know that ${story.title.toLowerCase()}? What I'm about to tell you will change everything.`,
      meat: [
        `First, here's what happened: ${story.snippet || 'A major development has shaken the industry.'}`,
        `Experts are saying this could be the biggest shift we've seen in years. The implications are massive.`,
        `And here's the part nobody is talking about — this affects YOU directly, whether you realize it or not.`,
      ],
      cta: `What do you think about this? Drop your thoughts in the comments below and follow for more updates like this!`,
      caption: `🚨 BREAKING: ${story.title} — This changes EVERYTHING. Here's what you need to know 👇 #trending`,
      hashtags: [
        '#breaking', '#trending', '#viral', '#news', '#tech',
        '#ai', '#innovation', '#future', '#mustwatch', '#fyp',
        '#reels', '#shorts', '#mindblown', '#facts', '#update',
      ],
      estimatedDuration: 45,
      tone: 'urgent',
    };
  }

  return {
    type: 'long',
    storyTitle: story.title,
    title: `${story.title} — Everything You Need To Know`,
    hook: `Something incredible just happened in the world of ${config.niche}, and I need to tell you about it right now.`,
    intro: `In this video, I'm breaking down ${story.title} and explaining why it matters to everyone.`,
    sections: [
      {
        heading: 'What Happened',
        content: `Let's start with the basics. ${story.snippet || 'A groundbreaking development has occurred.'} This is significant because it represents a fundamental shift in how we think about ${config.niche}.`,
      },
      {
        heading: 'Why It Matters',
        content: `Now, you might be thinking — why should I care? Well, the implications of this are far-reaching. Industry experts are calling this a watershed moment.`,
      },
      {
        heading: 'What You Should Do',
        content: `So what does this mean for you? Here are three actionable steps you can take right now to stay ahead of the curve.`,
      },
    ],
    cta: `If you found this valuable, hit that subscribe button and drop a comment below with your thoughts.`,
    description: `${story.title} explained in detail. In this video, we break down everything you need to know about this trending topic.`,
    tags: ['trending', config.niche.toLowerCase(), 'explained', 'breaking news', 'analysis'],
    estimatedDuration: 480,
    tone: 'educational',
  };
}

/**
 * Generate a script for the given story and format.
 * @param {Object} story - Selected story object
 * @param {string} [format='short'] - 'short' or 'long'
 * @returns {Promise<Object>} Generated script
 */
async function generateScript(story, format = 'short') {
  if (format === 'long') {
    return generateLongScript(story);
  }
  return generateShortScript(story);
}

module.exports = { generateScript, generateShortScript, generateLongScript, generateMockScript };
