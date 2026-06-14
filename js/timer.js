let _session = null;
let _tickId = null;
let _onTick = null;

function tz_setTickCallback(fn) { _onTick = fn; }
function tz_getSession() { return _session; }

function tz_startIdle(timerId) {
  _stopTick();
  _session = {
    timerId,
    runId: tz_genId(),
    virtualStartTime: null,
    splits: [],
    state: 'idle',
    isNew: true
  };
  return _session;
}

function tz_doStart() {
  if (!_session || _session.state !== 'idle') return;
  _session.virtualStartTime = Date.now();
  _session.state = 'running';
  _startTick();
}

function tz_continueRun(timerId, run) {
  _stopTick();
  const totalElapsed = run.endTime - run.startTime;
  _session = {
    timerId,
    runId: run.id,
    virtualStartTime: Date.now() - totalElapsed,
    splits: run.splits.map(s => ({ ...s })),
    state: 'running',
    isNew: false
  };
  _startTick();
  return _session;
}

function tz_getElapsed() {
  if (!_session || !_session.virtualStartTime) return 0;
  return Date.now() - _session.virtualStartTime;
}

function tz_getSplitSum() {
  if (!_session) return 0;
  return _session.splits.reduce((s, sp) => s + sp.elapsed, 0);
}

function tz_captureIncremental() {
  return tz_getElapsed() - tz_getSplitSum();
}

function tz_addSplit(label, capturedElapsed) {
  if (!_session) return;
  _session.splits.push({ elapsed: capturedElapsed, label: label || '' });
}

function tz_stop(label, capturedElapsed) {
  if (!_session) return null;
  _stopTick();

  const endTime = Date.now();

  if (capturedElapsed > 50) {
    _session.splits.push({ elapsed: capturedElapsed, label: label || '' });
  }

  _session.state = 'stopped';

  const runData = {
    id: _session.runId,
    startTime: _session.virtualStartTime,
    endTime,
    splits: _session.splits
  };

  const timer = tz_getTimer(_session.timerId);
  if (timer) {
    if (_session.isNew) {
      timer.runs.unshift(runData);
    } else {
      const idx = timer.runs.findIndex(r => r.id === _session.runId);
      if (idx >= 0) timer.runs[idx] = runData;
      else timer.runs.unshift(runData);
    }
    tz_saveTimer(timer);
  }

  return runData;
}

function tz_reset() {
  if (!_session) return;
  _stopTick();
  _session.splits = [];
  _session.virtualStartTime = null;
  _session.state = 'idle';
  _session.runId = tz_genId();
  _session.isNew = true;
}

function _startTick() {
  if (_tickId) clearInterval(_tickId);
  _tickId = setInterval(() => { if (_onTick) _onTick(); }, 100);
}

function _stopTick() {
  if (_tickId) { clearInterval(_tickId); _tickId = null; }
}
