// ─── Navigation state ────────────────────────────────────────────────────────
let _currentView = 'list';
let _currentTimerId = null;
let _sheetOpen = false;
let _sheetCallback = null;

// ─── Formatting ───────────────────────────────────────────────────────────────
function fmtElapsed(ms, tenths = true) {
  if (ms < 0) ms = 0;
  const totalSec = Math.floor(ms / 1000);
  const t = Math.floor((ms % 1000) / 100);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60) % 60;
  const h = Math.floor(totalSec / 3600);
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  const base = `${m}:${pad(s)}`;
  return tenths ? `${base}.${t}` : base;
}

function pad(n) { return String(n).padStart(2, '0'); }

function fmtTimeOfDay(ts) {
  const d = new Date(ts);
  let h = d.getHours();
  const m = pad(d.getMinutes());
  const ap = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${h}:${m}${ap}`;
}

function fmtDate(ts) {
  const d = new Date(ts);
  const mo = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()];
  return `${mo} ${d.getDate()}, ${fmtTimeOfDay(ts)}`;
}

function esc(s) {
  return String(s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ─── View routing ─────────────────────────────────────────────────────────────
function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
  document.getElementById(`view-${name}`).classList.remove('hidden');
  _currentView = name;
  window.scrollTo(0, 0);
}

// ─── List view ────────────────────────────────────────────────────────────────
function renderListView() {
  const timers = tz_getTimers();
  const list = document.getElementById('timer-list');
  const empty = document.getElementById('list-empty');

  if (!timers.length) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  list.innerHTML = timers.map(t => {
    const runs = t.runs || [];
    const meta = runs.length === 0
      ? 'No runs yet'
      : `${runs.length} run${runs.length !== 1 ? 's' : ''} · last ${fmtDate(runs[0].startTime)}`;
    return `<div class="timer-card" data-id="${esc(t.id)}">
      <div class="timer-card-name">${esc(t.name)}</div>
      <div class="timer-card-meta">${meta}</div>
    </div>`;
  }).join('');

  list.querySelectorAll('.timer-card').forEach(card => {
    card.addEventListener('click', () => {
      _currentTimerId = card.dataset.id;
      renderDetailView();
      showView('detail');
    });
  });
}

// ─── Detail view ──────────────────────────────────────────────────────────────
function renderDetailView() {
  const timer = tz_getTimer(_currentTimerId);
  if (!timer) { renderListView(); showView('list'); return; }

  document.getElementById('detail-title').textContent = timer.name;
  const descEl = document.getElementById('detail-desc');
  descEl.textContent = timer.description || '';

  const history = document.getElementById('run-history');
  const empty = document.getElementById('history-empty');
  const runs = timer.runs || [];

  if (!runs.length) {
    history.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  history.innerHTML = runs.map(run => buildRunCard(run)).join('');

  history.querySelectorAll('.btn-copy').forEach(btn => {
    btn.addEventListener('click', () => {
      const run = runs.find(r => r.id === btn.dataset.runId);
      if (run) copyRun(timer, run, btn);
    });
  });

  history.querySelectorAll('.btn-continue').forEach(btn => {
    btn.addEventListener('click', () => {
      const run = runs.find(r => r.id === btn.dataset.runId);
      if (!run) return;
      tz_continueRun(_currentTimerId, run);
      renderRunView();
      showView('run');
    });
  });
}

function buildRunCard(run) {
  const splits = run.splits || [];
  const total = splits.reduce((s, sp) => s + sp.elapsed, 0);

  const rows = splits.map(sp => `
    <div class="split-row">
      <span class="split-label${!sp.label ? ' empty' : ''}">${sp.label ? esc(sp.label) : '—'}</span>
      <span class="split-time">${fmtElapsed(sp.elapsed, false)}</span>
    </div>`).join('');

  const totalRow = splits.length > 1 ? `
    <div class="split-total">
      <span class="split-label">Total</span>
      <span class="split-time">${fmtElapsed(total, false)}</span>
    </div>` : '';

  const footer = run.endTime ? `
    <div class="run-card-footer">
      <button class="btn-continue" data-run-id="${esc(run.id)}">Continue</button>
    </div>` : '';

  return `<div class="run-card">
    <div class="run-card-header">
      <span class="run-card-date">${fmtDate(run.startTime)}</span>
      <button class="btn-copy" data-run-id="${esc(run.id)}">Copy</button>
    </div>
    ${rows}${totalRow}${footer}
  </div>`;
}

function copyRun(timer, run, btn) {
  const splits = run.splits || [];
  const lines = [timer.name, '', `Start time ${fmtTimeOfDay(run.startTime)}`, ''];
  splits.forEach(sp => {
    if (sp.label) lines.push(`${sp.label} took ${fmtElapsed(sp.elapsed, false)}`);
  });
  if (run.endTime) {
    lines.push('', `End time ${fmtTimeOfDay(run.endTime)}`);
  }
  const text = lines.join('\n');

  const doCopy = () => {
    btn.textContent = 'Copied!';
    btn.classList.add('copied');
    setTimeout(() => { btn.textContent = 'Copy'; btn.classList.remove('copied'); }, 2000);
  };

  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(doCopy).catch(() => fallbackCopy(text, doCopy));
  } else {
    fallbackCopy(text, doCopy);
  }
}

function fallbackCopy(text, cb) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); cb(); } catch {}
  document.body.removeChild(ta);
}

// ─── Run view ─────────────────────────────────────────────────────────────────
function renderRunView() {
  const session = tz_getSession();
  if (!session) return;

  const timer = tz_getTimer(session.timerId);
  document.getElementById('run-title').textContent = timer ? timer.name : '';

  updateElapsedDisplay();
  renderRunControls(session.state);
  renderSplitsList(session.splits);
}

function updateElapsedDisplay() {
  const session = tz_getSession();
  if (!session) return;
  const elapsed = tz_getElapsed();
  const el = document.getElementById('run-elapsed');
  const stateEl = document.getElementById('run-state-label');
  const displayEl = document.querySelector('.run-display');

  if (el) el.textContent = fmtElapsed(elapsed);

  const st = session.state;
  if (el) el.className = `elapsed ${st}`;
  if (stateEl) {
    stateEl.className = `state-label ${st}`;
    stateEl.textContent = st === 'idle' ? 'Ready' : st === 'running' ? 'Running' : 'Stopped';
  }
  if (displayEl) displayEl.className = `run-display ${st}`;
}

function renderRunControls(state) {
  const controls = document.getElementById('run-controls');
  if (!controls) return;

  if (state === 'idle') {
    controls.innerHTML = `<button class="btn-run btn-start" id="btn-start">Start</button>`;
    document.getElementById('btn-start').addEventListener('click', () => {
      tz_doStart();
      renderRunView();
    });
    return;
  }

  if (state === 'running') {
    controls.innerHTML = `
      <button class="btn-run btn-split" id="btn-split">Split</button>
      <button class="btn-run btn-stop" id="btn-stop">Stop</button>
      <button class="btn-run btn-reset" id="btn-reset">Reset</button>`;

    document.getElementById('btn-split').addEventListener('click', () => {
      const captured = tz_captureIncremental();
      openSheet('Label this split', (label) => {
        tz_addSplit(label, captured);
        renderSplitsList(tz_getSession().splits);
      });
    });

    document.getElementById('btn-stop').addEventListener('click', () => {
      const captured = tz_captureIncremental();
      openSheet('Label the final segment', (label) => {
        tz_stop(label, captured);
        updateElapsedDisplay();
        renderRunControls('stopped');
        setTimeout(() => {
          renderDetailView();
          showView('detail');
        }, 350);
      });
    });

    document.getElementById('btn-reset').addEventListener('click', () => {
      if (confirm('Reset this timer? All splits will be cleared.')) {
        tz_reset();
        renderRunView();
      }
    });
    return;
  }

  controls.innerHTML = '';
}

function renderSplitsList(splits) {
  const el = document.getElementById('splits-list');
  if (!el) return;
  if (!splits || !splits.length) { el.innerHTML = ''; return; }
  el.innerHTML = splits.map(sp => `
    <div class="split-row">
      <span class="split-label${!sp.label ? ' empty' : ''}">${sp.label ? esc(sp.label) : '—'}</span>
      <span class="split-time">${fmtElapsed(sp.elapsed, false)}</span>
    </div>`).join('');
}

// ─── Label sheet ─────────────────────────────────────────────────────────────
function openSheet(heading, callback) {
  _sheetCallback = callback;
  _sheetOpen = true;
  document.getElementById('sheet-heading').textContent = heading;
  document.getElementById('sheet-input').value = '';
  document.getElementById('label-sheet').classList.remove('hidden');
  setTimeout(() => document.getElementById('sheet-input').focus(), 80);
}

function closeSheet(label) {
  _sheetOpen = false;
  document.getElementById('label-sheet').classList.add('hidden');
  const cb = _sheetCallback;
  _sheetCallback = null;
  if (cb) cb(label || '');
}

// ─── Init ─────────────────────────────────────────────────────────────────────
function init() {
  tz_setTickCallback(() => {
    if (_currentView === 'run' && !_sheetOpen) updateElapsedDisplay();
  });

  // List
  document.getElementById('btn-new').addEventListener('click', () => {
    document.getElementById('input-name').value = '';
    document.getElementById('input-desc').value = '';
    showView('new');
    setTimeout(() => document.getElementById('input-name').focus(), 80);
  });

  // New timer form
  document.getElementById('btn-cancel-new').addEventListener('click', () => { renderListView(); showView('list'); });

  document.getElementById('form-new').addEventListener('submit', e => {
    e.preventDefault();
    const name = document.getElementById('input-name').value.trim();
    if (!name) return;
    const desc = document.getElementById('input-desc').value.trim();
    const timer = tz_createTimer(name, desc);
    _currentTimerId = timer.id;
    tz_startIdle(timer.id);
    renderRunView();
    showView('run');
  });

  // Detail
  document.getElementById('btn-back-detail').addEventListener('click', () => {
    renderListView();
    showView('list');
  });

  document.getElementById('btn-run-again').addEventListener('click', () => {
    if (!_currentTimerId) return;
    tz_startIdle(_currentTimerId);
    renderRunView();
    showView('run');
  });

  // Run view back
  document.getElementById('btn-back-run').addEventListener('click', () => {
    const session = tz_getSession();
    if (session && session.state === 'running') {
      if (!confirm('Leave? The timer will be stopped and saved.')) return;
      tz_stop('', tz_captureIncremental());
    }
    if (_currentTimerId) {
      renderDetailView();
      showView('detail');
    } else {
      renderListView();
      showView('list');
    }
  });

  // Sheet events
  document.getElementById('sheet-confirm').addEventListener('click', () => {
    closeSheet(document.getElementById('sheet-input').value.trim());
  });
  document.getElementById('sheet-cancel').addEventListener('click', () => closeSheet(''));
  document.getElementById('sheet-backdrop').addEventListener('click', () => closeSheet(''));
  document.getElementById('sheet-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); closeSheet(e.target.value.trim()); }
    if (e.key === 'Escape') closeSheet('');
  });

  renderListView();
  showView('list');
}

document.addEventListener('DOMContentLoaded', init);
