/**
 * app.js — 앱 부트스트랩, UI 오케스트레이션, 이벤트 핸들링
 */
(function () {
  const { getTodayStr, loadHabits, saveHabit, deleteHabit,
          createHabit, isCheckedToday, getDayCount, checkIn } = HabitStore;

  // habits.js에서 이미 전역 선언된 것들은 HabitStore에서 가져옴
  const TYPE_CONFIG_MAP = HabitStore.TYPE_CONFIG;
  const BADGES_LIST     = HabitStore.BADGES;

  let currentSector  = 'all';
  let editingHabitId = null;
  let viewMode       = 'card'; // 'card' | 'table'
  let weekOffset     = 0;      // 0 = 이번 주, -1 = 지난 주 …

  /* ──────────────────────────────────────────
     초기화
     ────────────────────────────────────────── */
  function init() {
    try {
      renderHeader();
      renderSectorTabs();
      renderHabitList();
      bindViewModeToggle();
      bindBottomNav();
      bindFab();
      bindModal();
      bindStatsView();
      bindCategorySettings();
      console.log('[App] 초기화 완료 ✅');
    } catch (e) {
      console.error('[App] 초기화 오류:', e);
      document.body.insertAdjacentHTML('afterbegin',
        `<div style="background:#F44336;color:#fff;padding:12px;font-size:0.85rem;position:fixed;top:0;left:0;right:0;z-index:9999">
          JS 오류: ${e.message}<br><small>F12 → Console 탭에서 자세한 내용 확인</small>
        </div>`);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  /* ──────────────────────────────────────────
     헤더
     ────────────────────────────────────────── */
  function renderHeader() {
    const dateEl  = document.getElementById('date-display');
    const countEl = document.getElementById('habit-count');
    const now     = new Date();
    const DAYS    = ['일','월','화','수','목','금','토'];
    dateEl.textContent  = `${now.getFullYear()}년 ${now.getMonth()+1}월 ${now.getDate()}일 ${DAYS[now.getDay()]}요일`;
    countEl.textContent = `${loadHabits().length}개 하빗`;
  }

  /* ──────────────────────────────────────────
     하빗 목록
     ────────────────────────────────────────── */
  function renderHabitList() {
    // 주간표 모드면 카드 대신 테이블 렌더
    if (viewMode === 'table') { renderWeeklyTable(); renderHeader(); return; }

    const list = document.getElementById('habit-list');
    let habits = loadHabits();
    if (currentSector !== 'all') habits = habits.filter(h => h.sector === currentSector);

    if (!habits.length) {
      list.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🌱</div>
          <p>아직 하빗이 없어요.<br>+ 버튼으로 첫 하빗을 추가해보세요!</p>
        </div>`;
      renderHeader();
      return;
    }

    list.innerHTML = habits.map(h => habitCardHTML(h)).join('');
    bindCardEvents();
    enableCardDragSort();
    renderHeader();
  }

  function habitCardHTML(h) {
    const days     = getDayCount(h.startDate);
    const checked  = isCheckedToday(h);
    const pct      = Math.min(100, Math.round((h.streak / h.streakGoal) * 100));
    const complete = pct >= 100;
    const badgesHTML = BADGES_LIST
      .filter(b => h.badges.includes(b.id))
      .map(b => `<span class="badge-item" title="${b.label}">${b.emoji}</span>`)
      .join('');

    return `
      <article class="habit-card${checked ? ' checked-today' : ''}" data-id="${h.id}" data-sector="${h.sector || 'personal'}">
        <span class="drag-handle" title="꾹 눌러서 순서 변경">⠿</span>
        <div class="card-header">
          <span class="habit-emoji">${h.emoji}</span>
          <span class="habit-name">${escHtml(h.name)}</span>
          <span class="day-badge">D+${days}</span>
        </div>
        <div class="streak-section">
          <div class="streak-label-row">
            <span>🔥 ${h.streak}일 연속</span>
            <span>${h.streak} / ${h.streakGoal}일</span>
          </div>
          <div class="streak-bar">
            <div class="bar-fill${complete ? ' complete' : ''}" style="width:${pct}%"></div>
          </div>
        </div>
        <div class="badges-row">${badgesHTML}</div>
        <div class="card-actions">
          <button class="checkin-btn${checked ? ' done' : ''}" data-id="${h.id}" ${checked ? 'disabled' : ''}>
            ${checked ? '✅ 오늘 완료' : '체크인'}
          </button>
          <button class="icon-btn edit-btn" data-id="${h.id}" title="편집">✏️</button>
          <button class="icon-btn delete-btn delete" data-id="${h.id}" title="삭제">🗑️</button>
        </div>
      </article>`;
  }

  function bindCardEvents() {
    document.querySelectorAll('.checkin-btn:not(.done)').forEach(btn => {
      btn.addEventListener('click', () => {
        const result = checkIn(btn.dataset.id);
        if (!result) return;
        if (result.newBadges.length) {
          showToast(`${result.newBadges[0].emoji} ${result.newBadges[0].label} 달성! 🎉`);
        } else {
          showToast(`🔥 ${result.newStreak}일 연속 달성!`);
        }
        renderHabitList();
      });
    });

    document.querySelectorAll('.edit-btn').forEach(btn => {
      btn.addEventListener('click', () => openModal(btn.dataset.id));
    });

    document.querySelectorAll('.delete-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (confirm('이 하빗을 삭제할까요? 모든 기록이 사라집니다.')) {
          deleteHabit(btn.dataset.id);
          renderHabitList();
          refreshStatsSelect();
        }
      });
    });
  }

  /* ──────────────────────────────────────────
     섹터 탭 (동적 렌더링 + 이벤트 바인딩 통합)
     ────────────────────────────────────────── */
  function renderSectorTabs() {
    const sectors = HabitStore.loadSectors();
    const nav = document.getElementById('sector-tabs');
    nav.innerHTML =
      `<button class="sector-tab${currentSector === 'all' ? ' active' : ''}" data-sector="all">전체</button>` +
      sectors.map(s =>
        `<button class="sector-tab${currentSector === s.id ? ' active' : ''}" data-sector="${s.id}">${s.emoji} ${escHtml(s.label)}</button>`
      ).join('');

    nav.querySelectorAll('.sector-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        nav.querySelectorAll('.sector-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        currentSector = tab.dataset.sector;
        renderHabitList();
      });
    });
  }

  /* ──────────────────────────────────────────
     뷰 모드 토글 (카드 ↔ 주간표)
     ────────────────────────────────────────── */
  function bindViewModeToggle() {
    document.querySelectorAll('.view-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        viewMode = btn.dataset.mode;
        document.querySelectorAll('.view-mode-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        const habitList = document.getElementById('habit-list');
        const tableWrap = document.getElementById('weekly-table-wrap');

        if (viewMode === 'card') {
          habitList.style.display = '';
          tableWrap.style.display = 'none';
          renderHabitList();
        } else {
          habitList.style.display = 'none';
          tableWrap.style.display = '';
          weekOffset = 0;
          renderWeeklyTable();
        }
      });
    });
    // 초기 상태: 주간표 wrap 숨기기
    document.getElementById('weekly-table-wrap').style.display = 'none';
  }

  /* ──────────────────────────────────────────
     주간표 (Weekly Table)
     ────────────────────────────────────────── */
  function getWeekDates(offset) {
    // 월요일 기준 7일 반환
    const today     = new Date(getTodayStr() + 'T00:00:00');
    const dow       = today.getDay(); // 0=일, 1=월 …
    const monday    = new Date(today);
    monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1) + offset * 7);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return HabitStore.getDateStr(d);
    });
  }

  function renderWeeklyTable() {
    const wrap = document.getElementById('weekly-table-wrap');
    if (!wrap || wrap.style.display === 'none') return;

    const habits   = loadHabits();
    const filtered = currentSector === 'all' ? habits : habits.filter(h => h.sector === currentSector);
    const today    = getTodayStr();
    const weekDays = getWeekDates(weekOffset);
    const DAY_NAMES = ['월', '화', '수', '목', '금', '토', '일'];

    const firstDay  = new Date(weekDays[0] + 'T00:00:00');
    const weekNum   = Math.ceil(firstDay.getDate() / 7);
    const weekLabel = `${firstDay.getMonth() + 1}월 ${weekNum}주차`;

    const theadCols = weekDays.map((d, i) => {
      const day     = new Date(d + 'T00:00:00');
      const isTd    = d === today;
      const isFuture = d > today;
      return `<th class="day-col${isTd ? ' today-col' : ''}${isFuture ? ' future-col' : ''}">
        <span class="day-num">${day.getDate()}</span>
        <span class="day-name">${DAY_NAMES[i]}</span>
      </th>`;
    }).join('');

    const tbodyRows = filtered.length === 0
      ? `<tr><td colspan="8" class="empty-table-cell">하빗이 없어요. + 버튼으로 추가하세요!</td></tr>`
      : filtered.map(h => {
          const cells = weekDays.map(d => {
            const isFuture    = d > today;
            const beforeStart = d < h.startDate;
            const checked     = h.checkHistory.includes(d);
            const disabled    = isFuture || beforeStart;
            return `<td class="check-cell${checked ? ' cell-checked' : ''}${disabled ? ' cell-disabled' : ''}">
              <button class="table-check-btn${checked ? ' checked' : ''}"
                data-id="${h.id}" data-date="${d}"${disabled ? ' disabled' : ''}>
                ${checked ? '✓' : ''}
              </button>
            </td>`;
          }).join('');
          return `<tr data-id="${h.id}" data-sector="${h.sector || 'personal'}">
            <td class="habit-name-cell" title="${escHtml(h.name)}">
              <span class="drag-handle table-drag-handle" title="드래그로 순서 변경">⠿</span>
              <span class="habit-cell-name">${escHtml(h.name)}</span>
            </td>
            ${cells}
          </tr>`;
        }).join('');

    wrap.innerHTML = `
      <div class="week-nav">
        <button id="week-prev-btn" class="week-nav-btn">◀</button>
        <span class="week-label">${weekLabel}</span>
        <button id="week-next-btn" class="week-nav-btn"${weekOffset >= 0 ? ' disabled' : ''}>▶</button>
      </div>
      <div class="weekly-table-scroll">
        <table class="weekly-table">
          <thead><tr><th class="habit-col">항목</th>${theadCols}</tr></thead>
          <tbody>${tbodyRows}</tbody>
        </table>
      </div>`;

    // 주 이동 버튼
    document.getElementById('week-prev-btn').addEventListener('click', () => {
      weekOffset--; renderWeeklyTable();
    });
    document.getElementById('week-next-btn').addEventListener('click', () => {
      if (weekOffset < 0) { weekOffset++; renderWeeklyTable(); }
    });

    // 체크 버튼
    wrap.querySelectorAll('.table-check-btn:not([disabled])').forEach(btn => {
      btn.addEventListener('click', () => {
        const result = HabitStore.toggleDate(btn.dataset.id, btn.dataset.date);
        if (!result) return;
        if (result.newBadges?.length) {
          showToast(`${result.newBadges[0].emoji} ${result.newBadges[0].label} 달성! 🎉`);
        }
        renderWeeklyTable();
        renderHeader();
      });
    });

    enableTableDragSort();
  }

  /* ──────────────────────────────────────────
     드래그 소트 (카드뷰 + 주간표 공통)
     ────────────────────────────────────────── */
  function _startDragSort(containerEl, itemSelector, onDone) {
    let dragSrc = null, ph = null;

    containerEl.addEventListener('pointerdown', e => {
      const handle = e.target.closest('.drag-handle');
      if (!handle) return;
      const item = handle.closest(itemSelector);
      if (!item) return;
      e.preventDefault();

      dragSrc = item;
      dragSrc.classList.add('is-dragging');

      ph = document.createElement(itemSelector === 'tr' ? 'tr' : 'div');
      ph.className = 'drag-placeholder';
      if (itemSelector === 'tr') {
        ph.innerHTML = `<td colspan="8"></td>`;
        ph.style.height = item.offsetHeight + 'px';
      } else {
        ph.style.height = item.offsetHeight + 'px';
      }
      containerEl.insertBefore(ph, item.nextSibling);

      const onMove = e => {
        e.preventDefault();
        const others = Array.from(containerEl.querySelectorAll(itemSelector + ':not(.is-dragging)'));
        let placed = false;
        for (const c of others) {
          const r = c.getBoundingClientRect();
          if (e.clientY < r.top + r.height / 2) {
            containerEl.insertBefore(ph, c);
            placed = true;
            break;
          }
        }
        if (!placed) containerEl.appendChild(ph);
      };

      const onUp = () => {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        if (!dragSrc || !ph) return;
        dragSrc.classList.remove('is-dragging');

        // placeholder 다음의 첫 번째 실제 아이템 찾기
        let beforeId = null;
        let next = ph.nextElementSibling;
        while (next) {
          if (next.dataset?.id) { beforeId = next.dataset.id; break; }
          next = next.nextElementSibling;
        }
        ph.remove();
        const srcId = dragSrc.dataset.id;
        dragSrc = null; ph = null;
        onDone(srcId, beforeId);
      };

      document.addEventListener('pointermove', onMove, { passive: false });
      document.addEventListener('pointerup', onUp);
    });
  }

  function enableCardDragSort() {
    const list = document.getElementById('habit-list');
    if (!list || list.querySelectorAll('.habit-card').length < 2) return;
    _startDragSort(list, '.habit-card', (srcId, beforeId) => {
      HabitStore.moveHabitBefore(srcId, beforeId);
      renderHabitList();
    });
  }

  function enableTableDragSort() {
    const tbody = document.querySelector('#weekly-table-wrap tbody');
    if (!tbody || tbody.querySelectorAll('tr[data-id]').length < 2) return;
    _startDragSort(tbody, 'tr', (srcId, beforeId) => {
      HabitStore.moveHabitBefore(srcId, beforeId);
      renderWeeklyTable();
    });
  }

  /* ──────────────────────────────────────────
     하단 네비게이션
     ────────────────────────────────────────── */
  function bindBottomNav() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        switchView(btn.dataset.view);
      });
    });
  }

  function switchView(viewName) {
    document.querySelectorAll('.view').forEach(v => {
      v.classList.remove('active');
      v.classList.add('hidden');
    });
    const view = document.getElementById(`${viewName}-view`);
    if (view) {
      view.classList.remove('hidden');
      view.classList.add('active');
    }
    if (viewName === 'stats')    refreshStatsView();
    if (viewName === 'settings') {
      window.Notify.renderSettings();
      renderCategorySettings();
      bindDataBackup();
    }
  }

  /* ──────────────────────────────────────────
     FAB
     ────────────────────────────────────────── */
  function bindFab() {
    document.getElementById('add-btn').addEventListener('click', () => openModal(null));
  }

  /* ──────────────────────────────────────────
     모달
     ────────────────────────────────────────── */
  function bindModal() {
    document.getElementById('modal-cancel-btn').addEventListener('click', closeModal);
    document.getElementById('modal-overlay').addEventListener('click', closeModal);
    document.getElementById('modal-save-btn').addEventListener('click', handleSaveHabit);
    document.getElementById('modal-habit-type').addEventListener('change', e => {
      const cfg = TYPE_CONFIG_MAP[e.target.value];
      if (cfg) document.getElementById('modal-habit-sector').value = cfg.defaultSector;
    });
  }

  function populateSectorSelect(selectedId) {
    const sectors = HabitStore.loadSectors();
    const sel = document.getElementById('modal-habit-sector');
    sel.innerHTML = sectors.map(s =>
      `<option value="${s.id}">${s.emoji} ${escHtml(s.label)}</option>`
    ).join('');
    if (selectedId && sectors.find(s => s.id === selectedId)) {
      sel.value = selectedId;
    }
  }

  function openModal(habitId) {
    editingHabitId = habitId;
    document.getElementById('modal-title').textContent = habitId ? '하빗 편집' : '하빗 추가';
    populateSectorSelect(); // 먼저 옵션 채우기

    if (habitId) {
      const habit = loadHabits().find(h => h.id === habitId);
      if (!habit) return;
      document.getElementById('modal-habit-name').value  = habit.name;
      document.getElementById('modal-habit-type').value  = habit.type;
      populateSectorSelect(habit.sector);
      document.getElementById('modal-habit-start').value = habit.startDate;
      document.getElementById('modal-habit-goal').value  = habit.streakGoal;
    } else {
      document.getElementById('modal-habit-name').value  = '';
      document.getElementById('modal-habit-type').value  = 'quit-smoking';
      populateSectorSelect('personal');
      document.getElementById('modal-habit-start').value = getTodayStr();
      document.getElementById('modal-habit-goal').value  = '7';
    }

    document.getElementById('habit-modal').classList.remove('hidden');
    document.getElementById('modal-habit-name').focus();
  }

  function closeModal() {
    document.getElementById('habit-modal').classList.add('hidden');
    editingHabitId = null;
  }

  function handleSaveHabit() {
    const name   = document.getElementById('modal-habit-name').value.trim();
    const type   = document.getElementById('modal-habit-type').value;
    const sector = document.getElementById('modal-habit-sector').value;
    const start  = document.getElementById('modal-habit-start').value;
    const goal   = Number(document.getElementById('modal-habit-goal').value);

    if (!name)  { showToast('이름을 입력해주세요'); return; }
    if (!start) { showToast('시작일을 선택해주세요'); return; }

    const isEditing = !!editingHabitId;

    if (isEditing) {
      const habits = loadHabits();
      const habit  = habits.find(h => h.id === editingHabitId);
      if (habit) {
        habit.name       = name;
        habit.type       = type;
        habit.emoji      = TYPE_CONFIG_MAP[type]?.emoji || '✨';
        habit.sector     = sector;
        habit.startDate  = start;
        habit.streakGoal = goal || 7;
        saveHabit(habit);
      }
    } else {
      saveHabit(createHabit({ name, type, sector, startDate: start, streakGoal: goal }));
    }

    closeModal();
    renderHabitList();
    refreshStatsSelect();
    showToast(isEditing ? '수정 완료!' : '✅ 하빗 추가 완료!');
  }

  /* ──────────────────────────────────────────
     카테고리 관리 (설정 뷰)
     ────────────────────────────────────────── */
  function renderCategorySettings() {
    const list = document.getElementById('category-list');
    if (!list) return;
    const sectors = HabitStore.loadSectors();
    list.innerHTML = sectors.map(s => `
      <div class="category-item">
        <span class="category-chip">${s.emoji} ${escHtml(s.label)}</span>
        ${s.isDefault
          ? '<span class="default-badge">기본</span>'
          : `<button class="cat-delete-btn icon-btn delete" data-id="${s.id}" title="삭제">🗑️</button>`
        }
      </div>`
    ).join('');

    list.querySelectorAll('.cat-delete-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const updated = HabitStore.loadSectors().filter(s => s.id !== btn.dataset.id);
        HabitStore.saveSectors(updated);
        // 삭제된 카테고리를 쓰던 하빗은 custom으로 이동
        const habits = loadHabits();
        habits.forEach(h => { if (h.sector === btn.dataset.id) h.sector = 'custom'; });
        habits.forEach(h => HabitStore.saveHabit(h));
        // 현재 탭이 삭제된 섹터면 전체로 리셋
        if (currentSector === btn.dataset.id) currentSector = 'all';
        renderCategorySettings();
        renderSectorTabs();
        showToast('카테고리 삭제됨');
      });
    });
  }

  function bindCategorySettings() {
    const addBtn = document.getElementById('add-category-btn');
    if (!addBtn) return;
    addBtn.addEventListener('click', addCategory);
    document.getElementById('new-category-label').addEventListener('keydown', e => {
      if (e.key === 'Enter') addCategory();
    });
  }

  function addCategory() {
    const emojiInput = document.getElementById('new-category-emoji');
    const labelInput = document.getElementById('new-category-label');
    const emoji = emojiInput.value.trim() || '📌';
    const label = labelInput.value.trim();
    if (!label) { showToast('카테고리 이름을 입력해주세요'); return; }

    const sectors = HabitStore.loadSectors();
    if (sectors.find(s => s.label === label)) { showToast('이미 있는 카테고리예요'); return; }

    const id = 'cat_' + Date.now().toString(36);
    sectors.push({ id, label, emoji, isDefault: false });
    HabitStore.saveSectors(sectors);

    emojiInput.value = '';
    labelInput.value = '';
    renderCategorySettings();
    renderSectorTabs();
    showToast(`✅ '${label}' 카테고리 추가!`);
  }

  /* ──────────────────────────────────────────
     데이터 내보내기 / 가져오기
     ────────────────────────────────────────── */
  function bindDataBackup() {
    const exportBtn = document.getElementById('export-btn');
    const importBtn = document.getElementById('import-btn');
    const fileInput = document.getElementById('import-file-input');
    if (!exportBtn || exportBtn._backupBound) return;
    exportBtn._backupBound = true;

    // 내보내기: localStorage 전체를 JSON 파일로 다운로드
    exportBtn.addEventListener('click', () => {
      const data = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        data[key] = localStorage.getItem(key);
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      const today = getTodayStr();
      a.href     = url;
      a.download = `habit-tracker-backup-${today}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('📤 백업 파일 다운로드됨!');
    });

    // 가져오기: JSON 파일 선택 → localStorage 복원 → 새로고침
    importBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = evt => {
        try {
          const data = JSON.parse(evt.target.result);
          Object.entries(data).forEach(([k, v]) => localStorage.setItem(k, v));
          showToast('✅ 데이터 복원 완료! 새로고침할게요...');
          setTimeout(() => location.reload(), 1200);
        } catch {
          showToast('❌ 파일이 올바르지 않아요');
        }
      };
      reader.readAsText(file);
      fileInput.value = ''; // 같은 파일 재선택 가능하도록 초기화
    });
  }

  /* ──────────────────────────────────────────
     통계 뷰
     ────────────────────────────────────────── */
  function bindStatsView() {
    document.getElementById('stats-habit-select').addEventListener('change', renderCurrentStats);
    document.querySelectorAll('.period-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.period-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        renderCurrentStats();
      });
    });
  }

  function refreshStatsSelect() {
    const sel    = document.getElementById('stats-habit-select');
    const habits = loadHabits();
    const prevId = sel.value;
    sel.innerHTML = habits.length
      ? habits.map(h => `<option value="${h.id}">${h.emoji} ${escHtml(h.name)}</option>`).join('')
      : '<option value="">하빗 없음</option>';
    if (prevId && habits.find(h => h.id === prevId)) sel.value = prevId;
  }

  function refreshStatsView() {
    refreshStatsSelect();
    renderCurrentStats();
  }

  function renderCurrentStats() {
    const sel    = document.getElementById('stats-habit-select');
    const period = document.querySelector('.period-tab.active')?.dataset.period || 'daily';
    const habit  = loadHabits().find(h => h.id === sel.value);
    window.Charts.render(habit, period);
  }

  /* ──────────────────────────────────────────
     토스트
     ────────────────────────────────────────── */
  let _toastTimer;
  function showToast(msg) {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => toast.classList.add('hidden'), 2800);
  }

  /* ──────────────────────────────────────────
     유틸
     ────────────────────────────────────────── */
  function escHtml(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  window.App = { showToast, renderHabitList, refreshStatsSelect };
})();
