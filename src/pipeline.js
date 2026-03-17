/**
 * SociPRO — Pipeline Orchestrator
 * Wires the full content pipeline: discover → select → script → asset → format → publish.
 */

const { discoverTrends } = require('./modules/discovery');
const { selectTopStories } = require('./modules/selector');
const { generateScript } = require('./modules/scriptWriter');
const { generateImageAsset, generateThumbnail } = require('./modules/assetGenerator');
const { createSlideshow } = require('./modules/videoEditor');
const { formatPost } = require('./modules/formatter');
const { publishAll } = require('./modules/publisher');
const db = require('./db');

/**
 * Run the full content pipeline.
 * @param {Object} [options]
 * @param {string} [options.niche] - Override niche
 * @param {number} [options.storyCount=3] - Number of stories to process
 * @param {string} [options.format='short'] - 'short' or 'long'
 * @param {boolean} [options.autoPublish=false] - Whether to auto-publish
 * @returns {Promise<Object>} Pipeline run results
 */
async function runPipeline(options = {}) {
  const {
    niche,
    storyCount = 3,
    format = 'short',
    autoPublish = false,
  } = options;

  const startTime = Date.now();
  const runId = db.logRunStart();
  const stats = {
    trendsFound: 0,
    storiesSelected: 0,
    scriptsGenerated: 0,
    postsCreated: 0,
    postsPublished: 0,
  };

  console.log('\n══════════════════════════════════════════');
  console.log(' SociPRO Pipeline — Starting Run');
  console.log(`  Run ID: ${runId}`);
  console.log(`  Format: ${format} | Stories: ${storyCount} | Auto-publish: ${autoPublish}`);
  console.log('══════════════════════════════════════════\n');

  try {
    // ── 1. Discover Trends ──
    console.log('── Step 1: Discovering Trends ──');
    const trends = await discoverTrends(niche);
    stats.trendsFound = trends.length;
    console.log(`   Found ${trends.length} trending topics\n`);

    // ── 2. Select Top Stories ──
    console.log('── Step 2: Selecting Top Stories ──');
    const topStories = await selectTopStories(trends, storyCount);
    stats.storiesSelected = topStories.length;
    console.log(`   Selected ${topStories.length} stories\n`);

    // ── 3. Process Each Story ──
    const results = [];

    for (let i = 0; i < topStories.length; i++) {
      const story = topStories[i];
      console.log(`\n── Step 3.${i + 1}: Processing Story "${story.title}" ──`);

      // Save trend to database
      const trendId = db.insertTrend(story);

      // 3a. Generate Script
      console.log('   3a. Generating script...');
      const script = await generateScript(story, format);
      stats.scriptsGenerated++;
      const scriptId = db.insertScript(script, trendId);

      // 3b. Generate Image Asset
      console.log('   3b. Generating image asset...');
      const imageAsset = await generateImageAsset(script);

      // 3c. Generate Thumbnail
      console.log('   3c. Generating thumbnail...');
      const thumbnail = await generateThumbnail(script);

      // 3d. Create Video (slideshow from image)
      console.log('   3d. Creating video...');
      const videoAsset = await createSlideshow(
        [imageAsset.imagePath].filter(Boolean),
        script,
        { duration: script.estimatedDuration || 45 }
      );

      // 3e. Format Post
      console.log('   3e. Formatting post...');
      const assets = {
        imagePath: imageAsset.imagePath,
        videoPath: videoAsset.videoPath,
        thumbnailPath: thumbnail.imagePath,
      };
      const formattedPost = formatPost(script, assets, story);
      stats.postsCreated++;

      // Save posts to database
      ['instagram', 'youtube', 'facebook'].forEach((platform) => {
        db.insertPost(
          { ...formattedPost[platform], scheduledFor: '' },
          scriptId,
          trendId
        );
      });

      // 3f. Publish (if auto-publish enabled)
      let publishResults = null;
      if (autoPublish) {
        console.log('   3f. Publishing to all platforms...');
        publishResults = await publishAll(formattedPost);
        if (publishResults.instagram?.success) stats.postsPublished++;
        if (publishResults.youtube?.success) stats.postsPublished++;
        if (publishResults.facebook?.success) stats.postsPublished++;
      } else {
        console.log('   3f. Skipping publish (auto-publish disabled, posts queued)');
      }

      results.push({
        story: { title: story.title, source: story.source, viralityScore: story.viralityScore },
        script: { type: script.type, hook: script.hook, tone: script.tone },
        assets: { image: imageAsset.filename, video: videoAsset.filename },
        postFile: formattedPost.filename,
        publishResults,
      });
    }

    // ── Complete ──
    const durationMs = Date.now() - startTime;
    stats.durationMs = durationMs;
    db.logRunComplete(runId, stats);

    console.log('\n══════════════════════════════════════════');
    console.log(' SociPRO Pipeline — Run Complete');
    console.log(`  Duration: ${(durationMs / 1000).toFixed(1)}s`);
    console.log(`  Trends: ${stats.trendsFound} | Stories: ${stats.storiesSelected} | Scripts: ${stats.scriptsGenerated}`);
    console.log(`  Posts: ${stats.postsCreated} created | ${stats.postsPublished} published`);
    console.log('══════════════════════════════════════════\n');

    return {
      runId,
      status: 'completed',
      stats,
      durationMs,
      results,
    };
  } catch (error) {
    const durationMs = Date.now() - startTime;
    stats.durationMs = durationMs;
    db.logRunComplete(runId, stats, error.message);

    console.error('\n[Pipeline] ✗ Run failed:', error.message);
    console.error(error.stack);

    return {
      runId,
      status: 'failed',
      stats,
      durationMs,
      error: error.message,
    };
  }
}

// Allow running directly: node src/pipeline.js
if (require.main === module) {
  const config = require('./config');
  db.initDatabase().then(() => {
    runPipeline({ autoPublish: config.autoPostEnabled })
      .then((result) => {
        console.log('\nPipeline result:', JSON.stringify(result.stats, null, 2));
        process.exit(result.status === 'completed' ? 0 : 1);
      })
      .catch((err) => {
        console.error('Fatal:', err);
        process.exit(1);
      });
  }).catch(err => {
    console.error('Failed to init DB:', err);
    process.exit(1);
  });
}

module.exports = { runPipeline };
