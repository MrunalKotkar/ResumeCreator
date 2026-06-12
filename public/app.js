'use strict';

// ── State ──────────────────────────────────────────────────────────────────
let currentPdfBlob = null;
let currentLatex   = '';

// ── Backend URL ─────────────────────────────────────────────────────────────
function getBackendUrl() {
  return (localStorage.getItem('BACKEND_URL') || '').replace(/\/$/, '');
}

function requireBackendUrl() {
  const url = getBackendUrl();
  if (!url) { openSettings(true); return null; }
  return url;
}

// ── Init ────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  const stored = getBackendUrl();
  if (stored) {
    document.getElementById('backend-url').value = stored;
  } else {
    openSettings(true);
  }

  // Close modals on Escape
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeSettings(); closeLatexModal(); }
  });
});

// ── Settings ─────────────────────────────────────────────────────────────────
function openSettings(isFirstTime = false) {
  document.getElementById('settings-desc').textContent = isFirstTime
    ? 'Enter your Render backend URL to get started.'
    : 'Update your backend API URL.';
  document.getElementById('backend-url').value = getBackendUrl();
  document.getElementById('settings-modal').style.display = 'flex';
}

function closeSettings() {
  document.getElementById('settings-modal').style.display = 'none';
}

function saveSettings() {
  const url = document.getElementById('backend-url').value.trim().replace(/\/$/, '');
  if (!url) { return; }
  localStorage.setItem('BACKEND_URL', url);
  closeSettings();
  flash('Backend URL saved.', 'success');
}

// ── Template ─────────────────────────────────────────────────────────────────
function toggleTemplate() {
  const area = document.getElementById('template-area');
  const btn  = document.getElementById('toggle-template-btn');
  const open = area.style.display === 'none';
  area.style.display = open ? 'block' : 'none';
  btn.textContent    = open ? '− Hide Template Override' : '+ Override LaTeX Template';
}

async function loadTemplate() {
  const url = requireBackendUrl();
  if (!url) return;
  try {
    const res = await fetch(`${url}/template`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }
    const data = await res.json();
    document.getElementById('latex-template').value = data.content;
    flash('Template loaded from server.', 'success');
  } catch (e) {
    flash(`Could not load template: ${e.message}`, 'error');
  }
}

async function saveTemplate() {
  const url     = requireBackendUrl();
  if (!url) return;
  const content = document.getElementById('latex-template').value.trim();
  if (!content) { flash('Template is empty.', 'error'); return; }
  try {
    const res = await fetch(`${url}/template`, {
      method:  'PUT',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ content }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }
    flash('Template saved to server.', 'success');
  } catch (e) {
    flash(`Could not save: ${e.message}`, 'error');
  }
}

// ── Generate ─────────────────────────────────────────────────────────────────
async function generateResume() {
  const url = requireBackendUrl();
  if (!url) return;

  const jd = document.getElementById('job-description').value.trim();
  if (!jd) { flash('Paste a job description first.', 'error'); return; }

  const template = document.getElementById('latex-template').value.trim();

  const btn = document.getElementById('generate-btn');
  btn.disabled    = true;
  btn.textContent = 'Generating...';

  showStatus('Analyzing the job description and tailoring your resume. This usually takes 30 to 60 seconds.', 'loading');
  resetPreview();

  try {
    const payload = { job_description: jd };
    if (template) payload.latex_template = template;

    const res = await fetch(`${url}/generate`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(payload),
    });

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const err = await res.json();
        detail = typeof err.detail === 'object'
          ? err.detail.message
          : err.detail || detail;
      } catch (_) {}
      throw new Error(detail);
    }

    const data = await res.json();
    currentLatex = data.latex;

    // Decode base64 PDF -> Blob
    const bytes = Uint8Array.from(atob(data.pdf), c => c.charCodeAt(0));
    currentPdfBlob = new Blob([bytes], { type: 'application/pdf' });

    renderPdf(currentPdfBlob);
    showStatus('Resume generated.', 'success');
    setTimeout(hideStatus, 4000);

  } catch (e) {
    showStatus(`Error: ${e.message}`, 'error');
    resetPreview();
  } finally {
    btn.disabled    = false;
    btn.textContent = 'Generate Resume';
  }
}

// ── PDF display ───────────────────────────────────────────────────────────────
function renderPdf(blob) {
  const container = document.getElementById('preview-container');
  const blobUrl   = URL.createObjectURL(blob);

  container.innerHTML = '';

  const iframe    = document.createElement('iframe');
  iframe.src      = blobUrl;
  iframe.className = 'pdf-iframe';
  container.appendChild(iframe);

  document.getElementById('output-actions').style.display = 'flex';
}

function resetPreview() {
  const container = document.getElementById('preview-container');
  container.innerHTML = '<div class="preview-placeholder"><p>Working on it...</p></div>';
  document.getElementById('output-actions').style.display = 'none';
}

function downloadPdf() {
  if (!currentPdfBlob) return;
  const url = URL.createObjectURL(currentPdfBlob);
  const a   = document.createElement('a');
  a.href     = url;
  a.download = 'resume.pdf';
  a.click();
  URL.revokeObjectURL(url);
}

// ── LaTeX modal ───────────────────────────────────────────────────────────────
function viewLatex() {
  document.getElementById('latex-content').textContent = currentLatex;
  document.getElementById('latex-modal').style.display = 'flex';
}

function closeLatexModal() {
  document.getElementById('latex-modal').style.display = 'none';
}

async function copyLatex() {
  const btn = document.getElementById('copy-btn');
  try {
    await navigator.clipboard.writeText(currentLatex);
    btn.textContent = 'Copied!';
  } catch (_) {
    // Fallback: select the text
    const el = document.getElementById('latex-content');
    const range = document.createRange();
    range.selectNodeContents(el);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
    btn.textContent = 'Selected (copy manually)';
  }
  setTimeout(() => { btn.textContent = 'Copy to Clipboard'; }, 2500);
}

// ── Status helpers ────────────────────────────────────────────────────────────
function showStatus(message, type) {
  const el     = document.getElementById('status');
  el.textContent = message;
  el.className   = `status status-${type}`;
  el.style.display = 'block';
}

function hideStatus() {
  document.getElementById('status').style.display = 'none';
}

function flash(message, type) {
  showStatus(message, type);
  setTimeout(hideStatus, 3000);
}

// ── Overlay click-to-close ────────────────────────────────────────────────────
function handleOverlayClick(event, modalId) {
  if (event.target.id === modalId) {
    if (modalId === 'settings-modal') closeSettings();
    if (modalId === 'latex-modal')    closeLatexModal();
  }
}
