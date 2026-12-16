/*
 * guide.js — 視覺引導：把抽象的歌唱技巧畫成看得見的身體動作
 *
 * 三堂課：腹式呼吸與核心支撐、喉位放鬆與共鳴腔、混聲與聲帶閉合。
 * 圖都是簡化的示意圖（不是精確的解剖圖），用來幫助建立體感。
 * 這個檔案不使用麥克風。
 */
(function (root) {
  "use strict";

  const n = (v) => Number(v).toFixed(1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  /* ---------- 第一堂：呼吸節拍 ---------- */

  const BREATH_PHASES = [
    { key: "in", name: "吸氣", seconds: 4, text: "用鼻子慢慢吸氣。感覺肋骨往兩側撐開、肚子自然鼓起，肩膀不要聳起來。" },
    { key: "hold", name: "停一下", seconds: 1, text: "只是暫停，喉嚨不要憋住。" },
    { key: "out", name: "吐氣", seconds: 8, text: "發「嘶—」慢慢吐氣。下腹輕輕往內收，肋骨盡量維持撐開，不要一下子塌掉。" },
    { key: "rest", name: "放鬆", seconds: 2, text: "全部放掉，準備下一輪。" },
  ];
  const BREATH_CYCLE = BREATH_PHASES.reduce((sum, p) => sum + p.seconds, 0);
  const BREATH_ROUNDS = 4;

  /**
   * 開始後第 elapsed 秒的狀態。
   * ribs = 肋骨撐開程度 0~1，belly = 腹部鼓起程度 0~1
   */
  function breathState(elapsed) {
    const round = Math.floor(elapsed / BREATH_CYCLE);
    if (round >= BREATH_ROUNDS) return { done: true, round: BREATH_ROUNDS, ribs: 0, belly: 0 };
    let t = elapsed - round * BREATH_CYCLE;
    let index = 0;
    while (t >= BREATH_PHASES[index].seconds) {
      t -= BREATH_PHASES[index].seconds;
      index += 1;
    }
    const phase = BREATH_PHASES[index];
    const k = t / phase.seconds;
    const ease = (1 - Math.cos(Math.PI * k)) / 2;
    let ribs = 0;
    let belly = 0;
    if (phase.key === "in") { ribs = ease; belly = ease; }
    if (phase.key === "hold") { ribs = 1; belly = 1; }
    // 吐氣時肚子先收，肋骨慢慢才回來：這就是「支撐」
    if (phase.key === "out") { ribs = lerp(1, 0.55, k); belly = lerp(1, 0, k); }
    if (phase.key === "rest") { ribs = lerp(0.55, 0, ease); belly = 0; }
    return { done: false, round, phase, remaining: Math.ceil(phase.seconds - t), ribs, belly };
  }

  function arrow(x1, x2, y, opacity, color) {
    if (opacity < 0.03) return "";
    const dir = x2 > x1 ? 1 : -1;
    return (
      `<g opacity="${n(opacity)}" stroke="${color}" fill="${color}" stroke-width="3" stroke-linecap="round">` +
      `<line x1="${n(x1)}" y1="${y}" x2="${n(x2 - dir * 6)}" y2="${y}"></line>` +
      `<polygon stroke="none" points="${n(x2)},${y} ${n(x2 - dir * 9)},${y - 6} ${n(x2 - dir * 9)},${y + 6}"></polygon></g>`
    );
  }

  /** 軀幹正面示意圖 */
  function breathSvg(ribs, belly, phaseKey) {
    const r = clamp01(ribs);
    const b = clamp01(belly);
    const out = phaseKey === "out" ? 1 : 0;
    return (
      `<circle cx="160" cy="38" r="22" class="g-skin"></circle>` +
      `<rect x="149" y="56" width="22" height="26" class="g-skin"></rect>` +
      `<path class="g-skin" d="M92 96 Q160 72 228 96 L${n(234 + 6 * r)} 168 L${n(226 + 5 * b)} 262 Q160 276 ${n(94 - 5 * b)} 262 L${n(86 - 6 * r)} 168 Z"></path>` +
      `<g transform="translate(160 136) scale(${(1 + 0.16 * r).toFixed(3)} ${(1 + 0.06 * r).toFixed(3)}) translate(-160 -136)">` +
      `<ellipse cx="135" cy="136" rx="22" ry="36" class="g-lung"></ellipse><ellipse cx="185" cy="136" rx="22" ry="36" class="g-lung"></ellipse></g>` +
      `<ellipse cx="160" cy="${n(222 + 2 * b)}" rx="${n(40 + 13 * b)}" ry="${n(24 + 6 * b)}" class="g-belly"></ellipse>` +
      `<path class="g-diaphragm" d="M100 ${n(182 + 4 * b)} Q160 ${n(146 + 34 * b)} 220 ${n(182 + 4 * b)}"></path>` +
      arrow(78, 56, 140, r, "#7964d9") + arrow(242, 264, 140, r, "#7964d9") +
      arrow(62, 84, 240, out, "#e07a5f") + arrow(258, 236, 240, out, "#e07a5f") +
      `<text class="g-label" x="262" y="124" text-anchor="middle" opacity="${n(0.35 + 0.65 * r)}">肋骨外擴</text>` +
      `<text class="g-label" x="58" y="124" text-anchor="middle" opacity="${n(0.35 + 0.65 * r)}">肋骨外擴</text>` +
      `<text class="g-label" x="160" y="140" text-anchor="middle">肺</text>` +
      `<text class="g-label" x="160" y="${n(227 + 2 * b)}" text-anchor="middle">腹部</text>` +
      `<text class="g-label g-label-strong" x="246" y="192" text-anchor="start">橫膈膜</text>` +
      `<line class="g-leader" x1="243" y1="188" x2="222" y2="${n(183 + 4 * b)}"></line>` +
      `<text class="g-label g-label-warm" x="160" y="292" text-anchor="middle" opacity="${out}">下腹往內收，托住氣</text>`
    );
  }

  /* ---------- 第二堂：喉嚨空間 ---------- */

  const THROAT_ZONES = [
    { max: 0.3, title: "擠住了", text: "軟顎垂下、喉頭往上頂，像吞口水吞到一半。這時唱高音會擠喉嚨，聲音又扁又緊。" },
    { max: 0.55, title: "平常說話的狀態", text: "空間不大不小。唱歌前先把後面的空間再打開一點。" },
    { max: 0.86, title: "剛剛好：呵欠的開頭", text: "軟顎抬起、喉頭自然下降，口腔後方像含著一顆小球。保持這個空間再發聲，高音不擠、音色變圓。" },
    { max: 2, title: "打太滿了", text: "呵欠打到底，舌根會往下壓，聲音反而悶在喉嚨裡。只要「快要打呵欠」的那一瞬間就夠了。" },
  ];
  const throatZone = (s) => THROAT_ZONES.find((zone) => s < zone.max);

  /** 左：張嘴正面看到的口腔。右：脖子裡喉頭的高低。 */
  function throatSvg(space) {
    const s = clamp01(space);
    const my = 150; // 嘴巴中心
    const mry = 46 + 30 * s;
    const backY = my - 8 - 8 * s;
    const backRy = 13 + 20 * s;
    const backRx = 20 + 16 * s;
    const archTop = my - 22 - 26 * s;
    const tongueRy = 19 - 9 * s; // 呵欠時舌頭放平
    const larynxY = 118 + 58 * s;
    const good = s >= 0.55 && s < 0.86;
    return (
      `<ellipse cx="112" cy="${my}" rx="72" ry="${n(mry)}" class="g-mouth"></ellipse>` +
      `<ellipse cx="112" cy="${n(backY)}" rx="${n(backRx)}" ry="${n(backRy)}" class="g-throat-hole"></ellipse>` +
      `<path class="g-palate" d="M${n(112 - 40 - 8 * s)} ${n(my)} Q112 ${n(2 * archTop - my)} ${n(112 + 40 + 8 * s)} ${n(my)}"></path>` +
      `<ellipse cx="112" cy="${n(backY - backRy + 6)}" rx="5" ry="${n(10 - 4 * s)}" class="g-uvula"></ellipse>` +
      `<ellipse cx="112" cy="${n(my + mry - tongueRy - 2)}" rx="${n(40 - 6 * s)}" ry="${n(tongueRy)}" class="g-tongue"></ellipse>` +
      `<ellipse cx="112" cy="${my}" rx="72" ry="${n(mry)}" class="g-lips"></ellipse>` +
      `<text class="g-label g-label-strong" x="112" y="${n(my - mry - 30)}" text-anchor="middle">軟顎${s > 0.5 ? "抬起 ↑" : ""}</text>` +
      `<text class="g-label" x="112" y="${n(my + mry + 24)}" text-anchor="middle">舌頭${s > 0.5 ? "放平" : ""}</text>` +
      `<text class="g-caption" x="112" y="286" text-anchor="middle">張開嘴看到的樣子</text>` +
      // 脖子
      `<rect x="236" y="62" width="48" height="186" rx="22" class="g-skin"></rect>` +
      `<line class="g-tick" x1="228" y1="118" x2="292" y2="118"></line>` +
      `<line class="g-tick" x1="228" y1="162" x2="292" y2="162"></line>` +
      `<rect x="244" y="${n(larynxY - 13)}" width="32" height="26" rx="9" class="g-larynx${good ? " is-good" : ""}"></rect>` +
      `<text class="g-label" x="226" y="121" text-anchor="end">高</text>` +
      `<text class="g-label" x="226" y="166" text-anchor="end">低</text>` +
      `<text class="g-label g-label-strong" x="260" y="${n(larynxY + 4)}" text-anchor="middle" fill="#fff">喉頭</text>` +
      `<text class="g-caption" x="260" y="286" text-anchor="middle">喉頭的高低</text>`
    );
  }

  /* ---------- 第三堂：聲帶 ---------- */

  const REGISTERS = [
    { max: 0.36, title: "胸聲", text: "聲帶短而厚，像放鬆的橡皮筋。震動感在胸口，和平常說話差不多。" },
    { max: 0.7, title: "混聲區（換聲區）", text: "聲帶開始拉長變薄，這裡最容易破音。音量放小一點，母音收窄（「啊」往「喔」靠），不要把胸聲的重量硬推上去。" },
    { max: 2, title: "頭聲", text: "聲帶長而薄，像拉開的橡皮筋。震動感移到臉和頭頂，聲音變輕是正常的。" },
  ];
  const CLOSURES = [
    { max: 0.34, title: "漏氣", text: "聲帶沒有靠攏，聲音虛虛的、很快就沒氣。用很輕的「ㄜ、ㄜ」短音，找回聲帶輕碰的感覺。" },
    { max: 0.67, title: "剛好", text: "聲帶輕輕靠攏，聲音清楚又不費力。這就是要記住的感覺。" },
    { max: 2, title: "擠壓", text: "靠得太緊，聲音變硬、喉嚨容易累。多放一點氣，用嘆氣的感覺開頭。" },
  ];
  const registerFor = (h) => REGISTERS.find((zone) => h < zone.max);
  const closureFor = (c) => CLOSURES.find((zone) => c < zone.max);

  /** 從上往下看的聲帶（示意）：pitch 越高越長越薄，closure 決定後端開合 */
  function foldsSvg(pitch, closure) {
    const h = clamp01(pitch);
    const c = clamp01(closure);
    const length = 84 + 96 * h;
    const pressed = clamp01((c - 0.67) / 0.33);
    const thick = 24 - 14 * h + 6 * pressed;
    const gap = 1 + 24 * clamp01(1 - c / 0.45);
    const top = 150 - length / 2;
    const bottom = 150 + length / 2;
    const color = pressed > 0 ? "#d9655a" : "#e58fa0";
    const fold = (side) =>
      `<line x1="${n(160 + side * (thick / 2 + 0.5))}" y1="${n(top)}" x2="${n(160 + side * (gap + thick / 2))}" y2="${n(bottom)}" stroke="${color}" stroke-width="${n(thick)}" stroke-linecap="round"></line>`;
    return (
      `<ellipse cx="160" cy="150" rx="80" ry="128" class="g-skin"></ellipse>` +
      `<path class="g-air" d="M${n(160.5)} ${n(top)} L${n(160 + gap)} ${n(bottom)} L${n(160 - gap)} ${n(bottom)} Z"></path>` +
      fold(-1) + fold(1) +
      `<text class="g-caption" x="160" y="16" text-anchor="middle">從上往下看的聲帶</text>` +
      `<text class="g-label" x="252" y="${n(top + 4)}" text-anchor="start">前</text>` +
      `<text class="g-label" x="252" y="${n(bottom + 4)}" text-anchor="start">後</text>` +
      `<line class="g-measure" x1="246" y1="${n(top)}" x2="246" y2="${n(bottom)}"></line>` +
      `<text class="g-label g-label-strong" x="252" y="154" text-anchor="start">${h < 0.36 ? "短・厚" : h < 0.7 ? "拉長中" : "長・薄"}</text>`
    );
  }

  const logic = {
    BREATH_PHASES, BREATH_CYCLE, BREATH_ROUNDS, breathState, breathSvg,
    throatZone, throatSvg, registerFor, closureFor, foldsSvg,
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = logic;
    return;
  }
  root.VocaGuide = logic;

  /* ---------- 畫面 ---------- */

  const tabs = Array.from(document.querySelectorAll("[data-guide-tab]"));
  if (!tabs.length) return;
  const $ = (selector) => document.querySelector(selector);

  // 分頁切換
  function selectTab(tab, focus) {
    tabs.forEach((item) => {
      const active = item === tab;
      item.setAttribute("aria-selected", String(active));
      item.tabIndex = active ? 0 : -1;
      document.getElementById(item.getAttribute("aria-controls")).hidden = !active;
    });
    if (focus) tab.focus();
    if (tab.dataset.guideTab !== "breath") stopBreath("按「跟著呼吸」，照著圖的節奏做 4 輪。");
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectTab(tab, false));
    tab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : -1;
      selectTab(tabs[(index + step + tabs.length) % tabs.length], true);
    });
  });
  // 其他區塊的連結可以直接打開指定的課（例如 href="#guide" data-guide-open="mix"）
  document.querySelectorAll("[data-guide-open]").forEach((link) => {
    link.addEventListener("click", () => {
      const tab = tabs.find((item) => item.dataset.guideTab === link.dataset.guideOpen);
      if (tab) selectTab(tab, false);
    });
  });

  // 第一堂：呼吸
  const breath = {
    svg: $("#guide-breath-svg"), button: $("#guide-breath-toggle"),
    phase: $("#guide-breath-phase"), count: $("#guide-breath-count"), text: $("#guide-breath-text"),
    running: false, startedAt: 0, lastKey: "",
  };

  function stopBreath(message) {
    breath.running = false;
    breath.lastKey = "";
    breath.button.textContent = "跟著呼吸";
    breath.phase.textContent = "準備";
    breath.count.textContent = "";
    breath.text.textContent = message;
    breath.svg.innerHTML = breathSvg(0, 0, "");
  }

  function breathFrame(now) {
    if (!breath.running) return;
    const state = breathState((now - breath.startedAt) / 1000);
    if (state.done) {
      stopBreath(`做完 ${BREATH_ROUNDS} 輪了。休息一下，正常呼吸；如果覺得頭暈就先坐下。`);
      return;
    }
    breath.svg.innerHTML = breathSvg(state.ribs, state.belly, state.phase.key);
    const key = `${state.round}-${state.phase.key}`;
    if (key !== breath.lastKey) {
      // 只在換階段時更新文字，螢幕閱讀器才不會一直重複唸
      breath.lastKey = key;
      breath.phase.textContent = `${state.phase.name}・第 ${state.round + 1}／${BREATH_ROUNDS} 輪`;
      breath.text.textContent = state.phase.text;
    }
    breath.count.textContent = String(state.remaining);
    root.requestAnimationFrame(breathFrame);
  }

  breath.button.addEventListener("click", () => {
    if (breath.running) {
      stopBreath("已停止。想再練的時候按「跟著呼吸」。");
      return;
    }
    breath.running = true;
    breath.startedAt = performance.now();
    breath.button.textContent = "停止";
    root.requestAnimationFrame(breathFrame);
  });

  // 第二堂：喉嚨空間
  const throat = { svg: $("#guide-throat-svg"), slider: $("#guide-throat-slider"), title: $("#guide-throat-title"), text: $("#guide-throat-text") };
  function updateThroat() {
    const s = Number(throat.slider.value) / 100;
    const zone = throatZone(s);
    throat.svg.innerHTML = throatSvg(s);
    throat.title.textContent = zone.title;
    throat.text.textContent = zone.text;
    throat.slider.setAttribute("aria-valuetext", zone.title);
  }
  throat.slider.addEventListener("input", updateThroat);

  // 第三堂：聲帶
  const folds = {
    svg: $("#guide-folds-svg"), pitch: $("#guide-pitch-slider"), closure: $("#guide-closure-slider"),
    pitchTitle: $("#guide-pitch-title"), pitchText: $("#guide-pitch-text"),
    closureTitle: $("#guide-closure-title"), closureText: $("#guide-closure-text"),
  };
  function updateFolds() {
    const h = Number(folds.pitch.value) / 100;
    const c = Number(folds.closure.value) / 100;
    const register = registerFor(h);
    const closure = closureFor(c);
    folds.svg.innerHTML = foldsSvg(h, c);
    folds.pitchTitle.textContent = register.title;
    folds.pitchText.textContent = register.text;
    folds.closureTitle.textContent = closure.title;
    folds.closureText.textContent = closure.text;
    folds.pitch.setAttribute("aria-valuetext", register.title);
    folds.closure.setAttribute("aria-valuetext", closure.title);
  }
  folds.pitch.addEventListener("input", updateFolds);
  folds.closure.addEventListener("input", updateFolds);

  stopBreath("按「跟著呼吸」，照著圖的節奏做 4 輪。");
  updateThroat();
  updateFolds();
})(typeof window !== "undefined" ? window : globalThis);
