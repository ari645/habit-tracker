/**
 * notify.js — 텔레그램 알림 설정 & 자동 발송 스케줄러
 */
(function () {
  const { loadTelegramConfig, saveTelegramConfig, loadHabits, getTodayStr } = HabitStore;

  /* ─────────────────────────────────────
     메시지 빌더
     ───────────────────────────────────── */
  function buildMessage(cfg) {
    const habits = loadHabits();
    const lines  = ['🌅 <b>데일리 건강 트래커</b>'];
    if (habits.length === 0) {
      lines.push('오늘도 건강한 하루 보내세요! 💪');
    } else {
      habits.forEach(h => {
        const status = h.streak > 0
          ? `🔥 ${h.streak}일 연속 달성 중!`
          : '오늘 첫 체크인 해보세요!';
        lines.push(`${h.emoji} <b>${h.name}</b>: ${status}`);
      });
      lines.push('\n오늘도 화이팅! 💪');
    }
    if (cfg && cfg.siteUrl) {
      lines.push(`\n📲 <a href="${cfg.siteUrl}">지금 체크하러 가기</a>`);
    }
    return lines.join('\n');
  }

  async function sendTelegramMessage(cfg, text) {
    const url = `https://api.telegram.org/bot${cfg.botToken}/sendMessage`;
    const res = await fetch(url, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        chat_id:                  cfg.chatId,
        text:                     text,
        parse_mode:               'HTML',
        disable_web_page_preview: false,
      }),
    });
    return res.json();
  }

  /* ─────────────────────────────────────
     마이그레이션: 구 notifyTime → 새 notifyTimes
     ───────────────────────────────────── */
  function normalizeTimes(cfg) {
    if (cfg.notifyTimes && cfg.notifyTimes.length) return cfg.notifyTimes;
    if (cfg.notifyTime) return [cfg.notifyTime];
    return ['09:00'];
  }

  /* ─────────────────────────────────────
     스케줄러 (60초 폴링, 시간대별 개별 추적)
     ───────────────────────────────────── */
  function startScheduler() {
    const tick = async () => {
      const cfg = loadTelegramConfig();
      if (!cfg.enabled || !cfg.botToken || !cfg.chatId) return;

      const times    = normalizeTimes(cfg);
      const now      = new Date();
      const todayStr = getTodayStr();
      const nowH     = now.getHours();
      const nowM     = now.getMinutes();

      for (const t of times) {
        const [targetH, targetM] = t.split(':').map(Number);
        if (nowH !== targetH || nowM !== targetM) continue;

        const lastKey = `dht_last_notify_${t}`;
        if (localStorage.getItem(lastKey) === todayStr) continue;

        localStorage.setItem(lastKey, todayStr);
        try {
          const json = await sendTelegramMessage(cfg, buildMessage(cfg));
          if (json.ok) {
            console.log(`[Notify] ${t} 알림 발송 완료`);
            if (window.App) window.App.showToast('📨 텔레그램 알림 발송됨!');
          } else {
            console.warn('[Notify] 발송 실패:', json.description);
          }
        } catch (e) {
          console.error('[Notify] 네트워크 오류:', e);
        }
      }
    };

    setInterval(tick, 60 * 1000);
    tick();
  }

  /* ─────────────────────────────────────
     UI
     ───────────────────────────────────── */
  const Notify = {
    _times: [],

    renderSettings() {
      const cfg        = loadTelegramConfig();
      const autoUrl    = location.href.split('?')[0]; // 현재 페이지 URL 자동 감지
      document.getElementById('tg-token').value     = cfg.botToken || '';
      document.getElementById('tg-chat-id').value   = cfg.chatId  || '';
      document.getElementById('tg-site-url').value  = cfg.siteUrl || autoUrl;
      document.getElementById('tg-enabled').checked = !!cfg.enabled;
      this._times = normalizeTimes(cfg);
      this._renderTimesList();
      this._updateWebhookDisplay(cfg);
      this._bindEvents();
    },

    _renderTimesList() {
      const list = document.getElementById('tg-times-list');
      if (!list) return;
      if (this._times.length === 0) {
        list.innerHTML = '<span class="tg-no-times">등록된 시간이 없어요</span>';
        return;
      }
      list.innerHTML = this._times.map(t =>
        `<span class="tg-time-chip">
          🔔 ${t}
          <button class="tg-time-del" data-time="${t}" title="삭제">×</button>
        </span>`
      ).join('');
    },

    _bindEvents() {
      if (this._bound) return;
      this._bound = true;

      document.getElementById('tg-save-btn').addEventListener('click',      () => this.save());
      document.getElementById('tg-test-btn').addEventListener('click',      () => this.sendTest());
      document.getElementById('copy-webhook-btn').addEventListener('click', () => this.copyWebhook());

      // 시간 추가
      document.getElementById('tg-add-time-btn').addEventListener('click', () => {
        const input = document.getElementById('tg-time-input');
        const val   = input.value;
        if (!val) return;
        if (this._times.includes(val)) {
          window.App.showToast('이미 등록된 시간이에요');
          return;
        }
        this._times.push(val);
        this._times.sort();
        this._renderTimesList();
      });

      // 시간 삭제 (이벤트 위임)
      document.getElementById('tg-times-list').addEventListener('click', e => {
        const btn = e.target.closest('.tg-time-del');
        if (!btn) return;
        this._times = this._times.filter(t => t !== btn.dataset.time);
        this._renderTimesList();
      });
    },

    save() {
      const cfg = {
        botToken:    document.getElementById('tg-token').value.trim(),
        chatId:      document.getElementById('tg-chat-id').value.trim(),
        notifyTimes: [...this._times],
        siteUrl:     document.getElementById('tg-site-url').value.trim(),
        enabled:     document.getElementById('tg-enabled').checked,
      };
      saveTelegramConfig(cfg);
      this._updateWebhookDisplay(cfg);
      window.App.showToast('저장 완료! ' + (cfg.enabled ? '✅ 알림 활성화됨' : '알림 비활성화됨'));
    },

    async sendTest() {
      const cfg = loadTelegramConfig();
      if (!cfg.botToken || !cfg.chatId) {
        window.App.showToast('Bot Token과 Chat ID를 먼저 저장하세요');
        return;
      }
      window.App.showToast('발송 중...');
      try {
        const json = await sendTelegramMessage(cfg, buildMessage(cfg));
        window.App.showToast(json.ok ? '✅ 텔레그램 발송 성공!' : `❌ ${json.description || '설정 확인'}`);
      } catch {
        window.App.showToast('❌ 네트워크 오류');
      }
    },

    _buildWebhookUrl(cfg) {
      if (!cfg.botToken || !cfg.chatId) return null;
      const linkLine = cfg.siteUrl ? `\n📲 지금 체크하러 가기: ${cfg.siteUrl}` : '';
      const text = encodeURIComponent(
        `🌅 데일리 건강 트래커\n오늘도 화이팅! 💪 앱에서 체크인하세요!${linkLine}`
      );
      return `https://api.telegram.org/bot${cfg.botToken}/sendMessage?chat_id=${cfg.chatId}&text=${text}`;
    },

    _updateWebhookDisplay(cfg) {
      const urlEl = document.getElementById('webhook-url');
      const url   = this._buildWebhookUrl(cfg);
      if (url) {
        urlEl.textContent = url;
        urlEl.style.color = 'var(--text)';
      } else {
        urlEl.textContent = 'Bot Token과 Chat ID를 저장하면 URL이 생성돼요';
        urlEl.style.color = 'var(--text-muted)';
      }
    },

    copyWebhook() {
      const cfg = loadTelegramConfig();
      const url = this._buildWebhookUrl(cfg);
      if (!url) { window.App.showToast('먼저 설정을 저장해주세요'); return; }
      navigator.clipboard.writeText(url).then(() => {
        window.App.showToast('✅ URL 복사 완료!\ncron-job.org에 붙여넣으세요');
      }).catch(() => {
        const ta = document.createElement('textarea');
        ta.value = url;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        window.App.showToast('✅ URL 복사 완료!');
      });
    },
  };

  window.Notify = Notify;
  startScheduler();
})();
