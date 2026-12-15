/*
 * progress.js — 練習紀錄、雷達圖與徽章
 *
 * 每次滑音遊戲結束，glide.js 會送出 "voca:glide-result" 事件。
 * 這裡把成績存在「這台裝置的瀏覽器」裡（localStorage），不會上傳。
 */
(function (root) {
  "use strict";

  const STORAGE_KEY = "voca.glideRuns.v1";
  const MAX_RUNS = 200;
  const RECENT = 5; // 雷達圖看最近幾次

  // 雷達圖的五個面向。全部都是從滑音遊戲實際量到的數據換算的。
  const AXES = [
    { key: "pitch", label: "音準", hint: "聲音貼著斜坡的時間比例" },
    { key: "smooth", label: "滑順", hint: "中途沒有斷層或跳音" },
    { key: "breath", label: "氣息", hint: "一口氣持續發聲的比例" },
    { key: "steady", label: "穩定", hint: "音高不忽高忽低" },
    { key: "range", label: "音域", hint: "穩穩滑到的最高距離（八度 = 滿分）" },
  ];

  const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));

  /** 一次練習 → 五個面向的分數（0~100） */
  function axesFor(run) {
    return {
      pitch: clamp(run.accuracy),
      smooth: clamp(100 - run.breaks * 25),
      breath: clamp(run.voicedRatio * 100),
      steady: clamp(100 - run.spread * 40),
      range: clamp((run.reach / 12) * 100),
    };
  }

  /** 單次總分（不含音域，因為音域取決於選哪個斜坡） */
  function totalFor(run) {
    const a = axesFor(run);
    return Math.round((a.pitch + a.smooth + a.breath + a.steady) / 4);
  }

  /** 最近幾次的雷達圖數值：前四項取平均，音域取最好的一次 */
  function summarize(runs) {
    const recent = runs.slice(-RECENT);
    if (!recent.length) return null;
    const scores = recent.map(axesFor);
    const avg = (key) => Math.round(scores.reduce((sum, s) => sum + s[key], 0) / scores.length);
    return {
      pitch: avg("pitch"),
      smooth: avg("smooth"),
      breath: avg("breath"),
      steady: avg("steady"),
      range: Math.max(...scores.map((s) => s.range)),
    };
  }

  const dayOf = (ts) => {
    const d = new Date(ts);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  };
  const countDays = (runs) => new Set(runs.map((r) => dayOf(r.ts))).size;

  const BADGES = [
    { id: "first", icon: "✳", name: "初次開嗓", how: "完成第一次滑音練習", test: (runs) => runs.length >= 1 },
    { id: "onebreath", icon: "〰", name: "一氣呵成", how: "整段不中斷、沒有斷層", test: (runs) => runs.some((r) => r.breaks === 0 && r.voicedRatio >= 0.9) },
    { id: "ontrack", icon: "◎", name: "貼坡高手", how: "音準達到 85% 以上", test: (runs) => runs.some((r) => r.accuracy >= 85) },
    { id: "hill", icon: "⌒", name: "山丘征服者", how: "小山丘音準 70% 以上", test: (runs) => runs.some((r) => r.slope === "hill" && r.accuracy >= 70) },
    { id: "octave", icon: "↗", name: "八度探索家", how: "八度大滑梯音準 70% 以上且沒有斷層", test: (runs) => runs.some((r) => r.slope === "big" && r.accuracy >= 70 && r.breaks === 0) },
    { id: "habit", icon: "☀", name: "天天開嗓", how: "在 3 個不同的日子練習", test: (runs) => countDays(runs) >= 3 },
  ];

  const unlockedIds = (runs) => BADGES.filter((b) => b.test(runs)).map((b) => b.id);

  /** 把 glide.js 的成績整理成要存的紀錄；幾乎沒聲音的不算一次練習 */
  function toRun(detail, ts) {
    if (!detail || !(detail.voicedRatio >= 0.3)) return null;
    return {
      ts,
      slope: detail.slope,
      accuracy: detail.accuracy,
      voicedRatio: Math.round(detail.voicedRatio * 100) / 100,
      breaks: Array.isArray(detail.breaks) ? detail.breaks.length : 0,
      spread: Math.round((detail.spread || 0) * 100) / 100,
      reach: Math.round((detail.reach || 0) * 10) / 10,
    };
  }

  const logic = { AXES, BADGES, axesFor, totalFor, summarize, unlockedIds, toRun, countDays };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = logic;
    return;
  }
  root.VocaProgress = logic;

  /* ---------- 儲存 ---------- */

  function loadRuns() {
    try {
      const parsed = JSON.parse(root.localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(parsed) ? parsed.filter((r) => r && typeof r.accuracy === "number") : [];
    } catch (error) {
      return []; // 無痕模式或資料損毀時，當作沒有紀錄
    }
  }

  function saveRuns(runs) {
    try {
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify(runs.slice(-MAX_RUNS)));
      return true;
    } catch (error) {
      return false;
    }
  }

  /* ---------- 畫面 ---------- */

  const el = {
    radar: document.querySelector("#radar-chart"),
    pill: document.querySelector("#progress-pill"),
    sub: document.querySelector("#progress-sub"),
    badges: document.querySelector("#badge-row"),
    trend: document.querySelector("#progress-trend"),
    summary: document.querySelector("#progress-summary"),
    clear: document.querySelector("#progress-clear"),
  };
  if (!el.radar) return;

  let runs = loadRuns();

  const CX = 140;
  const CY = 128;
  const R = 82;
  const point = (i, ratio) => {
    const angle = ((-90 + i * 72) * Math.PI) / 180;
    return [CX + Math.cos(angle) * R * ratio, CY + Math.sin(angle) * R * ratio];
  };
  const polygon = (ratios) => ratios.map((r, i) => point(i, r).map((n) => n.toFixed(1)).join(",")).join(" ");

  function renderRadar() {
    const summary = summarize(runs);
    let svg = "";
    [1, 2 / 3, 1 / 3].forEach((ratio) => {
      svg += `<polygon class="radar-grid" points="${polygon(AXES.map(() => ratio))}"></polygon>`;
    });
    AXES.forEach((axis, i) => {
      const [x, y] = point(i, 1);
      svg += `<line class="radar-grid" x1="${CX}" y1="${CY}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"></line>`;
    });
    if (summary) {
      const ratios = AXES.map((axis) => Math.max(0.04, summary[axis.key] / 100));
      svg += `<polygon class="radar-data" points="${polygon(ratios)}"></polygon>`;
      ratios.forEach((ratio, i) => {
        const [x, y] = point(i, ratio);
        svg += `<circle class="radar-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"></circle>`;
      });
    }
    AXES.forEach((axis, i) => {
      const [x, y] = point(i, 1.24);
      const anchor = Math.abs(x - CX) < 5 ? "middle" : x > CX ? "start" : "end";
      const tx = anchor === "middle" ? x : x + (x > CX ? -12 : 12);
      svg += `<text class="radar-text" x="${tx.toFixed(1)}" y="${(y - 2).toFixed(1)}" text-anchor="${anchor}">${axis.label}<title>${axis.hint}</title></text>`;
      svg += `<text class="radar-value" x="${tx.toFixed(1)}" y="${(y + 11).toFixed(1)}" text-anchor="${anchor}">${summary ? summary[axis.key] : "—"}</text>`;
    });
    el.radar.innerHTML = svg;
    el.radar.setAttribute(
      "aria-label",
      summary
        ? `練習雷達圖：${AXES.map((axis) => `${axis.label} ${summary[axis.key]} 分`).join("、")}`
        : "練習雷達圖：還沒有紀錄"
    );
    el.pill.textContent = !runs.length ? "尚無紀錄" : runs.length < RECENT ? `最近 ${runs.length} 次` : `最近 ${RECENT} 次`;
    el.sub.textContent = runs.length
      ? "由你的滑音練習換算 · 音域取最好的一次"
      : "完成一次滑音練習，這裡就會出現你的圖";
  }

  function renderTrend() {
    const totals = runs.slice(-12).map(totalFor);
    const W = 240;
    const H = 44;
    let svg = `<line class="trend-base" x1="0" y1="${H - 1}" x2="${W}" y2="${H - 1}"></line>`;
    if (totals.length) {
      const X = (i) => (totals.length === 1 ? W / 2 : 6 + (i * (W - 12)) / (totals.length - 1));
      const Y = (v) => H - 6 - (v / 100) * (H - 12);
      if (totals.length > 1) {
        svg += `<polyline class="trend-line" points="${totals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ")}"></polyline>`;
      }
      totals.forEach((v, i) => {
        const last = i === totals.length - 1;
        svg += `<circle class="trend-dot${last ? " is-last" : ""}" cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="${last ? 4 : 2.5}"><title>${v} 分</title></circle>`;
      });
    }
    el.trend.innerHTML = svg;

    if (!runs.length) {
      el.summary.textContent = "還沒有練習紀錄";
    } else {
      const latest = totals[totals.length - 1];
      let text = `已練習 ${runs.length} 次・${countDays(runs)} 天，最近一次 ${latest} 分`;
      if (totals.length >= 2) {
        const delta = latest - totals[totals.length - 2];
        text += delta > 0 ? `（比上次 +${delta}）` : delta < 0 ? `（比上次 ${delta}）` : "（和上次一樣）";
      }
      el.summary.textContent = text;
    }
    el.clear.hidden = !runs.length;
  }

  function renderBadges() {
    const unlocked = unlockedIds(runs);
    el.badges.innerHTML = BADGES.map((badge) => {
      const has = unlocked.includes(badge.id);
      return (
        `<span class="achievement-badge${has ? "" : " is-locked"}">` +
        `<i aria-hidden="true">${has ? badge.icon : "?"}</i>` +
        `<span><strong>${badge.name}</strong><small>${has ? "已解鎖" : badge.how}</small></span></span>`
      );
    }).join("");
  }

  function render() {
    renderRadar();
    renderTrend();
    renderBadges();
  }

  document.addEventListener("voca:glide-result", (event) => {
    const run = toRun(event.detail, Date.now());
    if (!run) return;
    const before = unlockedIds(runs);
    runs = runs.concat(run).slice(-MAX_RUNS);
    const saved = saveRuns(runs);
    render();

    const fresh = BADGES.filter((b) => !before.includes(b.id) && b.test(runs));
    if (typeof root.showNotice === "function") {
      if (fresh.length) root.showNotice(`解鎖徽章：${fresh.map((b) => b.name).join("、")}。到「我的進步」看看。`);
      else if (!saved) root.showNotice("這次成績無法存到瀏覽器（可能是無痕模式），重新整理後會消失。");
    }
  });

  el.clear.addEventListener("click", () => {
    if (!root.confirm("要清除這台裝置上的所有練習紀錄和徽章嗎？這個動作無法復原。")) return;
    runs = [];
    saveRuns(runs);
    render();
  });

  render();
})(typeof window !== "undefined" ? window : globalThis);
