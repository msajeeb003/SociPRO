/**
 * SociPRO — Dashboard Frontend
 * Fetches API data and renders the dashboard with live updates.
 */

// ── State ──
let refreshInterval = null;
let isPipelineRunning = false;
let currentPostsTab = 'pending';
let allPostsData = [];

// ── Initialization ──
document.addEventListener('DOMContentLoaded', () => {
  refreshAllData();
  startAutoRefresh();
  updateFooterTime();
  setInterval(updateFooterTime, 1000);
});

// ── API Helpers ──

async function apiGet(endpoint) {
  try {
    const res = await fetch(endpoint);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (error) {
    console.error(`[API] GET ${endpoint} failed:`, error);
    return null;
  }
}

async function apiPost(endpoint, body = {}) {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (error) {
    console.error(`[API] POST ${endpoint} failed:`, error);
    return null;
  }
}

// ── Data Refresh ──

async function refreshAllData() {
  const [status, runs, posts, trends, analyticsData] = await Promise.all([
    apiGet('/api/status'),
    apiGet('/api/runs'),
    apiGet('/api/posts'),
    apiGet('/api/trends'),
    apiGet('/api/analytics'),
  ]);

  if (status) renderStatus(status);
  if (runs) renderRuns(runs);
  if (posts) renderPosts(posts);
  if (trends) renderTrends(trends);
  if (analyticsData) renderAnalytics(analyticsData);

  // Update stats
  document.getElementById('stat-runs-value').textContent = runs?.total || 0;
  document.getElementById('stat-posts-value').textContent = posts?.total || 0;
  document.getElementById('stat-pending-value').textContent =
    posts?.posts?.filter((p) => p.status === 'pending').length || 0;
  document.getElementById('stat-trends-value').textContent = trends?.total || 0;

  showActionStatus('Data refreshed');
}

function startAutoRefresh() {
  if (refreshInterval) clearInterval(refreshInterval);
  refreshInterval = setInterval(refreshAllData, 30000); // every 30s
}

// ── Render Functions ──

function renderStatus(data) {
  // Update mode badge
  const badge = document.getElementById('badge-mode');
  badge.textContent = data.mode.toUpperCase();
  if (data.mode === 'live') badge.classList.add('live');
  else badge.classList.remove('live');

  // Update niche
  document.getElementById('niche-tag').textContent = data.niche || 'Unknown';

  // Update status indicator
  const indicator = document.getElementById('status-indicator');
  indicator.querySelector('.status-text').textContent = `Online · ${formatUptime(data.uptime)}`;
}

function renderAnalytics(data) {
  if (!data || !data.aggregates) return;

  const fmt = (num) => new Intl.NumberFormat('en-US', { notation: 'compact', compactDisplay: 'short' }).format(num);

  document.getElementById('analytic-followers').textContent = fmt(data.aggregates.followers);
  document.getElementById('analytic-views').textContent = fmt(data.aggregates.views);
  document.getElementById('analytic-engagement').textContent = data.aggregates.engagement + '%';
}

function renderRuns(data) {
  const container = document.getElementById('runs-list');
  const countBadge = document.getElementById('runs-count');
  countBadge.textContent = data.total;

  if (!data.runs || data.runs.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">🔌</span>
        <p>No pipeline runs yet</p>
        <p class="empty-hint">Click "Run Pipeline" to start</p>
      </div>`;
    return;
  }

  container.innerHTML = data.runs.map((run, i) => `
    <div class="list-item" style="animation-delay: ${i * 0.05}s">
      <span class="list-item-icon">${run.status === 'completed' ? '✅' : run.status === 'running' ? '⏳' : '❌'}</span>
      <div class="list-item-content">
        <div class="list-item-title">Run ${run.id.slice(0, 8)}</div>
        <div class="list-item-subtitle">
          📈 ${run.trends_found} trends · 🎬 ${run.scripts_generated} scripts · 📝 ${run.posts_created} posts
          ${run.duration_ms ? ` · ⏱ ${(run.duration_ms / 1000).toFixed(1)}s` : ''}
        </div>
      </div>
      <div class="list-item-right">
        <span class="status-badge ${run.status}">${run.status}</span>
        <div class="list-item-subtitle" style="margin-top:4px">${formatTime(run.started_at)}</div>
      </div>
    </div>
  `).join('');
}

function switchPostsTab(tabId) {
  currentPostsTab = tabId;
  
  // Update buttons
  document.querySelectorAll('#card-posts .tab-btn').forEach(btn => btn.classList.remove('active'));
  document.getElementById('tab-btn-' + tabId).classList.add('active');
  
  // Update panes
  document.querySelectorAll('#card-posts .tab-pane').forEach(pane => pane.classList.remove('active'));
  document.getElementById('pane-' + tabId).classList.add('active');
}

function switchViewpointTab(tabId) {
  // Update buttons
  document.querySelectorAll('#card-viewpoint .tab-btn').forEach(btn => btn.classList.remove('active'));
  document.getElementById('tab-btn-' + tabId).classList.add('active');
  
  // Update panes
  document.querySelectorAll('#card-viewpoint .tab-pane').forEach(pane => pane.classList.remove('active'));
  document.getElementById('pane-' + tabId).classList.add('active');
}

function renderPosts(data) {
  const countBadge = document.getElementById('posts-count');
  countBadge.textContent = data.total;

  const posts = data.posts || [];
  allPostsData = posts; // Cache for editing

  // Partition posts by status
  const pending = posts.filter(p => p.status === 'pending');
  const published = posts.filter(p => p.status === 'published');
  const failed = posts.filter(p => p.status === 'failed');

  // Update tab counts
  document.getElementById('count-pending').textContent = pending.length;
  document.getElementById('count-published').textContent = published.length;
  document.getElementById('count-failed').textContent = failed.length;

  // Render helper
  const renderList = (list, emptyMessage, emptyHint, emptyIcon) => {
    if (list.length === 0) {
      return `
        <div class="empty-state">
          <span class="empty-icon">${emptyIcon}</span>
          <p>${emptyMessage}</p>
          ${emptyHint ? `<p class="empty-hint">${emptyHint}</p>` : ''}
        </div>`;
    }

    const platformEmoji = { instagram: '📸', youtube: '▶️', facebook: '📘' };

    return list.map((post, i) => {
      const postData = post.post_json || {};
      const statusData = post.status_json || {};
      
      let titleHtml = `<div class="list-item-title">${postData.storyTitle || post.platform || 'Untitled'}</div>`;
      
      // If published and has a URL, make it a clickable link
      if (post.status === 'published' && statusData.url) {
        titleHtml = `<div class="list-item-title"><a href="${statusData.url}" target="_blank" style="color: var(--accent-secondary); text-decoration: none;">🔗 ${postData.storyTitle || post.platform || 'View Live Post'}</a></div>`;
      }

      let actionHtml = '';
      if (post.status === 'pending') {
        actionHtml = `<button class="btn btn-secondary btn-preview-action" onclick="openPreviewModal('${post.id}')">Preview / Edit</button>`;
      }

      return `
        <div class="list-item" style="animation-delay: ${i * 0.05}s">
          <span class="list-item-icon">${platformEmoji[post.platform] || '📄'}</span>
          <div class="list-item-content">
            ${titleHtml}
            <div class="list-item-subtitle">
              ${post.platform?.charAt(0).toUpperCase() + post.platform?.slice(1)} · ${postData.type || 'post'}
              ${post.status === 'failed' && statusData.error ? ` · <span style="color: var(--error)">${statusData.error}</span>` : ''}
              ${actionHtml ? `<br>${actionHtml}` : ''}
            </div>
          </div>
          <div class="list-item-right">
            <span class="status-badge ${post.status}">${post.status}</span>
            <div class="list-item-subtitle" style="margin-top:4px">${formatTime(post.created_at)}</div>
          </div>
        </div>`;
    }).join('');
  };

  document.getElementById('pane-pending').innerHTML = renderList(pending, 'No posts in queue', 'Run the pipeline to generate content', '📭');
  document.getElementById('pane-published').innerHTML = renderList(published, 'No published posts yet', 'Enable Auto-Post in Settings', '✨');
  document.getElementById('pane-failed').innerHTML = renderList(failed, 'No failed posts', null, '⚠️');
}

function renderTrends(data) {
  const container = document.getElementById('trends-list');
  const countBadge = document.getElementById('trends-count');
  countBadge.textContent = data.total;

  if (!data.trends || data.trends.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">🌐</span>
        <p>No trends discovered</p>
        <p class="empty-hint">Trends appear after a pipeline run</p>
      </div>`;
    return;
  }

  container.innerHTML = `<div class="trends-grid">${data.trends.map((trend, i) => {
    const scorePercent = Math.min(100, Math.max(5, (trend.virality_score || 0) * 5));
    const triggerEmoji = { awe: '🤩', anger: '😡', utility: '💡' };

    return `
      <div class="list-item" style="animation-delay: ${i * 0.04}s">
        <span class="list-item-icon">${triggerEmoji[trend.dominant_trigger] || '📊'}</span>
        <div class="list-item-content">
          <div class="list-item-title">${trend.title}</div>
          <div class="list-item-subtitle">${trend.source || 'Unknown'} · Score: ${trend.virality_score || 0}</div>
          <div class="score-bar">
            <div class="score-bar-fill" style="width: ${scorePercent}%"></div>
          </div>
        </div>
      </div>`;
  }).join('')}</div>`;
}

// ── Pipeline Trigger ──

async function triggerPipelineRun() {
  if (isPipelineRunning) return;
  isPipelineRunning = true;

  const btn = document.getElementById('btn-run-pipeline');
  btn.disabled = true;
  btn.innerHTML = '<span class="btn-icon">⏳</span> Running...';

  // Show overlay
  const overlay = document.getElementById('pipeline-overlay');
  overlay.style.display = 'flex';
  document.getElementById('overlay-status').textContent = 'Discovering trends...';

  // Animate status messages
  const statusMessages = [
    'Discovering trends...',
    'Scoring stories for virality...',
    'Generating viral scripts...',
    'Creating image assets...',
    'Building video content...',
    'Formatting platform posts...',
    'Saving to database...',
  ];
  let msgIndex = 0;
  const statusInterval = setInterval(() => {
    msgIndex = (msgIndex + 1) % statusMessages.length;
    document.getElementById('overlay-status').textContent = statusMessages[msgIndex];
  }, 2000);

  try {
    const result = await apiPost('/api/pipeline/run', {
      storyCount: 3,
      format: 'short',
      autoPublish: false,
    });

    clearInterval(statusInterval);

    if (result?.success) {
      document.getElementById('overlay-status').textContent = `✅ Done! ${result.result.stats.postsCreated} posts created`;
      showActionStatus(`Pipeline complete — ${result.result.stats.postsCreated} posts created`);
    } else {
      document.getElementById('overlay-status').textContent = '❌ Pipeline failed';
      showActionStatus('Pipeline failed', true);
    }

    // Delay hiding overlay to show result
    setTimeout(() => {
      overlay.style.display = 'none';
      refreshAllData();
    }, 2000);
  } catch (error) {
    clearInterval(statusInterval);
    document.getElementById('overlay-status').textContent = '❌ Error: ' + error.message;
    setTimeout(() => { overlay.style.display = 'none'; }, 3000);
    showActionStatus('Pipeline error', true);
  } finally {
    isPipelineRunning = false;
    btn.disabled = false;
    btn.innerHTML = '<span class="btn-icon">⚡</span> Run Pipeline';
  }
}

// ── Settings Modal ──

async function openSettingsModal() {
  const overlay = document.getElementById('settings-overlay');
  overlay.style.display = 'flex';
  
  // Load current settings
  const statusEl = document.getElementById('settings-save-status');
  statusEl.textContent = 'Loading...';
  statusEl.className = 'save-status';
  
  const settings = await apiGet('/api/settings');
  if (settings) {
    document.getElementById('setting-niche').value = settings.niche || '';
    document.getElementById('setting-mode').value = settings.mode || 'mock';
    document.getElementById('setting-autopost').value = settings.autoPostEnabled ? 'true' : 'false';
    document.getElementById('setting-gemini').value = settings.geminiApiKey || '';
    document.getElementById('setting-meta-token').value = settings.metaAccessToken || '';
    document.getElementById('setting-fb-page').value = settings.metaPageId || '';
    document.getElementById('setting-ig-biz').value = settings.igBusinessAccountId || '';
    document.getElementById('setting-yt-key').value = settings.youtubeApiKey || '';
    document.getElementById('setting-yt-client-id').value = settings.youtubeClientId || '';
    document.getElementById('setting-yt-client-secret').value = settings.youtubeClientSecret || '';
    document.getElementById('setting-yt-refresh').value = settings.youtubeRefreshToken || '';
    document.getElementById('setting-newsdata').value = settings.newsdataApiKey || '';
    statusEl.textContent = '';
  } else {
    statusEl.textContent = 'Failed to load settings';
    statusEl.className = 'save-status error';
  }
}

function closeSettingsModal() {
  document.getElementById('settings-overlay').style.display = 'none';
}

async function saveSettings() {
  const statusEl = document.getElementById('settings-save-status');
  statusEl.textContent = 'Saving...';
  statusEl.className = 'save-status';

  const updates = {
    niche: document.getElementById('setting-niche').value,
    mode: document.getElementById('setting-mode').value,
    autoPostEnabled: document.getElementById('setting-autopost').value,
    geminiApiKey: document.getElementById('setting-gemini').value,
    metaAccessToken: document.getElementById('setting-meta-token').value,
    metaPageId: document.getElementById('setting-fb-page').value,
    igBusinessAccountId: document.getElementById('setting-ig-biz').value,
    youtubeApiKey: document.getElementById('setting-yt-key').value,
    youtubeClientId: document.getElementById('setting-yt-client-id').value,
    youtubeClientSecret: document.getElementById('setting-yt-client-secret').value,
    youtubeRefreshToken: document.getElementById('setting-yt-refresh').value,
    newsdataApiKey: document.getElementById('setting-newsdata').value,
  };

  const result = await apiPost('/api/settings', updates);
  if (result && result.success) {
    statusEl.textContent = 'Settings saved successfully!';
    statusEl.className = 'save-status success';
    refreshAllData(); // refresh the dashboard UI to reflect changes
    setTimeout(closeSettingsModal, 1500);
  } else {
    statusEl.textContent = 'Failed to save settings';
    statusEl.className = 'save-status error';
  }
}

// ── Utilities ──

function formatTime(isoString) {
  if (!isoString) return '';
  try {
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return isoString;
  }
}

function formatUptime(seconds) {
  if (!seconds) return '0s';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function showActionStatus(message, isError = false) {
  const el = document.getElementById('action-status');
  el.textContent = message;
  el.style.color = isError ? 'var(--error)' : 'var(--text-secondary)';
  el.style.opacity = '1';
  setTimeout(() => { el.style.opacity = '0.5'; }, 3000);
}

function updateFooterTime() {
  const el = document.getElementById('footer-timestamp');
  if (el) {
    el.textContent = new Date().toLocaleString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
}

// ── Preview & Edit Modal ──

function switchPreviewTab(tabId) {
  document.querySelectorAll('#preview-overlay .tab-btn').forEach(btn => btn.classList.remove('active'));
  document.getElementById('tab-btn-modal-' + tabId).classList.add('active');
  
  document.querySelectorAll('#preview-overlay .tab-pane').forEach(pane => pane.classList.remove('active'));
  document.getElementById('pane-modal-' + tabId).classList.add('active');
}

function openPreviewModal(id) {
  const post = allPostsData.find(p => p.id === id);
  if (!post) return;

  const data = post.post_json || {};
  document.getElementById('edit-post-id').value = id;
  document.getElementById('edit-post-title').value = data.storyTitle || '';
  document.getElementById('edit-post-caption').value = data.caption || data.hook || '';
  document.getElementById('edit-post-hashtags').value = (data.hashtags || []).join(', ');
  
  const scriptText = Array.isArray(data.meat) ? data.meat.join('\n\n') : (data.meat || '');
  document.getElementById('edit-post-script').value = scriptText;

  renderSocialPreview(post.platform, data);

  switchPreviewTab('preview');
  document.getElementById('preview-overlay').style.display = 'flex';
  document.getElementById('preview-save-status').textContent = '';
}

function closePreviewModal() {
  document.getElementById('preview-overlay').style.display = 'none';
}

async function savePostEdit() {
  const id = document.getElementById('edit-post-id').value;
  const btn = document.getElementById('btn-save-edit');
  const statusEl = document.getElementById('preview-save-status');
  
  btn.disabled = true;
  statusEl.textContent = 'Saving...';
  statusEl.className = 'save-status';

  const meatLines = document.getElementById('edit-post-script').value.split('\n\n').filter(s => s.trim());
  
  const updates = {
    storyTitle: document.getElementById('edit-post-title').value,
    caption: document.getElementById('edit-post-caption').value,
    hashtags: document.getElementById('edit-post-hashtags').value.split(',').map(s => s.trim()).filter(Boolean),
    meat: meatLines,
  };

  const result = await apiPost(`/api/posts/${id}/edit`, updates);
  if (result && result.success) {
    statusEl.textContent = 'Saved successfully!';
    statusEl.className = 'save-status success';
    
    // Re-render preview immediately
    const post = allPostsData.find(p => p.id === id);
    if (post && post.post_json) {
      post.post_json = { ...post.post_json, ...updates };
      renderSocialPreview(post.platform, post.post_json);
    }
    
    refreshAllData(); // Refresh list background
    setTimeout(closePreviewModal, 1000);
  } else {
    statusEl.textContent = 'Failed to save';
    statusEl.className = 'save-status error';
  }
  btn.disabled = false;
}

function renderSocialPreview(platform, data) {
  const frame = document.getElementById('social-preview-frame');
  let mediaClass = '';
  if (platform === 'youtube') mediaClass = 'youtube';
  else if (platform === 'instagram' && data.type === 'reel') mediaClass = 'video';
  
  const title = data.storyTitle || 'Untitled Post';
  const caption = data.caption || data.hook || '';
  const tags = (data.hashtags || []).map(t => `#${t}`).join(' ');

  frame.innerHTML = `
    <div class="preview-platform-header">
      <div class="preview-avatar"></div>
      <div class="preview-username">soci_pro_agent <span style="font-weight: 400; color: #888; margin-left:4px;">· 1h</span></div>
    </div>
    <div class="preview-media ${mediaClass}">
      ${platform === 'youtube' ? '▶️' : '📸'}
    </div>
    <div class="preview-actions">
      <span>❤️</span> <span>💬</span> <span>🚀</span>
    </div>
    <div class="preview-likes">1,234 likes</div>
    <div class="preview-caption-area">
      <span>soci_pro_agent</span>
      <b style="display:block; margin:4px 0;">${title}</b>
      <div>${caption.replace(/\\n/g, '<br>')}</div>
      <div style="color: #00376b; margin-top: 6px;">${tags}</div>
    </div>
  `;
}
