const STORAGE_KEY = 'tally_v1';

function tz_genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function _loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : { timers: [] };
  } catch {
    return { timers: [] };
  }
}

function _saveData(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function tz_getTimers() {
  return _loadData().timers;
}

function tz_getTimer(id) {
  return _loadData().timers.find(t => t.id === id) || null;
}

function tz_createTimer(name, description) {
  const timer = {
    id: tz_genId(),
    name: name.trim(),
    description: (description || '').trim(),
    createdAt: Date.now(),
    runs: []
  };
  const data = _loadData();
  data.timers.unshift(timer);
  _saveData(data);
  return timer;
}

function tz_saveTimer(timer) {
  const data = _loadData();
  const idx = data.timers.findIndex(t => t.id === timer.id);
  if (idx >= 0) data.timers[idx] = timer;
  else data.timers.unshift(timer);
  _saveData(data);
}
