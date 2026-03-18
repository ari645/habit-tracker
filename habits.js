/**
 * habits.js — 하빗 도메인 로직 (순수 데이터 레이어)
 * DOM 조작 없음, localStorage 직접 접근
 */

const HABITS_KEY   = 'dht_habits';
const TELEGRAM_KEY = 'dht_telegram';
const SECTORS_KEY  = 'dht_sectors';

const DEFAULT_SECTORS = [
  { id: 'personal',  label: 'Personal',  emoji: '🙋', isDefault: true },
  { id: 'career',    label: 'Career',    emoji: '💼', isDefault: true },
  { id: 'happiness', label: 'Happiness', emoji: '😊', isDefault: true },
];

const TYPE_CONFIG = {
  'quit-smoking':  { emoji: '🚬', label: '금연',      defaultSector: 'personal'  },
  'quit-drinking': { emoji: '🍺', label: '금주',      defaultSector: 'personal'  },
  'sleep':         { emoji: '😴', label: '수면 루틴', defaultSector: 'happiness' },
  'custom':        { emoji: '✨', label: '커스텀',    defaultSector: 'personal'  },
};

const BADGES = [
  { id: 'day-3',   days: 3,   label: '3일 달성',   emoji: '🥉' },
  { id: 'day-7',   days: 7,   label: '1주 달성',   emoji: '🥈' },
  { id: 'day-14',  days: 14,  label: '2주 달성',   emoji: '🥇' },
  { id: 'day-30',  days: 30,  label: '1달 달성',   emoji: '🏆' },
  { id: 'day-60',  days: 60,  label: '2달 달성',   emoji: '💎' },
  { id: 'day-100', days: 100, label: '100일 달성', emoji: '👑' },
];

/* ──────────────────────────────────────────
   날짜 유틸
   ────────────────────────────────────────── */

function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getDateStr(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return getDateStr(d);
}

/* ──────────────────────────────────────────
   데이터 CRUD
   ────────────────────────────────────────── */

function loadHabits() {
  try {
    return JSON.parse(localStorage.getItem(HABITS_KEY) || '[]');
  } catch {
    return [];
  }
}

function _saveHabits(habits) {
  localStorage.setItem(HABITS_KEY, JSON.stringify(habits));
}

function saveHabit(habit) {
  const habits = loadHabits();
  const idx = habits.findIndex(h => h.id === habit.id);
  if (idx >= 0) habits[idx] = habit;
  else habits.push(habit);
  _saveHabits(habits);
}

function deleteHabit(id) {
  _saveHabits(loadHabits().filter(h => h.id !== id));
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function createHabit({ name, type = 'custom', sector, startDate, streakGoal = 7 }) {
  const cfg = TYPE_CONFIG[type] || TYPE_CONFIG.custom;
  return {
    id:           generateId(),
    name,
    type,
    sector:       sector || cfg.defaultSector,
    emoji:        cfg.emoji,
    startDate:    startDate || getTodayStr(),
    checkHistory: [],
    streak:       0,
    bestStreak:   0,
    badges:       [],
    streakGoal:   Number(streakGoal) || 7,
    createdAt:    new Date().toISOString(),
  };
}

/* ──────────────────────────────────────────
   체크인 & 스트리크
   ────────────────────────────────────────── */

function isCheckedToday(habit) {
  return habit.checkHistory.includes(getTodayStr());
}

function getDayCount(startDate) {
  const start = new Date(startDate + 'T00:00:00');
  const today = new Date(getTodayStr() + 'T00:00:00');
  return Math.max(1, Math.floor((today - start) / 86400000) + 1);
}

function calculateStreak(checkHistory) {
  if (!checkHistory.length) return 0;

  const today = getTodayStr();
  const yesterday = addDays(today, -1);
  const set = new Set(checkHistory);

  // 연속 스트리크: 오늘 또는 어제부터 역순 탐색
  let cursor = set.has(today) ? today : (set.has(yesterday) ? yesterday : null);
  if (!cursor) return 0;

  let streak = 0;
  while (set.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
    if (streak > 1000) break; // 안전 장치
  }
  return streak;
}

function checkNewBadges(habit) {
  return BADGES.filter(b => habit.streak >= b.days && !habit.badges.includes(b.id));
}

function checkIn(id) {
  const habits = loadHabits();
  const habit = habits.find(h => h.id === id);
  if (!habit || isCheckedToday(habit)) return null;

  habit.checkHistory.push(getTodayStr());
  habit.streak = calculateStreak(habit.checkHistory);
  if (habit.streak > habit.bestStreak) habit.bestStreak = habit.streak;

  const newBadges = checkNewBadges(habit);
  newBadges.forEach(b => habit.badges.push(b.id));

  _saveHabits(habits);
  return { newStreak: habit.streak, newBadges };
}

// 하빗 순서 변경: srcId를 beforeId 바로 앞으로 이동 (beforeId=null이면 맨 끝)
function moveHabitBefore(srcId, beforeId) {
  const habits = loadHabits();
  const srcIdx = habits.findIndex(h => h.id === srcId);
  if (srcIdx < 0) return;
  const [item] = habits.splice(srcIdx, 1);
  if (!beforeId) {
    habits.push(item);
  } else {
    const tgtIdx = habits.findIndex(h => h.id === beforeId);
    habits.splice(tgtIdx >= 0 ? tgtIdx : habits.length, 0, item);
  }
  _saveHabits(habits);
}

// 특정 날짜 체크 토글 (주간표용: 과거/오늘 날짜만 허용)
function toggleDate(id, dateStr) {
  const habits = loadHabits();
  const habit  = habits.find(h => h.id === id);
  if (!habit) return null;
  if (dateStr > getTodayStr()) return null; // 미래 불가

  const idx       = habit.checkHistory.indexOf(dateStr);
  const wasChecked = idx >= 0;

  if (wasChecked) {
    habit.checkHistory.splice(idx, 1);
  } else {
    habit.checkHistory.push(dateStr);
    habit.checkHistory.sort();
  }

  habit.streak = calculateStreak(habit.checkHistory);
  if (habit.streak > (habit.bestStreak || 0)) habit.bestStreak = habit.streak;

  const newBadges = wasChecked ? [] : checkNewBadges(habit);
  newBadges.forEach(b => { if (!habit.badges.includes(b.id)) habit.badges.push(b.id); });

  _saveHabits(habits);
  return { streak: habit.streak, newBadges, checked: !wasChecked };
}

/* ──────────────────────────────────────────
   통계 계산
   ────────────────────────────────────────── */

function getCompletionRate(habit, startStr, endStr) {
  if (!habit) return 0;
  const start = new Date(startStr + 'T00:00:00');
  const end   = new Date(endStr + 'T00:00:00');
  const total = Math.max(1, Math.floor((end - start) / 86400000) + 1);
  const count = habit.checkHistory.filter(d => d >= startStr && d <= endStr).length;
  return Math.round((count / total) * 100);
}

// 최근 N일간 날짜 배열 (오래된 순)
function getLastNDays(n) {
  const today = getTodayStr();
  return Array.from({ length: n }, (_, i) => addDays(today, -(n - 1 - i)));
}

// 최근 N주 데이터 [{label, count}]
function getWeeklyData(habit, n = 12) {
  const result = [];
  const today = new Date(getTodayStr() + 'T00:00:00');
  const set = new Set(habit.checkHistory);

  for (let w = n - 1; w >= 0; w--) {
    const weekStart = new Date(today);
    weekStart.setDate(weekStart.getDate() - w * 7 - today.getDay());
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);

    const startStr = getDateStr(weekStart);
    const endStr   = getDateStr(weekEnd);

    let count = 0;
    for (let d = new Date(weekStart); d <= weekEnd; d.setDate(d.getDate() + 1)) {
      if (set.has(getDateStr(d))) count++;
    }

    const m = weekStart.getMonth() + 1;
    const wn = Math.ceil(weekStart.getDate() / 7);
    result.push({ label: `${m}/${wn}주`, count, startStr, endStr });
  }
  return result;
}

// 최근 N개월 데이터 [{label, rate}]
function getMonthlyData(habit, n = 6) {
  const result = [];
  const now = new Date();
  const set = new Set(habit.checkHistory);

  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const year = d.getFullYear();
    const month = d.getMonth();
    const startStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const lastDay = new Date(year, month + 1, 0).getDate();
    const endStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    let count = 0;
    for (const ch of habit.checkHistory) {
      if (ch >= startStr && ch <= endStr) count++;
    }
    const rate = Math.round((count / lastDay) * 100);
    result.push({ label: `${month + 1}월`, count, total: lastDay, rate });
  }
  return result;
}

/* ──────────────────────────────────────────
   텔레그램 설정
   ────────────────────────────────────────── */

function loadTelegramConfig() {
  try {
    return JSON.parse(localStorage.getItem(TELEGRAM_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveTelegramConfig(config) {
  localStorage.setItem(TELEGRAM_KEY, JSON.stringify(config));
}

/* ──────────────────────────────────────────
   섹터(카테고리) 설정
   ────────────────────────────────────────── */

function loadSectors() {
  try {
    const saved = JSON.parse(localStorage.getItem(SECTORS_KEY) || 'null');
    if (!saved || !Array.isArray(saved) || !saved.length) return [...DEFAULT_SECTORS];

    // 구버전 기본 카테고리(헬스/수면/커스텀) → 신버전(personal/career/happiness) 자동 마이그레이션
    const OLD_IDS = new Set(['health', 'sleep', 'custom']);
    const hasOnlyOldDefaults = saved.every(s => OLD_IDS.has(s.id) && s.isDefault);
    if (hasOnlyOldDefaults) return [...DEFAULT_SECTORS];

    return saved;
  } catch {
    return [...DEFAULT_SECTORS];
  }
}

function saveSectors(sectors) {
  localStorage.setItem(SECTORS_KEY, JSON.stringify(sectors));
}

/* ──────────────────────────────────────────
   내보내기
   ────────────────────────────────────────── */
window.HabitStore = {
  TYPE_CONFIG,
  BADGES,
  getTodayStr,
  getDateStr,
  addDays,
  loadHabits,
  saveHabit,
  deleteHabit,
  generateId,
  createHabit,
  isCheckedToday,
  getDayCount,
  calculateStreak,
  checkIn,
  toggleDate,
  moveHabitBefore,
  getCompletionRate,
  getLastNDays,
  getWeeklyData,
  getMonthlyData,
  loadTelegramConfig,
  saveTelegramConfig,
  loadSectors,
  saveSectors,
  DEFAULT_SECTORS,
};
