/*
 * glide.js — 溜滑梯滑音遊戲
 *
 * 用麥克風偵測音高（pitch.js 的 YIN 演算法），讓小球隨著你的聲音
 * 沿著音高斜坡滑行。聲音只在瀏覽器內即時計算，不會錄下或上傳。
 */
(function (root) {
  "use strict";

  /* ---------- 斜坡與計分（純計算，不碰畫面） ---------- */

  // points: [進度 0~1, 比起始音高幾個半音]
  const SLOPES = {
    up: { label: "小上坡", seconds: 6, points: [[0, 0], [0.14, 0], [0.86, 5], [1, 5]] },
    hill: { label: "小山丘", seconds: 7, points: [[0, 0], [0.1, 0], [0.5, 7], [0.9, 0], [1, 0]] },
    big: { label: "八度大滑梯", seconds: 7, points: [[0, 0], [0.12, 0], [0.88, 12], [1, 12]] },
  };

  const TOLERANCE = 1.5; // 離斜坡中心幾個半音內算「在軌道上」
  const JUMP = 2.5; // 相鄰兩個瞬間差超過幾個半音算「斷層」
  const GAP_SECONDS = 0.25; // 中途沒聲音超過幾秒算「斷掉」

  /** 斜坡在進度 t (0~1) 時的目標音高（相對起始音的半音數） */
  function targetAt(slope, t) {
    const pts = slope.points;
    const x = Math.min(1, Math.max(0, t));
    for (let i = 1; i < pts.length; i += 1) {
      if (x <= pts[i][0]) {
        const [x0, y0] = pts[i - 1];
        const [x1, y1] = pts[i];
        const k = x1 === x0 ? 1 : (x - x0) / (x1 - x0);
        const eased = (1 - Math.cos(Math.PI * k)) / 2; // 平滑的 S 形
        return y0 + (y1 - y0) * eased;
      }
    }
    return pts[pts.length - 1][1];
  }

  function maxSemis(slope) {
    return Math.max(...slope.points.map((p) => p[1]));
  }

  /**
   * 計算一次滑行的成績。
   * @param {{t:number, semis:number|null}[]} samples semis = 相對起始音的半音數，沒聲音為 null
   */
  function scoreRun(samples, slope) {
    const total = samples.length;
    // spread = 偏差的起伏程度（半音）；reach = 穩穩滑到的最高位置（半音）
    const result = { accuracy: 0, smoothness: 0, voicedRatio: 0, meanDiff: 0, spread: 0, reach: 0, breaks: [] };
    if (!total) return result;

    let voiced = 0;
    let onTrack = 0;
    let diffSum = 0;
    let diffSquares = 0;
    let prev = null; // 上一個有聲音的取樣
    let lastBreakT = -1;

    const addBreak = (t, semis, kind) => {
      if (lastBreakT >= 0 && (t - lastBreakT) * slope.seconds < 0.4) return; // 同一次斷層不重複算
      result.breaks.push({ t, semis, kind });
      lastBreakT = t;
    };

    samples.forEach((s) => {
      if (s.semis === null) return;
      const diff = s.semis - targetAt(slope, s.t);
      voiced += 1;
      diffSum += diff;
      diffSquares += diff * diff;
      if (Math.abs(diff) <= TOLERANCE) {
        onTrack += 1;
        result.reach = Math.max(result.reach, targetAt(slope, s.t));
      }

      if (prev) {
        const silentFor = (s.t - prev.t) * slope.seconds;
        if (silentFor > GAP_SECONDS) addBreak(prev.t, prev.semis, "gap");
        else if (Math.abs(diff - prev.diff) > JUMP) addBreak(s.t, prev.semis, "jump");
      }
      prev = { t: s.t, semis: s.semis, diff };
    });

    result.voicedRatio = voiced / total;
    result.accuracy = Math.round((onTrack / total) * 100);
    result.meanDiff = voiced ? diffSum / voiced : 0;
    result.spread = voiced ? Math.sqrt(Math.max(0, diffSquares / voiced - result.meanDiff * result.meanDiff)) : 0;
    result.smoothness = Math.max(0, Math.min(100, Math.round(result.voicedRatio * 100 - result.breaks.length * 15)));
    return result;
  }

  /** 把成績轉成白話建議（內建規則，不需要 AI） */
  function adviceFor(result, slope, noteName) {
    if (result.voicedRatio < 0.3) {
      return "幾乎沒收到聲音。靠近麥克風一點，用「嗚—」持續發聲，小球才會跟著你走。";
    }
    const tips = [];
    if (result.breaks.length) {
      const where = noteName(result.breaks[0].semis);
      tips.push(
        `在 ${where} 附近聲音斷了 ${result.breaks.length} 次，這裡可能是你的換聲區。` +
          "下次把音量放小、嘴型維持「嗚」，像打呵欠一樣慢慢滑過去，不要用力推。"
      );
    } else if (result.voicedRatio < 0.75) {
      tips.push("中途聲音停了一段。出發前先吸飽氣，試著一口氣滑完整段斜坡。");
    }
    if (result.meanDiff < -1) {
      tips.push("整體比斜坡低，音還沒跟上去。想像聲音往頭頂後方送，而不是往前喊。");
    } else if (result.meanDiff > 1) {
      tips.push("整體比斜坡高，衝太快了。跟著小球的速度，慢慢往上就好。");
    }
    if (!tips.length) {
      return result.accuracy >= 80
        ? `很順！整段都貼著斜坡走。可以挑戰下一種斜坡，或再滑一次鞏固感覺。`
        : "聲音沒有斷，很好。再滑一次，試著讓小球更貼近斜坡中線。";
    }
    return tips.join(" ");
  }

  const logic = { SLOPES, TOLERANCE, targetAt, maxSemis, scoreRun, adviceFor };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = logic;
    return;
  }
  root.VocaGlide = logic;

  /* ---------- 畫面與麥克風 ---------- */

  const P = root.VocaPitch;
  const canvas = document.querySelector("#glide-canvas");
  if (!P || !canvas) return;

  const el = {
    start: document.querySelector("#glide-start"),
    demo: document.querySelector("#glide-demo"),
    recal: document.querySelector("#glide-recal"),
    stop: document.querySelector("#glide-stop"),
    status: document.querySelector("#glide-status"),
    note: document.querySelector("#glide-note"),
    message: document.querySelector("#glide-message"),
    scores: document.querySelector("#glide-scores"),
    accuracy: document.querySelector("#glide-accuracy"),
    smoothness: document.querySelector("#glide-smoothness"),
    slopes: document.querySelectorAll('input[name="glide-slope"]'),
  };
  const ctx = canvas.getContext("2d");
  const DEFAULT_BASE = 57; // 還沒校正時示範用的起始音（A3）
  const CALIBRATE_SECONDS = 1;

  const state = {
    mode: "idle", // idle | calibrating | ready | running | result | demo
    slopeKey: "up",
    base: null, // 起始音（MIDI 音高數字）
    micOn: false,
    armed: false, // 先安靜一下才會「準備出發」，避免校正完直接衝出去
    quietSince: 0,
    voicedStreak: 0,
    calibration: [],
    calibratedFor: 0,
    runStart: 0,
    samples: [],
    result: null,
    live: null, // 目前的音高（MIDI），沒聲音為 null
    recent: [],
    ballSemis: 0,
    demoStart: 0,
    modeBeforeDemo: "idle",
    lastFrame: 0,
  };

  let audioCtx = null;
  let stream = null;
  let analyser = null;
  let buffer = null;
  let demoNodes = null;

  const slope = () => SLOPES[state.slopeKey];
  const baseMidi = () => (state.base === null ? DEFAULT_BASE : state.base);
  const nameOf = (semis) => P.midiToName(baseMidi() + semis);

  function setMessage(text) {
    el.message.textContent = text;
  }

  function setMode(mode) {
    state.mode = mode;
    const labels = {
      idle: state.micOn ? "開始滑行" : "開啟麥克風開始",
      calibrating: "正在找你的起始音…",
      ready: "發出聲音就出發",
      running: "滑行中…",
      result: "再滑一次",
      demo: "示範播放中…",
    };
    el.start.textContent = labels[mode];
    el.start.disabled = ["calibrating", "ready", "running", "demo"].includes(mode);
    el.demo.disabled = ["calibrating", "running", "demo"].includes(mode);
    el.slopes.forEach((input) => { input.disabled = ["calibrating", "running", "demo"].includes(mode); });
    el.recal.hidden = !(state.micOn && state.base !== null) || mode === "calibrating";
    el.recal.disabled = ["running", "demo"].includes(mode);
    el.stop.hidden = !state.micOn;
    el.status.textContent = !state.micOn ? "麥克風未開啟" : mode === "demo" ? "示範中" : "聆聽中";
    el.status.classList.toggle("is-live", state.micOn);
    el.scores.hidden = mode !== "result";
  }

  /* ----- 麥克風 ----- */

  function ensureAudioContext() {
    const Ctor = root.AudioContext || root.webkitAudioContext;
    if (!Ctor) throw new Error("no-audio-context");
    if (!audioCtx) audioCtx = new Ctor();
    return audioCtx.resume().then(() => audioCtx);
  }

  async function startMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("no-media-devices");
    }
    stream = await navigator.mediaDevices.getUserMedia({
      // 關掉降噪與自動音量，否則持續的長音會被當成雜訊壓掉
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    await ensureAudioContext();
    const source = audioCtx.createMediaStreamSource(stream);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = audioCtx.sampleRate > 50000 ? 4096 : 2048;
    source.connect(analyser); // 不接到喇叭，所以不會聽到自己的回音
    buffer = new Float32Array(analyser.fftSize);
    state.micOn = true;
  }

  function stopMic() {
    if (stream) stream.getTracks().forEach((track) => track.stop());
    stream = null;
    analyser = null;
    state.micOn = false;
    state.live = null;
    state.recent = [];
  }

  function micErrorMessage(error) {
    if (error && (error.name === "NotAllowedError" || error.name === "SecurityError")) {
      return "麥克風沒有被允許。請在網址列左邊的鎖頭圖示允許麥克風，再按一次開始。";
    }
    if (error && error.name === "NotFoundError") return "找不到麥克風。請接上麥克風或耳機後再試一次。";
    if (error && error.message === "no-media-devices") {
      return "這個頁面目前無法使用麥克風。請用 https:// 或 localhost 開啟（直接雙擊 HTML 檔可能會被瀏覽器擋下）。";
    }
    return "無法啟用麥克風，請確認瀏覽器權限後再試一次。";
  }

  function readPitch() {
    if (!analyser) return null;
    analyser.getFloatTimeDomainData(buffer);
    const found = P.detectPitch(buffer, audioCtx.sampleRate);
    if (!found) {
      state.recent = [];
      return null;
    }
    // 取最近三次的中位數，濾掉偶發的誤判
    state.recent.push(P.hzToMidi(found.hz));
    if (state.recent.length > 3) state.recent.shift();
    return P.median(state.recent);
  }

  /* ----- 流程 ----- */

  function beginCalibration() {
    state.calibration = [];
    state.calibratedFor = 0;
    state.result = null;
    setMode("calibrating");
    setMessage("先用說話般舒服的音高，哼一個長長的「嗚—」，大約一秒。");
  }

  function beginReady(text) {
    state.armed = false;
    state.quietSince = 0;
    state.voicedStreak = 0;
    state.samples = [];
    state.result = null;
    state.ballSemis = targetAt(slope(), 0);
    setMode("ready");
    setMessage(text);
  }

  function readyText() {
    const s = slope();
    const top = maxSemis(s);
    return `從 ${nameOf(0)} 出發，用「嗚—」跟著小球滑到 ${nameOf(top)}${state.slopeKey === "hill" ? " 再滑回來" : ""}。吸一口氣，發出聲音就出發。`;
  }

  function finishRun() {
    const result = scoreRun(state.samples, slope());
    state.result = result;
    el.accuracy.textContent = `${result.accuracy}%`;
    el.smoothness.textContent = `${result.smoothness}%`;
    setMode("result");
    setMessage(adviceFor(result, slope(), nameOf));
    // 給之後的雷達圖、徽章功能使用
    document.dispatchEvent(new CustomEvent("voca:glide-result", {
      detail: { slope: state.slopeKey, baseMidi: state.base, ...result },
    }));
  }

  function update(now, dt) {
    if (state.mode === "demo") {
      const t = (now - state.demoStart) / (slope().seconds * 1000);
      if (t >= 1) endDemo();
      else state.ballSemis = targetAt(slope(), t);
      return;
    }
    if (!state.micOn) return;

    state.live = readPitch();
    const voiced = state.live !== null;
    el.note.textContent = voiced
      ? `${P.midiToName(state.live)} · ${Math.round(P.midiToHz(state.live))} Hz`
      : "—";

    if (state.mode === "calibrating") {
      if (voiced) {
        state.calibration.push(state.live);
        state.calibratedFor += dt;
      }
      if (state.calibratedFor >= CALIBRATE_SECONDS) {
        state.base = Math.round(P.median(state.calibration));
        beginReady(`找到了，你的起始音是 ${nameOf(0)}。${readyText()}`);
      }
      return;
    }

    const semis = voiced ? state.live - state.base : null;

    if (state.mode === "ready") {
      if (voiced) {
        state.quietSince = 0;
        state.voicedStreak += 1;
        state.ballSemis += (semis - state.ballSemis) * 0.35;
        if (state.armed && state.voicedStreak >= 3) {
          state.runStart = now;
          state.samples = [];
          setMode("running");
          setMessage("保持聲音不中斷，跟著斜坡慢慢滑。");
        }
      } else {
        state.voicedStreak = 0;
        if (!state.quietSince) state.quietSince = now;
        if (now - state.quietSince > 250) state.armed = true;
        state.ballSemis += (targetAt(slope(), 0) - state.ballSemis) * 0.15;
      }
      return;
    }

    if (state.mode === "running") {
      const t = (now - state.runStart) / (slope().seconds * 1000);
      if (t >= 1) {
        finishRun();
        return;
      }
      state.samples.push({ t, semis });
      if (voiced) state.ballSemis += (semis - state.ballSemis) * 0.5;
    }
  }

  /* ----- 示範音 ----- */

  async function playDemo() {
    try {
      await ensureAudioContext();
    } catch (error) {
      setMessage("這個瀏覽器無法播放示範音。");
      return;
    }
    const s = slope();
    const start = audioCtx.currentTime + 0.05;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "triangle";
    const steps = 80;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      osc.frequency.setValueAtTime(P.midiToHz(baseMidi() + targetAt(s, t)), start + t * s.seconds);
    }
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.16, start + 0.08);
    gain.gain.setValueAtTime(0.16, start + s.seconds - 0.15);
    gain.gain.linearRampToValueAtTime(0, start + s.seconds);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(start);
    osc.stop(start + s.seconds + 0.05);
    demoNodes = { osc, gain };

    state.modeBeforeDemo = state.mode;
    state.demoStart = performance.now() + 50;
    state.result = null;
    setMode("demo");
    setMessage(`示範：從 ${nameOf(0)} 滑到 ${nameOf(maxSemis(s))}。聽聽看音高怎麼連續地變化，中間沒有「階梯」。`);
  }

  function endDemo() {
    if (demoNodes) {
      try { demoNodes.osc.stop(); } catch (error) { /* 已經停了 */ }
      demoNodes = null;
    }
    if (state.micOn && state.base !== null) beginReady(readyText());
    else {
      state.ballSemis = 0;
      setMode("idle");
      setMessage("換你了：按「開啟麥克風開始」，用聲音讓小球滑過斜坡。");
    }
  }

  /* ----- 繪圖 ----- */

  const COLORS = {
    band: "#e5e0fa",
    line: "#8b75e3",
    grid: "#eae6f3",
    label: "#a49fac",
    good: "#8fb53a",
    off: "#ed8a72",
    ball: "#ed8a72",
    idleBall: "#c9c3d6",
  };

  function draw() {
    const dpr = root.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const s = slope();
    const top = maxSemis(s);
    const lo = -4;
    const hi = top + 4;
    const padX = 62; // 左邊留空間給音名標籤，避免被斜坡色帶蓋住
    const X = (t) => padX + t * (w - padX - 16);
    const Y = (semis) => 10 + ((hi - semis) / (hi - lo)) * (h - 20);
    const semiPx = (h - 20) / (hi - lo);

    // 起始音與目標音的參考線
    ctx.font = '10px "DM Sans", "Noto Sans TC", sans-serif';
    ctx.textBaseline = "middle";
    [[0, "起始"], [top, "目標"]].forEach(([semis, fallback]) => {
      ctx.strokeStyle = COLORS.grid;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX - 6, Y(semis));
      ctx.lineTo(w, Y(semis));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = COLORS.label;
      ctx.fillText(state.base === null ? fallback : nameOf(semis), 6, Y(semis));
    });

    // 斜坡（寬的淺色帶 = 容許範圍，細線 = 中心）
    const path = new Path2D();
    for (let i = 0; i <= 120; i += 1) {
      const t = i / 120;
      if (i === 0) path.moveTo(X(t), Y(targetAt(s, t)));
      else path.lineTo(X(t), Y(targetAt(s, t)));
    }
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = COLORS.band;
    ctx.lineWidth = TOLERANCE * 2 * semiPx;
    ctx.stroke(path);
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 3;
    ctx.stroke(path);

    // 你的聲音軌跡
    const clampSemis = (v) => Math.min(hi - 0.5, Math.max(lo + 0.5, v));
    let prev = null;
    ctx.lineWidth = 3;
    state.samples.forEach((sample) => {
      if (sample.semis === null) { prev = null; return; }
      const good = Math.abs(sample.semis - targetAt(s, sample.t)) <= TOLERANCE;
      const point = { x: X(sample.t), y: Y(clampSemis(sample.semis)) };
      if (prev) {
        ctx.strokeStyle = good ? COLORS.good : COLORS.off;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(point.x, point.y);
        ctx.stroke();
      }
      prev = point;
    });

    // 斷層位置
    if (state.result) {
      ctx.strokeStyle = COLORS.off;
      ctx.lineWidth = 2;
      state.result.breaks.forEach((b) => {
        const x = X(b.t);
        const y = Y(clampSemis(b.semis));
        ctx.beginPath();
        ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5);
        ctx.moveTo(x + 5, y - 5); ctx.lineTo(x - 5, y + 5);
        ctx.stroke();
      });
    }

    // 小球
    if (state.mode !== "result") {
      let t = 0;
      if (state.mode === "running") t = (performance.now() - state.runStart) / (s.seconds * 1000);
      if (state.mode === "demo") t = Math.max(0, (performance.now() - state.demoStart) / (s.seconds * 1000));
      const silent = state.micOn && state.live === null && state.mode !== "demo";
      ctx.fillStyle = silent || state.mode === "idle" ? COLORS.idleBall : COLORS.ball;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(X(Math.min(1, t)), Y(clampSemis(state.ballSemis)), 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  function frame(now) {
    const dt = state.lastFrame ? Math.min(0.1, (now - state.lastFrame) / 1000) : 0;
    state.lastFrame = now;
    update(now, dt);
    draw();
    root.requestAnimationFrame(frame);
  }

  /* ----- 按鈕 ----- */

  el.start.addEventListener("click", async () => {
    if (!state.micOn) {
      el.start.disabled = true;
      setMessage("正在請求麥克風權限…");
      try {
        await startMic();
      } catch (error) {
        stopMic();
        setMode("idle");
        setMessage(micErrorMessage(error));
        return;
      }
    }
    if (state.base === null) beginCalibration();
    else beginReady(readyText());
  });

  el.demo.addEventListener("click", playDemo);
  el.recal.addEventListener("click", beginCalibration);

  el.stop.addEventListener("click", () => {
    stopMic();
    state.samples = [];
    state.result = null;
    state.ballSemis = 0;
    el.note.textContent = "—";
    setMode("idle");
    setMessage("麥克風已關閉。想再練的時候，按「開啟麥克風開始」就可以。");
  });

  el.slopes.forEach((input) => {
    input.addEventListener("change", () => {
      if (!input.checked) return;
      state.slopeKey = input.value;
      state.samples = [];
      state.result = null;
      state.ballSemis = 0;
      if (state.micOn && state.base !== null) beginReady(readyText());
      else setMode("idle");
    });
  });

  // 離開頁面時關掉麥克風
  root.addEventListener("pagehide", stopMic);

  setMode("idle");
  root.requestAnimationFrame(frame);
})(typeof window !== "undefined" ? window : globalThis);
