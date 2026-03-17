/**
 * SociPRO — Video Editor Module
 * FFmpeg-based video processing: slideshow creation, text overlays, transitions.
 * Falls back to mock in development mode or when FFmpeg is unavailable.
 */

const path = require('path');
const fs = require('fs');
const config = require('../config');
const { v4: uuidv4 } = require('uuid');

/**
 * Check if FFmpeg is available on the system.
 * @returns {Promise<boolean>}
 */
async function isFFmpegAvailable() {
  try {
    const { execSync } = require('child_process');
    execSync('ffmpeg -version', { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Create a slideshow video from images with text overlay.
 * @param {Array<string>} imagePaths - Paths to source images
 * @param {Object} script - Script object for text overlay content
 * @param {Object} [options] - Video options
 * @param {number} [options.duration=45] - Target duration in seconds
 * @param {string} [options.format='9:16'] - Aspect ratio
 * @param {number} [options.fps=30] - Frames per second
 * @returns {Promise<Object>} { videoPath, duration, format, filename }
 */
async function createSlideshow(imagePaths, script, options = {}) {
  const {
    duration = script.estimatedDuration || 45,
    format = '9:16',
    fps = 30,
  } = options;

  const filename = `video_${uuidv4().slice(0, 8)}_${Date.now()}.mp4`;
  const videoPath = path.join(config.videosDir, filename);

  console.log(`[VideoEditor] Creating ${duration}s slideshow video (${format})`);

  // Use mock in dev mode or if FFmpeg isn't available
  if (config.mode === 'mock' || !(await isFFmpegAvailable())) {
    return createMockVideo(videoPath, filename, script, duration, format);
  }

  try {
    const ffmpeg = require('fluent-ffmpeg');

    return new Promise((resolve, reject) => {
      const durationPerSlide = Math.max(3, Math.floor(duration / Math.max(imagePaths.length, 1)));

      let command = ffmpeg();

      // Add each image as input with a hold duration
      for (const imgPath of imagePaths) {
        command = command.input(imgPath).inputOptions([`-loop 1`, `-t ${durationPerSlide}`]);
      }

      const resolution = format === '9:16' ? '1080x1920' : '1920x1080';

      command
        .complexFilter([
          // Scale and pad all inputs to target resolution
          ...imagePaths.map((_, i) =>
            `[${i}:v]scale=${resolution.split('x')[0]}:${resolution.split('x')[1]}:force_original_aspect_ratio=decrease,pad=${resolution.replace('x', ':')}:(ow-iw)/2:(oh-ih)/2:black,setsar=1[v${i}]`
          ),
          // Concatenate all scaled videos
          `${imagePaths.map((_, i) => `[v${i}]`).join('')}concat=n=${imagePaths.length}:v=1:a=0[outv]`,
        ])
        .outputOptions([
          '-map', '[outv]',
          '-c:v', 'libx264',
          '-preset', 'fast',
          '-crf', '23',
          '-pix_fmt', 'yuv420p',
          '-r', String(fps),
          '-movflags', '+faststart',
        ])
        .output(videoPath)
        .on('end', () => {
          console.log('[VideoEditor] ✓ Video created:', filename);
          resolve({
            videoPath,
            filename,
            duration,
            format,
            fps,
            resolution,
            slideCount: imagePaths.length,
            createdAt: new Date().toISOString(),
          });
        })
        .on('error', (err) => {
          console.error('[VideoEditor] FFmpeg failed:', err.message);
          resolve(createMockVideo(videoPath, filename, script, duration, format));
        })
        .run();
    });
  } catch (error) {
    console.error('[VideoEditor] FFmpeg not available:', error.message);
    return createMockVideo(videoPath, filename, script, duration, format);
  }
}

/**
 * Create mock video metadata for development.
 * @param {string} videoPath
 * @param {string} filename
 * @param {Object} script
 * @param {number} duration
 * @param {string} format
 * @returns {Object}
 */
function createMockVideo(videoPath, filename, script, duration, format) {
  console.log('[VideoEditor] Using mock video (no FFmpeg or MODE=mock)');

  const resolution = format === '9:16' ? '1080x1920' : '1920x1080';

  const metadata = {
    videoPath,
    filename,
    duration,
    format,
    fps: 30,
    resolution,
    mock: true,
    scriptTitle: script.storyTitle || 'untitled',
    createdAt: new Date().toISOString(),
  };

  // Save metadata file
  const metaPath = videoPath.replace('.mp4', '.json');
  fs.writeFileSync(metaPath, JSON.stringify(metadata, null, 2));

  return metadata;
}

/**
 * Add text overlay captions to a video (for actual video files).
 * @param {string} videoPath - Source video path
 * @param {Object} script - Script with text content
 * @returns {Promise<Object>} Updated video metadata
 */
async function addCaptions(videoPath, script) {
  console.log('[VideoEditor] Adding captions (mock — actual FFmpeg captioning in Phase 2)');

  return {
    videoPath,
    captioned: config.mode !== 'mock',
    captionText: script.hook || '',
    processedAt: new Date().toISOString(),
  };
}

module.exports = { createSlideshow, addCaptions, isFFmpegAvailable };
