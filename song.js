/*
 * song.js — 歌曲音域對照、Key 推薦與逐句跟唱
 *
 * 1. 上傳歌曲音檔 → 量出這首歌的音高曲線、音域，並依停頓切成一句一句
 * 2. 用麥克風量使用者的舒適音域
 * 3. 比較兩者，推薦升降幾個 key
 * 4. 逐句跟唱：把使用者的音高曲線疊在原唱曲線上比對
 *
 * 全部在瀏覽器內計算，音檔不會上傳。只看得到音高：有伴奏的歌會不準，
 * 也分辨不出轉音技巧或共鳴位置。
 */
(function (root) {
  "use strict";

  const HOP = 0.02; // 每 20 毫秒一個音高（和 diagnose.js 的 trackPitch 一致）
  const TOLERANCE = 1; // 跟唱時差幾個半音內算唱對

  const median = (values) => {
    const sorted = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };

  /** 用前後各兩格的中位數濾掉偶發誤判；孤立的單格聲音也丟掉 */
  function smooth(track) {
    return track.map((value, i) => {
      if (value === null) return null;
      const near = [];
      for (let j = i - 2; j <= i + 2; j += 1) if (track[j] !== null && track[j] !== undefined) near.push(track[j]);
      return near.length >= 3 ? median(near) : null;
    });
  }

  /** 音域：取第 5～95 百分位，避免被偶發的極端值拉開 */
  function rangeOf(track) {
    const voiced = track.filter((v) => v !== null).sort((a, b) => a - b);
    if (voiced.length < 50) return null; // 不到 1 秒的聲音
    return {
      low: Math.round(voiced[Math.floor(voiced.length * 0.05)]),
      high: Math.round(voiced[Math.floor(voiced.length * 0.95)]),
    };
  }

  /** 依停頓把歌切成一句一句。回傳 [{start, end}]（單位：格） */
  function splitPhrases(track) {
    const GAP = 15; // 停 0.3 秒以上算換句
    const MIN = 50; // 至少 1 秒
    const MAX = 400; // 最長 8 秒，太長就切開
    const phrases = [];
    let start = -1;
    let last = -1;
    const close = () => {
      if (start >= 0 && last - start + 1 >= MIN) phrases.push({ start, end: last + 1 });
      start = -1;
    };
    track.forEach((value, i) => {
      if (value === null) {
        if (start >= 0 && i - last > GAP) close();
        return;
      }
      if (start >= 0 && i - start >= MAX) close();
      if (start < 0) start = i;
      last = i;
    });
    close();
    // 聲音太零碎的片段（多半是伴奏）不要
    return phrases.filter((p) => {
      let voiced = 0;
      for (let i = p.start; i < p.end; i += 1) if (track[i] !== null) voiced += 1;
      return voiced / (p.end - p.start) >= 0.6;
    });
  }

  /**
   * 推薦 key：要升降幾個半音，這首歌才會落在使用者的舒適音域裡。
   * 回傳 { shift, fits, alt }：shift 為正 = 升 key；alt 是差一個八度的另一種唱法。
   */
  function recommendKey(song, user) {
    const lowest = user.low - song.low; // 至少要移這麼多，最低音才唱得到
    const highest = user.high - song.high; // 最多只能移這麼多，最高音才唱得到
    let shift;
    let fits = true;
    if (lowest <= highest) {
      shift = Math.max(lowest, Math.min(highest, 0)); // 在可行範圍內選最接近原 key 的
    } else {
      fits = false; // 這首歌的音域比使用者的寬：優先顧高音，並盡量置中
      shift = Math.round((lowest + highest) / 2);
    }
    // 差距很大時（例如男生唱女生的歌），提供「差一個八度」的等價選擇
    const alt = Math.abs(shift) > 6 ? shift - Math.sign(shift) * 12 : null;
    return { shift, fits, alt, overLow: Math.max(0, user.low - (song.low + shift)), overHigh: Math.max(0, song.high + shift - user.high) };
  }

  const keyText = (shift) => (shift === 0 ? "原 key" : `${shift > 0 ? "升" : "降"} ${Math.abs(shift)} 個 key`);

  /**
   * 比對一句跟唱。
   * @param {(number|null)[]} target 原唱這一句的音高
   * @param {(number|null)[]} user 使用者唱的音高（同樣每 20 毫秒一格）
   * @param {number} shift 選定的 key（半音）
   */
  function comparePhrase(target, user, shift) {
    const targetVoiced = target.filter((v) => v !== null);
    const result = { score: 0, coverage: 0, meanDiff: 0, octave: 0, offset: 0, firstHalf: 0, secondHalf: 0, highPart: null, empty: true };
    if (!targetVoiced.length || user.filter((v) => v !== null).length < 15) return result;
    result.empty = false;

    // 使用者可能高或低一個八度唱，先找出最接近的八度
    const octave = Math.round((median(user.filter((v) => v !== null)) - (median(targetVoiced) + shift)) / 12) * 12;
    const goal = target.map((v) => (v === null ? null : v + shift + octave));
    const highLine = goal.filter((v) => v !== null).sort((a, b) => a - b)[Math.floor(targetVoiced.length * 0.67)];

    // 起唱的時間不會剛好對齊，前後 0.24 秒內找最吻合的位置（偏移越多扣越多，避免靠平移湊分數）
    let best = null;
    for (let offset = -12; offset <= 12; offset += 1) {
      const stat = { hits: 0, both: 0, diff: 0, h1: 0, n1: 0, h2: 0, n2: 0, hh: 0, nh: 0 };
      goal.forEach((g, i) => {
        if (g === null) return;
        const u = user[i + offset];
        const first = i < goal.length / 2;
        const high = g >= highLine;
        if (first) stat.n1 += 1; else stat.n2 += 1;
        if (high) stat.nh += 1;
        if (u === null || u === undefined) return;
        stat.both += 1;
        stat.diff += u - g;
        if (Math.abs(u - g) <= TOLERANCE) {
          stat.hits += 1;
          if (first) stat.h1 += 1; else stat.h2 += 1;
          if (high) stat.hh += 1;
        }
      });
      const value = stat.hits - Math.abs(offset) * 0.75;
      if (!best || value > best.value) best = { offset, stat, value };
    }
    const s = best.stat;
    const total = targetVoiced.length;
    result.score = Math.round((s.hits / total) * 100);
    result.coverage = s.both / total;
    result.meanDiff = s.both ? s.diff / s.both : 0;
    result.octave = octave;
    result.offset = best.offset;
    result.firstHalf = s.n1 ? s.h1 / s.n1 : 0;
    result.secondHalf = s.n2 ? s.h2 / s.n2 : 0;
    result.highPart = s.nh >= 10 ? s.hh / s.nh : null;
    return result;
  }

  /** 跟唱成績 → 白話建議 */
  function followAdvice(r) {
    if (r.empty) return "幾乎沒收到聲音。靠近麥克風，按下「換我唱」後直接開口。";
    const tips = [];
    if (r.coverage < 0.6) tips.push("有一大段沒有唱到，可能是太晚進或提早結束。先多聽幾次原唱，記住這句有多長。");
    if (r.meanDiff <= -0.6) tips.push("整體偏低。先聽「旋律」把音記在耳朵裡，起音時想得比你以為的再高一點。");
    else if (r.meanDiff >= 0.6) tips.push("整體偏高。放鬆一點，不要用衝的。");
    if (r.highPart !== null && r.highPart < 0.5 && r.score >= 30) tips.push("這句的高音部分沒有跟上。可以試著再降一個 key，或先用「嗚」把這句的旋律滑過一次。");
    else if (r.secondHalf + 0.25 < r.firstHalf) tips.push("後半句掉了，常見的原因是氣不夠。開頭少用一點氣，留給句尾。");
    else if (r.firstHalf + 0.25 < r.secondHalf) tips.push("開頭的音沒抓到，後面有追上來。起唱前先在心裡哼出第一個音。");
    if (tips.length) return tips.join(" ");
    if (r.score >= 80) return "這句很貼近原唱的旋律。可以換下一句了。";
    if (r.score >= 55) return "大致跟上了。看看圖上橘色的地方，那幾個音再對一次。";
    return "和原唱的旋律差得比較多。先按「聽旋律」多聽幾次，用哼的跟，哼準了再唱歌詞。";
  }

  const logic = { HOP, smooth, rangeOf, splitPhrases, recommendKey, keyText, comparePhrase, followAdvice };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = logic;
    return;
  }
  root.VocaSong = logic;

  /* ---------- 畫面 ---------- */

  const P = root.VocaPitch;
  const D = root.VocaDiagnose;
  const $ = (selector) => document.querySelector(selector);
  const el = {
    file: $("#song-file"), fileName: $("#song-file-name"), songStatus: $("#song-status"),
    measure: $("#range-measure"), rangeStatus: $("#range-status"),
    keyResult: $("#key-result"),
    phraseList: $("#phrase-list"), canvas: $("#follow-canvas"),
    original: $("#follow-original"), melody: $("#follow-melody"), sing: $("#follow-sing"),
    keyDown: $("#follow-key-down"), keyUp: $("#follow-key-up"), keyLabel: $("#follow-key-label"),
    message: $("#follow-message"), score: $("#follow-score"),
  };
  if (!P || !D || !el.file) return;

  const RANGE_KEY = "voca.range.v1";
  const MEASURE_SECONDS = 10;
  const state = {
    buffer: null, track: null, songRange: null, phrases: [],
    userRange: null, shift: 0, current: -1, attempts: {},
    busy: false, audioCtx: null, playing: null,
  };
  const name = (midi) => P.midiToName(midi);
  const clock = (frames) => {
    const sec = Math.floor(frames * HOP);
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  };

  try {
    const saved = JSON.parse(root.localStorage.getItem(RANGE_KEY) || "null");
    if (saved && typeof saved.low === "number" && typeof saved.high === "number") state.userRange = saved;
  } catch (error) { /* 沒有紀錄 */ }

  async function audio() {
    const Ctor = root.AudioContext || root.webkitAudioContext;
    if (!state.audioCtx) state.audioCtx = new Ctor();
    await state.audioCtx.resume();
    return state.audioCtx;
  }

  function stopPlayback() {
    if (state.playing) {
      try { state.playing.stop(); } catch (error) { /* 已經停了 */ }
      state.playing = null;
    }
  }

  /** 開麥克風，回傳 { read(): 目前音高或 null, stop() } */
  async function openMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("no-media-devices");
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    const ctx = await audio();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = ctx.sampleRate > 50000 ? 4096 : 2048;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const data = new Float32Array(analyser.fftSize);
    return {
      read() {
        analyser.getFloatTimeDomainData(data);
        const found = P.detectPitch(data, ctx.sampleRate);
        return found ? P.hzToMidi(found.hz) : null;
      },
      stop() { stream.getTracks().forEach((t) => t.stop()); },
    };
  }

  const micError = (error) =>
    error && error.message === "no-media-devices"
      ? "這個頁面無法使用麥克風（需要用 https:// 或 localhost 開啟）。"
      : error && error.name === "NotFoundError"
        ? "找不到麥克風。"
        : "麥克風沒有被允許。請在網址列左邊允許麥克風後再試一次。";

  /** 用麥克風收 seconds 秒，回傳每 20 毫秒一格的音高。waitForVoice：等到出聲才開始計時 */
  function capture(mic, seconds, waitForVoice, onTick) {
    return new Promise((resolve) => {
      const frames = Math.round(seconds / HOP);
      const track = new Array(frames).fill(null);
      const began = performance.now();
      let startedAt = waitForVoice ? 0 : began;
      let streak = 0;
      const step = (now) => {
        const pitch = mic.read();
        if (!startedAt) {
          streak = pitch === null ? 0 : streak + 1;
          if (streak >= 3) startedAt = now - 60;
          else if (now - began > 6000) { resolve(null); return; } // 等太久都沒出聲
          else { root.requestAnimationFrame(step); return; }
        }
        const elapsed = (now - startedAt) / 1000;
        const index = Math.floor(elapsed / HOP);
        if (index >= frames) { resolve(track); return; }
        // 畫面更新比 20 毫秒慢時，把中間的格子一起填上
        for (let i = index; i >= 0 && track[i] === null && index - i < 3; i -= 1) track[i] = pitch;
        if (pitch === null) track[index] = null;
        if (onTick) onTick(elapsed, pitch, track);
        root.requestAnimationFrame(step);
      };
      root.requestAnimationFrame(step);
    });
  }

  /* ----- 1. 歌曲 ----- */

  el.file.addEventListener("change", async () => {
    const file = el.file.files && el.file.files[0];
    if (!file || state.busy) return;
    if (file.size > 40 * 1024 * 1024) {
      el.songStatus.textContent = "檔案太大了（上限 40 MB）。請剪一小段再上傳。";
      return;
    }
    state.busy = true;
    stopPlayback();
    el.fileName.textContent = file.name;
    el.songStatus.textContent = "正在分析音高…";
    try {
      const ctx = await audio();
      const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
      const samples = new Float32Array(decoded.length);
      for (let ch = 0; ch < decoded.numberOfChannels; ch += 1) {
        const data = decoded.getChannelData(ch);
        for (let i = 0; i < data.length; i += 1) samples[i] += data[i] / decoded.numberOfChannels;
      }
      const raw = await D.trackPitch(samples, decoded.sampleRate, P, (ratio) => {
        el.songStatus.textContent = `正在分析音高… ${Math.round(ratio * 100)}%`;
      });
      const track = smooth(raw);
      const songRange = rangeOf(track);
      const phrases = splitPhrases(track).slice(0, 16);
      if (!songRange || !phrases.length) {
        el.songStatus.textContent = "這個檔案裡找不到清楚的歌聲。請換成清唱或人聲明顯的片段，或先做人聲分離（見下方說明）。";
      } else {
        Object.assign(state, { buffer: decoded, track, songRange, phrases, current: -1, attempts: {} });
        el.songStatus.textContent = `分析完成：找到 ${phrases.length} 句${decoded.duration > 90 ? "（只分析前 90 秒）" : ""}。到下面的逐句跟唱按「聽旋律」，確認和原唱是同一段旋律。`;
        state.shift = state.userRange ? recommendKey(songRange, state.userRange).shift : 0;
        renderKey();
        renderPhrases();
        selectPhrase(0);
      }
    } catch (error) {
      el.songStatus.textContent = "這個檔案無法讀取。請換成 mp3、wav 或 m4a。";
    }
    state.busy = false;
    setFollowEnabled();
  });

  /* ----- 2. 舒適音域 ----- */

  el.measure.addEventListener("click", async () => {
    if (state.busy) return;
    let mic;
    try {
      mic = await openMic();
    } catch (error) {
      el.rangeStatus.textContent = micError(error);
      return;
    }
    state.busy = true;
    stopPlayback();
    el.measure.disabled = true;
    const track = await capture(mic, MEASURE_SECONDS, false, (elapsed, pitch) => {
      el.rangeStatus.textContent = `聆聽中… 剩 ${Math.ceil(MEASURE_SECONDS - elapsed)} 秒。用「啊—」從舒服的最低音慢慢滑到舒服的最高音，不要硬撐。${pitch === null ? "" : `（現在：${name(pitch)}）`}`;
    });
    mic.stop();
    el.measure.disabled = false;
    state.busy = false;
    const range = rangeOf(smooth(track));
    if (!range || range.high - range.low < 3) {
      el.rangeStatus.textContent = "收到的聲音太少或音高幾乎沒有變化。請再試一次，從低音慢慢滑到高音。";
      return;
    }
    state.userRange = range;
    try { root.localStorage.setItem(RANGE_KEY, JSON.stringify(range)); } catch (error) { /* 存不了就只留在這次 */ }
    if (state.songRange) state.shift = recommendKey(state.songRange, range).shift;
    renderKey();
    drawPhrase();
  });

  /* ----- 3. Key 推薦 ----- */

  function bar(range, min, max, cls, label) {
    const left = ((range.low - min) / (max - min)) * 100;
    const width = Math.max(2, ((range.high - range.low) / (max - min)) * 100);
    return `<div class="key-row"><span>${label}</span><div class="key-track"><i class="${cls}" style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%"></i></div><b>${name(range.low)}～${name(range.high)}</b></div>`;
  }

  function renderKey() {
    el.rangeStatus.textContent = state.userRange
      ? `你的舒適音域：${name(state.userRange.low)} ～ ${name(state.userRange.high)}（已記在這台裝置上，可以重新測量）`
      : "還沒有測量。按下按鈕後有 10 秒，用「啊—」從低滑到高。";
    el.measure.textContent = state.userRange ? "重新測量" : "測量我的音域";
    el.keyLabel.textContent = keyText(state.shift);

    const song = state.songRange;
    const user = state.userRange;
    if (!song || !user) {
      el.keyResult.innerHTML = `<p class="key-empty">${!song && !user ? "上傳歌曲並測量你的音域後，這裡會顯示兩者的對照和建議的 key。" : !song ? "已經有你的音域了。再上傳一首歌就能對照。" : `這首歌的音域是 ${name(song.low)} ～ ${name(song.high)}。再測量你的音域就能推薦 key。`}</p>`;
      return;
    }
    const rec = recommendKey(song, user);
    const moved = { low: song.low + rec.shift, high: song.high + rec.shift };
    const min = Math.min(song.low, user.low, moved.low) - 2;
    const max = Math.max(song.high, user.high, moved.high) + 2;
    let note;
    if (rec.fits) {
      note = rec.shift === 0
        ? "這首歌的音域落在你的舒適範圍內，用原 key 唱就可以。"
        : `${rec.shift > 0 ? "升" : "降"} key 之後，整首歌都會落在你的舒適音域裡。在 KTV 就是按 ${Math.abs(rec.shift)} 次「${rec.shift > 0 ? "升" : "降"} key」。`;
    } else {
      const parts = [];
      if (rec.overHigh) parts.push(`最高音還是會超出 ${rec.overHigh} 個半音`);
      if (rec.overLow) parts.push(`最低音會低於你的範圍 ${rec.overLow} 個半音`);
      note = `這首歌的音域比你目前的舒適音域寬，沒有完全合適的 key。這是折衷的選擇：${parts.join("、")}。超出的地方可以輕輕帶過，或換一首音域窄一點的歌。`;
    }
    if (rec.alt !== null) note += ` 這個差距接近一個八度，也可以改成「${keyText(rec.alt)}」，${rec.shift < 0 ? "低" : "高"}一個八度唱，聽起來是同一個調。`;
    el.keyResult.innerHTML =
      `<p class="key-big"><small>建議</small>${keyText(rec.shift)}</p>` +
      bar(user, min, max, "is-user", "你的舒適音域") +
      bar(song, min, max, "is-song", "這首歌（原 key）") +
      (rec.shift ? bar(moved, min, max, "is-moved", `${keyText(rec.shift)}後`) : "") +
      `<p class="key-note">${note}</p>` +
      `<p class="key-fine">音域取歌曲中大部分的音，偶爾出現的極端高低音不計入。有伴奏的音檔可能不準。</p>`;
  }

  /* ----- 4. 逐句跟唱 ----- */

  function renderPhrases() {
    el.phraseList.innerHTML = state.phrases.map((p, i) => {
      const attempt = state.attempts[i];
      return `<button type="button" class="phrase-chip${i === state.current ? " is-current" : ""}" data-phrase-index="${i}" aria-pressed="${i === state.current}">第 ${i + 1} 句<small>${clock(p.start)}${attempt ? ` · ${attempt.result.score} 分` : ""}</small></button>`;
    }).join("");
  }

  function setFollowEnabled() {
    const ready = state.current >= 0;
    [el.original, el.melody, el.sing, el.keyDown, el.keyUp].forEach((button) => { button.disabled = !ready || state.busy; });
  }

  function selectPhrase(index) {
    stopPlayback();
    state.current = index;
    renderPhrases();
    setFollowEnabled();
    const attempt = state.attempts[index];
    el.score.textContent = attempt ? `${attempt.result.score} 分` : "";
    el.message.textContent = attempt
      ? followAdvice(attempt.result)
      : "先按「聽原唱」和「聽旋律」，熟了再按「換我唱」。出聲的瞬間開始計時。";
    drawPhrase();
  }

  el.phraseList.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-phrase-index]");
    if (chip && !state.busy) selectPhrase(Number(chip.dataset.phraseIndex));
  });

  const currentTarget = () => {
    const p = state.phrases[state.current];
    return p ? state.track.slice(p.start, p.end) : [];
  };

  function drawPhrase(liveTrack) {
    const canvas = el.canvas;
    const ctx = canvas.getContext("2d");
    const dpr = root.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (state.current < 0) return;

    const attempt = state.attempts[state.current];
    const octave = attempt ? attempt.result.octave : 0;
    const goal = currentTarget().map((v) => (v === null ? null : v + state.shift + octave));
    const user = liveTrack || (attempt ? attempt.track : null);
    const offset = liveTrack || !attempt ? 0 : attempt.result.offset;
    const all = goal.filter((v) => v !== null);
    const lo = Math.min(...all) - 3;
    const hi = Math.max(...all) + 3;
    const X = (i) => 34 + (i / goal.length) * (w - 44);
    const Y = (m) => 8 + ((hi - m) / (hi - lo)) * (h - 16);

    ctx.font = '10px "DM Sans", "Noto Sans TC", sans-serif';
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#a49fac";
    [Math.max(...all), Math.min(...all)].forEach((m) => {
      ctx.fillText(name(m), 4, Y(m));
      ctx.strokeStyle = "#eae6f3"; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(30, Y(m)); ctx.lineTo(w, Y(m)); ctx.stroke(); ctx.setLineDash([]);
    });

    const line = (values, shiftX, color, width, colorAt) => {
      ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
      let prev = null;
      values.forEach((v, i) => {
        if (v === null || v === undefined) { prev = null; return; }
        const point = { x: X(i - shiftX), y: Y(Math.max(lo, Math.min(hi, v))) };
        if (prev) {
          ctx.strokeStyle = colorAt ? colorAt(i) : color;
          ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(point.x, point.y); ctx.stroke();
        }
        prev = point;
      });
    };
    line(goal, 0, "#e5e0fa", 2 * TOLERANCE * ((h - 16) / (hi - lo)));
    line(goal, 0, "#8b75e3", 2.5);
    if (user) {
      line(user, offset, "", 3, (i) => {
        const g = goal[i - offset];
        return g !== null && g !== undefined && Math.abs(user[i] - g) <= TOLERANCE ? "#8fb53a" : "#ed8a72";
      });
    }
  }

  async function playOriginal() {
    const p = state.phrases[state.current];
    const ctx = await audio();
    stopPlayback();
    const source = ctx.createBufferSource();
    source.buffer = state.buffer;
    source.connect(ctx.destination);
    source.start(0, Math.max(0, p.start * HOP - 0.1), (p.end - p.start) * HOP + 0.3);
    state.playing = source;
  }

  /** 用合成音播出這一句的旋律（已經移到選定的 key） */
  async function playMelody() {
    const ctx = await audio();
    stopPlayback();
    const goal = currentTarget();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    const t0 = ctx.currentTime + 0.05;
    gain.gain.setValueAtTime(0, t0);
    let last = null;
    goal.forEach((v, i) => {
      const t = t0 + i * HOP;
      if (v !== null) {
        osc.frequency.setValueAtTime(P.midiToHz(v + state.shift), t);
        if (last === null) gain.gain.linearRampToValueAtTime(0.16, t + 0.02);
      } else if (last !== null) {
        gain.gain.linearRampToValueAtTime(0, t + 0.02);
      }
      last = v;
    });
    const end = t0 + goal.length * HOP;
    gain.gain.linearRampToValueAtTime(0, end + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(end + 0.1);
    state.playing = osc;
  }

  el.original.addEventListener("click", playOriginal);
  el.melody.addEventListener("click", playMelody);

  function changeKey(delta) {
    state.shift = Math.max(-12, Math.min(12, state.shift + delta));
    el.keyLabel.textContent = keyText(state.shift);
    state.attempts = {}; // 換了 key，之前的成績不能比
    renderPhrases();
    if (state.current >= 0) selectPhrase(state.current);
  }
  el.keyDown.addEventListener("click", () => changeKey(-1));
  el.keyUp.addEventListener("click", () => changeKey(1));

  el.sing.addEventListener("click", async () => {
    if (state.busy || state.current < 0) return;
    stopPlayback();
    let mic;
    try {
      mic = await openMic();
    } catch (error) {
      el.message.textContent = micError(error);
      return;
    }
    state.busy = true;
    setFollowEnabled();
    const index = state.current;
    const target = currentTarget();
    delete state.attempts[index];
    el.score.textContent = "";
    el.message.textContent = "麥克風開了。準備好就開始唱，出聲的瞬間開始計時。";
    drawPhrase();
    const track = await capture(mic, target.length * HOP + 0.4, true, (elapsed, pitch, live) => {
      el.message.textContent = "錄音中… 跟著紫色的線唱。";
      drawPhrase(live);
    });
    mic.stop();
    state.busy = false;
    if (!track) {
      el.message.textContent = "等了 6 秒都沒有聽到聲音。再按一次「換我唱」，準備好就直接開口。";
    } else {
      const clean = smooth(track);
      const result = comparePhrase(target, clean, state.shift);
      state.attempts[index] = { track: clean, result };
    }
    renderPhrases();
    setFollowEnabled();
    if (track) selectPhrase(index);
  });

  root.addEventListener("pagehide", stopPlayback);
  renderKey();
  setFollowEnabled();
})(typeof window !== "undefined" ? window : globalThis);
