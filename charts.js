/**
 * charts.js — 통계 시각화
 */
(function () {
  const { getLastNDays, getWeeklyData, getMonthlyData, getTodayStr } = HabitStore;

  let _chartInstance = null;

  const Charts = {
    render(habit, period) {
      const area = document.getElementById('stats-chart-area');
      if (!habit) {
        area.innerHTML = '<p style="color:var(--text-muted);padding:20px;text-align:center">하빗을 선택하세요</p>';
        return;
      }
      if (period === 'daily')   this.renderHeatmap(habit, area);
      if (period === 'weekly')  this.renderWeekly(habit, area);
      if (period === 'monthly') this.renderMonthly(habit, area);
    },

    renderHeatmap(habit, area) {
      if (_chartInstance) { _chartInstance.destroy(); _chartInstance = null; }

      const days = getLastNDays(35);
      const set = new Set(habit.checkHistory);
      const today = getTodayStr();

      const cells = days.map(d => {
        const checked = set.has(d);
        const isToday = d === today;
        return `<div class="heatmap-cell${checked ? ' checked' : ''}${isToday ? ' today' : ''}" data-date="${d}" title="${d}${checked ? ' ✅' : ''}"></div>`;
      }).join('');

      const total = days.filter(d => set.has(d)).length;

      area.innerHTML = `
        <div class="heatmap-container">
          <div class="heatmap-title">최근 35일 달성 현황 — <strong style="color:var(--success)">${total}일</strong> 달성</div>
          <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:5px;margin-bottom:8px">
            ${['일','월','화','수','목','금','토'].map(d => `<div style="text-align:center;font-size:0.65rem;color:var(--text-muted)">${d}</div>`).join('')}
          </div>
          <div class="heatmap-grid">${cells}</div>
          <div style="display:flex;gap:12px;align-items:center;margin-top:12px;font-size:0.75rem;color:var(--text-muted)">
            <span><span style="display:inline-block;width:12px;height:12px;background:var(--border);border-radius:3px;vertical-align:middle;margin-right:4px"></span>미달성</span>
            <span><span style="display:inline-block;width:12px;height:12px;background:var(--success);border-radius:3px;vertical-align:middle;margin-right:4px"></span>달성</span>
          </div>
        </div>`;
    },

    renderWeekly(habit, area) {
      const data = getWeeklyData(habit, 12);
      area.innerHTML = '<div class="chart-canvas-wrap"><canvas id="stats-chart"></canvas></div>';
      if (_chartInstance) { _chartInstance.destroy(); _chartInstance = null; }

      _chartInstance = new Chart(document.getElementById('stats-chart'), {
        type: 'bar',
        data: {
          labels: data.map(d => d.label),
          datasets: [{
            label: '달성 일수',
            data: data.map(d => d.count),
            backgroundColor: data.map(d => d.count >= 5 ? 'rgba(76,175,80,0.8)' : 'rgba(108,99,255,0.7)'),
            borderRadius: 6,
            borderSkipped: false,
          }]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => `${ctx.parsed.y}일 달성` } } },
          scales: {
            x: { ticks: { color: '#7A7A9A', font: { size: 10 } }, grid: { color: 'rgba(42,42,62,0.8)' } },
            y: { min: 0, max: 7, ticks: { color: '#7A7A9A', stepSize: 1 }, grid: { color: 'rgba(42,42,62,0.8)' } }
          }
        }
      });
    },

    renderMonthly(habit, area) {
      const data = getMonthlyData(habit, 6);
      area.innerHTML = '<div class="chart-canvas-wrap"><canvas id="stats-chart"></canvas></div>';
      if (_chartInstance) { _chartInstance.destroy(); _chartInstance = null; }

      _chartInstance = new Chart(document.getElementById('stats-chart'), {
        type: 'bar',
        data: {
          labels: data.map(d => d.label),
          datasets: [{
            label: '달성률',
            data: data.map(d => d.rate),
            backgroundColor: data.map(d =>
              d.rate >= 80 ? 'rgba(76,175,80,0.8)' :
              d.rate >= 50 ? 'rgba(108,99,255,0.7)' :
              'rgba(244,67,54,0.6)'
            ),
            borderRadius: 6, borderSkipped: false,
          }]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => `${ctx.parsed.y}% (${data[ctx.dataIndex].count}/${data[ctx.dataIndex].total}일)` } } },
          scales: {
            x: { ticks: { color: '#7A7A9A' }, grid: { color: 'rgba(42,42,62,0.8)' } },
            y: { min: 0, max: 100, ticks: { color: '#7A7A9A', callback: v => v + '%' }, grid: { color: 'rgba(42,42,62,0.8)' } }
          }
        }
      });
    }
  };

  window.Charts = Charts;
})();
