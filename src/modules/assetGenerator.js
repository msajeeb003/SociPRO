/**
 * SociPRO — Asset Generator Module
 * Generates images using Gemini API (Imagen 3) for social media content.
 * Falls back to mock data in development mode.
 */

const path = require('path');
const fs = require('fs');
const config = require('../config');
const { v4: uuidv4 } = require('uuid');

/**
 * Generate an image prompt from a script for Imagen 3.
 * @param {Object} script - Script object with hook, meat, etc.
 * @returns {string} Optimised image generation prompt
 */
function buildImagePrompt(script) {
  const storyContext = script.storyTitle || script.hook || 'trending topic';
  const tone = script.tone || 'dramatic';

  return `Create a visually stunning, highly engaging social media image for a ${tone} video about: "${storyContext}". 
Style: Modern, bold, high-contrast, vibrant colors. 
Aspect ratio: 9:16 (vertical, full-screen mobile). 
The image should be eye-catching and scroll-stopping, suitable for Instagram Reels and YouTube Shorts thumbnail. 
No text overlays, just a powerful visual that conveys the story's emotion.
Niche: ${config.niche}.`;
}

/**
 * Generate image asset using Gemini API (Imagen 3).
 * @param {Object} script - Script object
 * @returns {Promise<Object>} { imagePath, prompt, dimensions, filename }
 */
async function generateImageAsset(script) {
  const prompt = buildImagePrompt(script);
  const filename = `img_${uuidv4().slice(0, 8)}_${Date.now()}.png`;
  const imagePath = path.join(config.imagesDir, filename);

  console.log(`[AssetGenerator] Generating image for: "${script.storyTitle || 'untitled'}"`);

  if (config.mode === 'mock' || !config.geminiApiKey || config.geminiApiKey === 'your_gemini_api_key_here') {
    return generateMockImage(script, imagePath, prompt, filename);
  }

  try {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const genAI = new GoogleGenerativeAI(config.geminiApiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

    // Use Gemini to generate a detailed visual description
    // (Actual Imagen 3 integration would use the Vertex AI SDK)
    const descriptionPrompt = `You are an art director. Based on this video script hook: "${script.hook}", 
describe a single stunning 9:16 vertical image in 2 sentences that would make someone stop scrolling.
The image should relate to the topic: "${script.storyTitle}".
Be specific about colors, composition, and mood.`;

    const result = await model.generateContent(descriptionPrompt);
    const imageDescription = result.response.text();

    console.log('[AssetGenerator] ✓ AI image description generated');
    console.log(`[AssetGenerator]   Description: ${imageDescription.slice(0, 100)}...`);

    // For MVP, save metadata (actual image generation via Imagen 3 / Vertex AI is Phase 2)
    const metadata = {
      imagePath,
      filename,
      prompt,
      aiDescription: imageDescription,
      dimensions: { width: 1080, height: 1920 },
      format: '9:16',
      generated: true,
      generatedAt: new Date().toISOString(),
    };

    // Save metadata file alongside
    const metaPath = imagePath.replace('.png', '.json');
    fs.writeFileSync(metaPath, JSON.stringify(metadata, null, 2));

    return metadata;
  } catch (error) {
    console.error('[AssetGenerator] API failed, using mock:', error.message);
    return generateMockImage(script, imagePath, prompt, filename);
  }
}

/**
 * Generate mock image metadata for development.
 * @param {Object} script
 * @param {string} imagePath
 * @param {string} prompt
 * @param {string} filename
 * @returns {Object}
 */
function generateMockImage(script, imagePath, prompt, filename) {
  console.log('[AssetGenerator] Using mock image (MODE=mock)');

  const metadata = {
    imagePath,
    filename,
    prompt,
    aiDescription: `A dramatic, high-contrast vertical image representing "${script.storyTitle || 'trending topic'}" with bold visuals and vibrant neon accents against a dark background.`,
    dimensions: { width: 1080, height: 1920 },
    format: '9:16',
    generated: false,
    mock: true,
    generatedAt: new Date().toISOString(),
  };

  // Save metadata
  const metaPath = imagePath.replace('.png', '.json');
  fs.writeFileSync(metaPath, JSON.stringify(metadata, null, 2));

  return metadata;
}

/**
 * Generate a thumbnail image for YouTube / post cover.
 * @param {Object} script
 * @returns {Promise<Object>} Thumbnail metadata
 */
async function generateThumbnail(script) {
  console.log(`[AssetGenerator] Generating thumbnail for: "${script.storyTitle || 'untitled'}"`);

  const filename = `thumb_${uuidv4().slice(0, 8)}_${Date.now()}.png`;
  const thumbPath = path.join(config.imagesDir, filename);

  const metadata = {
    imagePath: thumbPath,
    filename,
    prompt: `YouTube thumbnail: bold text, shocked face, high contrast, topic: "${script.storyTitle}"`,
    dimensions: { width: 1280, height: 720 },
    format: '16:9',
    type: 'thumbnail',
    mock: config.mode === 'mock',
    generatedAt: new Date().toISOString(),
  };

  const metaPath = thumbPath.replace('.png', '.json');
  fs.writeFileSync(metaPath, JSON.stringify(metadata, null, 2));

  return metadata;
}

module.exports = { generateImageAsset, generateThumbnail, buildImagePrompt };
