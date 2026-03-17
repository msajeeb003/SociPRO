/**
 * SociPRO — Scheduler Module
 * Cron job manager using node-cron for automated pipeline runs.
 */

const cron = require('node-cron');
const config = require('./config');
const { runPipeline } = require('./pipeline');

let scheduledJobs = [];
let isRunning = false;

/**
 * Start the automated scheduler.
 * Schedules discovery + content pipeline runs at configured intervals.
 */
function startScheduler() {
  console.log('[Scheduler] Starting automated scheduler...');

  // ── Discovery Pipeline (every N hours) ──
  const hours = config.discoveryIntervalHours;
  const discoveryCron = `0 */${hours} * * *`; // e.g., "0 */6 * * *" = every 6 hours

  const discoveryJob = cron.schedule(discoveryCron, async () => {
    if (isRunning) {
      console.log('[Scheduler] Pipeline already running, skipping this cycle');
      return;
    }

    console.log(`\n[Scheduler] ⏰ Triggered pipeline run (every ${hours}h)`);
    isRunning = true;

    try {
      const result = await runPipeline({
        autoPublish: config.autoPostEnabled,
        format: 'short',
        storyCount: 3,
      });
      console.log(`[Scheduler] Pipeline completed: ${result.stats.postsCreated} posts created`);
    } catch (error) {
      console.error('[Scheduler] Pipeline run failed:', error.message);
    } finally {
      isRunning = false;
    }
  }, { scheduled: true, timezone: 'America/New_York' });

  scheduledJobs.push({ name: 'discovery', job: discoveryJob, cron: discoveryCron });
  console.log(`[Scheduler]   ✓ Discovery pipeline: ${discoveryCron} (every ${hours}h)`);

  // ── Posting Queue Check (every 30 min during peak hours) ──
  const postingJob = cron.schedule('*/30 7-21 * * *', async () => {
    console.log('[Scheduler] Checking posting queue...');
    // In Phase 2: Check pending posts and publish at optimal times
    // For MVP, this just logs
    try {
      const db = require('./db');
      const pending = db.getPendingPosts();
      if (pending.length > 0) {
        console.log(`[Scheduler]   ${pending.length} posts waiting in queue`);
      }
    } catch (error) {
      console.error('[Scheduler] Queue check failed:', error.message);
    }
  }, { scheduled: true, timezone: 'America/New_York' });

  scheduledJobs.push({ name: 'posting-queue', job: postingJob, cron: '*/30 7-21 * * *' });
  console.log('[Scheduler]   ✓ Posting queue check: every 30min (7AM-9PM ET)');

  console.log(`[Scheduler] ${scheduledJobs.length} jobs scheduled\n`);
}

/**
 * Stop all scheduled jobs.
 */
function stopScheduler() {
  console.log('[Scheduler] Stopping all scheduled jobs...');
  for (const { name, job } of scheduledJobs) {
    job.stop();
    console.log(`[Scheduler]   ✗ Stopped: ${name}`);
  }
  scheduledJobs = [];
}

/**
 * Get status of all scheduled jobs.
 * @returns {Array}
 */
function getSchedulerStatus() {
  return scheduledJobs.map(({ name, cron }) => ({
    name,
    cron,
    active: true,
    pipelineRunning: isRunning,
  }));
}

module.exports = { startScheduler, stopScheduler, getSchedulerStatus };
