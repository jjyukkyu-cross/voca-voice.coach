/*
 * diagnose.js — 語音診斷
 *
 * 1. 錄音或上傳音檔 → 在瀏覽器內用 YIN 量音高（pitch.js），整理成幾個數據
 * 2. 使用者用自己的話描述瓶頸 → 比對關鍵字
 * 3. 兩者合起來對應到可能的問題，給出練習方法、站內課程，
 *    以及在 VBS 頻道搜尋相關教學的連結（同一個問題給幾組關鍵字，不適合就換）
 *
 * 這裡的判斷是「內建規則」，不是 AI。想要 AI 的建議，可以用「複製給 Claude」。
 * 錄音不會上傳，只在這台裝置上分析。
 */
(function (root) {
  "use strict";

  const VBS_NAME = "VBS 聲音平衡教學系統";
  const VBS_SEARCH = "https://www.youtube.com/@VocalBalanceSystem/search?query=";
  const vbsUrl = (keyword) => VBS_SEARCH + encodeURIComponent(keyword);

  // lesson: 站內對應的練習。guide = 視覺引導的分頁，glide = 滑音遊戲
  const ISSUES = [
    {
      id: "high", title: "高音上不去",
      keywords: ["高音", "上不去", "唱不上", "飆不", "太高", "頂不上", "升不上", "key太高", "key 太高"],
      why: "多半不是音域不夠，而是往上唱時還在用低音的力道硬推。聲帶該拉長變薄的時候沒有變，就會卡住。",
      tries: ["用很小的音量，以「嗚—」從低音滑到高音，讓聲音自己變輕。", "唱高音時把母音收窄一點（「啊」往「喔」靠）。", "先把整首歌降 2～3 個 key，唱順了再慢慢升回來。"],
      lesson: { type: "guide", tab: "mix", label: "看「混聲與聲帶閉合」圖解" },
      vbs: ["高音", "混聲", "換聲"],
    },
    {
      id: "break", title: "換聲區破音、有斷層",
      keywords: ["破音", "破掉", "斷層", "斷掉", "分岔", "假音", "換聲", "轉不過", "翻過去", "接不起來", "喀"],
      why: "低音和高音之間有一段換聲區。在這裡音量太大或太用力，聲帶來不及切換，聲音就會「喀」一下或突然變假音。",
      tries: ["在快要破音的那幾個音，刻意唱得更小聲、更輕。", "用滑音遊戲反覆滑過換聲區，找到不會斷的力道。", "先用「嗚」「ㄋㄟ」這類好控制的音練，再換回歌詞。"],
      lesson: { type: "glide", label: "用滑音遊戲練換聲" },
      vbs: ["破音", "換聲區", "混聲"],
    },
    {
      id: "squeeze", title: "喉嚨很緊、唱完會累或痛",
      keywords: ["擠", "緊", "卡", "用力", "喊", "吼", "青筋", "痛", "累", "沙啞", "啞", "燒聲", "鎖喉"],
      why: "喉嚨周圍的肌肉在幫倒忙：喉頭往上頂、空間變小，只好更用力才發得出聲音。",
      tries: ["用「快要打呵欠」的感覺打開喉嚨後方，再輕輕發聲。", "降低音量練習。先求不擠，再求大聲。", "唱之前先做幾次嘆氣式的「哈—」，讓喉嚨記得放鬆的感覺。"],
      lesson: { type: "guide", tab: "throat", label: "看「喉位放鬆與共鳴腔」圖解" },
      vbs: ["喉嚨放鬆", "喉位", "喉嚨緊"],
      caution: "如果喉嚨痛或沙啞持續超過兩週，請先休息並找耳鼻喉科檢查。",
    },
    {
      id: "flat", title: "聲音很扁、很薄，沒有共鳴",
      keywords: ["扁", "薄", "尖", "刺耳", "很白", "白聲", "沒共鳴", "共鳴", "鼻音", "悶", "不厚", "沒厚度", "單薄"],
      why: "口腔後方的空間沒有打開（軟顎沒抬起、嘴型太扁），聲音沒有地方迴盪，聽起來就又扁又薄。",
      tries: ["保持「呵欠的開頭」那個空間，用「喔」唱一句，再換回歌詞。", "嘴型改成直的（上下張開），不要往兩邊咧開。", "捏住鼻子唱「啊」：如果聲音變了，代表氣跑到鼻子，試著把軟顎抬起來。"],
      lesson: { type: "guide", tab: "throat", label: "看「喉位放鬆與共鳴腔」圖解" },
      vbs: ["共鳴", "音色", "軟顎"],
    },
    {
      id: "breath", title: "氣不夠用、尾音撐不住",
      keywords: ["氣不夠", "沒氣", "氣很短", "氣短", "喘", "換氣", "尾音", "撐不住", "撐不到", "長音", "氣不足", "氣息"],
      why: "常見的原因是吸氣只吸到胸口，或一開口氣就全部衝出去，沒有留給句子的後半段。",
      tries: ["練習吸氣 4 秒、發「嘶—」吐氣 8 秒，吐氣時肋骨盡量維持撐開。", "唱歌前先標出換氣的位置，不要等到沒氣才換。", "句子開頭用少一點氣，把氣留給尾音。"],
      lesson: { type: "guide", tab: "breath", label: "看「腹式呼吸與核心支撐」圖解" },
      vbs: ["呼吸", "氣息", "支撐"],
    },
    {
      id: "airy", title: "聲音虛虛的、有很多氣聲",
      keywords: ["虛", "氣音", "氣聲", "漏氣", "沒力", "無力", "很弱", "太小聲", "沒有力", "飄飄"],
      why: "聲帶沒有靠攏，氣從中間漏掉。聲音會虛、不集中，而且很快就沒氣。",
      tries: ["用很輕、很短的「ㄜ、ㄜ、ㄜ」找到聲帶輕輕碰在一起的感覺。", "用說話的音量和語氣把歌詞「唸」出來，再慢慢加上旋律。", "不要用加大吐氣來換音量，那只會漏更多氣。"],
      lesson: { type: "guide", tab: "mix", label: "看「混聲與聲帶閉合」圖解" },
      vbs: ["聲帶閉合", "氣音", "弱混聲"],
    },
    {
      id: "pitch", title: "音準抓不穩、容易走音",
      keywords: ["走音", "音準", "不準", "音痴", "抓不到音", "跑調", "走調", "唱歪", "偏高", "偏低", "對不到"],
      why: "耳朵聽到的音和喉嚨發出的音還沒對上。這是可以練的協調能力，不是天分問題。",
      tries: ["用滑音遊戲看著自己的音高，練習把小球貼在線上。", "先哼旋律（不唱歌詞），哼準了再加上歌詞。", "錄下來自己聽。唱的時候聽到的和實際的聲音不一樣。"],
      lesson: { type: "glide", label: "用滑音遊戲練音準" },
      vbs: ["音準", "音感"],
    },
    {
      id: "unstable", title: "長音會抖、聲音不穩",
      keywords: ["抖", "不穩", "飄", "晃", "忽大忽小", "顫"],
      why: "通常是氣送得不均勻：一下多一下少，音高和音量就跟著晃。",
      tries: ["發「嘶—」時聽聲音的粗細是否一致，一致之後再換成唱長音。", "長音時想像下腹在慢慢往內收，而不是憋住。", "先唱短一點、穩的長音，再一次加長一秒。"],
      lesson: { type: "guide", tab: "breath", label: "看「腹式呼吸與核心支撐」圖解" },
      vbs: ["穩定", "氣息", "抖音"],
    },
    {
      id: "low", title: "低音下不去、聽不清楚",
      keywords: ["低音", "下不去", "太低", "壓不下", "沉不下"],
      why: "低音靠的是放鬆，不是往下壓。一用力壓喉嚨，聲帶反而振動不起來。",
      tries: ["用嘆氣的感覺帶出低音，音量小沒關係。", "嘴巴張開一點，讓低音有空間。", "如果整首歌都偏低，升 1～2 個 key 會比硬唱好。"],
      lesson: { type: "guide", tab: "throat", label: "看「喉位放鬆與共鳴腔」圖解" },
      vbs: ["低音", "胸聲"],
    },
  ];

  const QUICK = ["高音上不去", "容易破音", "喉嚨很緊", "聲音很扁", "氣不夠用", "聲音虛虛的", "常常走音", "長音會抖", "低音下不去"];

  /* ---------- 錄音分析 ---------- */

  const HOP_SECONDS = 0.02;
  const MAX_SECONDS = 90;

  /** 把整段聲波切成小段，逐段量音高。回傳每 20 毫秒一個音高（MIDI 數字，沒聲音為 null）。 */
  async function trackPitch(samples, sampleRate, P, onProgress) {
    const size = sampleRate > 50000 ? 4096 : 2048;
    const hop = Math.round(sampleRate * HOP_SECONDS);
    const end = Math.min(samples.length, Math.floor(sampleRate * MAX_SECONDS)) - size;
    const midi = [];
    for (let start = 0, i = 0; start < end; start += hop, i += 1) {
      const found = P.detectPitch(samples.subarray(start, start + size), sampleRate);
      midi.push(found ? P.hzToMidi(found.hz) : null);
      if (i % 150 === 149) {
        if (onProgress) onProgress(start / end);
        await new Promise((resolve) => setTimeout(resolve, 0)); // 讓畫面有機會更新
      }
    }
    return midi;
  }

  const medianOf = (values) => {
    const sorted = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };

  /** 音高序列 → 幾個看得懂的數據 */
  function summarize(rawMidi) {
    // 用前後各兩格的中位數濾掉偶發的誤判
    const midi = rawMidi.map((value, i) => {
      if (value === null) return null;
      const near = [];
      for (let j = i - 2; j <= i + 2; j += 1) if (rawMidi[j] !== null && rawMidi[j] !== undefined) near.push(rawMidi[j]);
      return medianOf(near);
    });
    const voiced = midi.filter((value) => value !== null);
    const result = {
      seconds: midi.length * HOP_SECONDS,
      voicedSeconds: voiced.length * HOP_SECONDS,
      tooShort: false, lowMidi: null, highMidi: null,
      centsDev: null, wobble: null, upperWobble: null, lowerWobble: null, longestPhrase: 0,
    };
    if (result.voicedSeconds < 3) {
      result.tooShort = true;
      return result;
    }

    const sorted = voiced.slice().sort((a, b) => a - b);
    result.lowMidi = Math.round(sorted[Math.floor(sorted.length * 0.05)]);
    result.highMidi = Math.round(sorted[Math.floor(sorted.length * 0.95)]);

    // 最長的一句（中間停不到 0.16 秒算同一句）
    let run = 0;
    let gap = 0;
    midi.forEach((value) => {
      if (value !== null) { run += 1 + (run ? gap : 0); gap = 0; }
      else if (run) { gap += 1; if (gap > 8) { run = 0; gap = 0; } }
      result.longestPhrase = Math.max(result.longestPhrase, run * HOP_SECONDS);
    });

    // 長音：連續 0.16 秒以上、音高變化很小的片段
    const segments = [];
    let current = [];
    const flush = () => { if (current.length >= 8) segments.push(current); current = []; };
    midi.forEach((value, i) => {
      const prev = midi[i - 1];
      if (value !== null && prev !== null && prev !== undefined && Math.abs(value - prev) < 0.35) current.push(value);
      else flush();
    });
    flush();
    if (segments.length < 6) return result;

    // 音準：先估計整體偏高或偏低多少（清唱沒有伴奏當基準），再看每個長音離最近的音多遠
    let sin = 0;
    let cos = 0;
    segments.forEach((seg) => {
      const angle = 2 * Math.PI * medianOf(seg);
      sin += Math.sin(angle) * seg.length;
      cos += Math.cos(angle) * seg.length;
    });
    const offset = Math.atan2(sin, cos) / (2 * Math.PI);
    let devSum = 0;
    let devCount = 0;
    segments.forEach((seg) => {
      const note = medianOf(seg) - offset;
      devSum += Math.abs(note - Math.round(note)) * seg.length;
      devCount += seg.length;
    });
    result.centsDev = Math.round((devSum / devCount) * 100);

    // 穩定度：0.4 秒以上的長音，音高上下起伏多少（半音）
    const spreadOf = (list) => {
      let total = 0;
      let count = 0;
      list.forEach((seg) => {
        const mean = seg.reduce((a, b) => a + b, 0) / seg.length;
        total += Math.sqrt(seg.reduce((a, b) => a + (b - mean) * (b - mean), 0) / seg.length) * seg.length;
        count += seg.length;
      });
      return count * HOP_SECONDS >= 1 ? total / count : null;
    };
    const long = segments.filter((seg) => seg.length >= 20);
    result.wobble = spreadOf(long);
    if (result.highMidi - result.lowMidi >= 7) {
      const split = result.lowMidi + ((result.highMidi - result.lowMidi) * 2) / 3;
      result.upperWobble = spreadOf(long.filter((seg) => medianOf(seg) >= split));
      result.lowerWobble = spreadOf(long.filter((seg) => medianOf(seg) < split));
    }
    return result;
  }

  /* ---------- 對應問題 ---------- */

  /**
   * @param {string} text 使用者的描述
   * @param {object|null} metrics summarize() 的結果
   * @param {object[]} glideRuns 滑音遊戲的紀錄（progress.js 存的）
   */
  function diagnose(text, metrics, glideRuns) {
    const clean = String(text || "").toLowerCase().replace(/\s+/g, " ");
    const heard = {};
    const hear = (id, message) => { (heard[id] = heard[id] || []).push(message); };

    if (metrics && !metrics.tooShort) {
      if (metrics.centsDev !== null && metrics.centsDev >= 20) hear("pitch", `錄音：長音平均偏離音準約 ${metrics.centsDev} 音分`);
      if (metrics.wobble !== null && metrics.wobble >= 0.25) hear("unstable", "錄音：長音的音高起伏偏大（刻意的抖音可以忽略）");
      if (metrics.upperWobble !== null && metrics.lowerWobble !== null && metrics.upperWobble >= 0.18 && metrics.upperWobble >= metrics.lowerWobble * 1.5) {
        hear("high", "錄音：高音區的長音比中低音區不穩");
      }
    }
    const recent = (glideRuns || []).slice(-5);
    if (recent.length) {
      const broken = recent.filter((run) => run.breaks > 0).length;
      const avg = (key) => recent.reduce((sum, run) => sum + run[key], 0) / recent.length;
      if (broken) hear("break", `滑音練習：最近 ${recent.length} 次有 ${broken} 次出現斷層`);
      if (avg("voicedRatio") < 0.75) hear("breath", "滑音練習：常常中途沒有聲音");
      if (avg("accuracy") < 50) hear("pitch", "滑音練習：貼合度平均不到 50%");
    }

    let saidAnything = false;
    const matches = ISSUES.map((issue) => {
      const said = issue.keywords.filter((word) => clean.includes(word));
      if (said.length) saidAnything = true;
      const evidence = heard[issue.id] || [];
      return { issue, said, heard: evidence, score: Math.min(said.length, 2) * 2 + evidence.length * 1.5 };
    }).filter((match) => match.score > 0).sort((a, b) => b.score - a.score);

    return { matches, vague: clean.trim().length > 0 && !saidAnything, empty: !clean.trim() && !matches.length };
  }

  function describeMetrics(metrics, noteName) {
    if (!metrics) return [];
    if (metrics.tooShort) return [`只收到約 ${metrics.voicedSeconds.toFixed(1)} 秒的歌聲，不足以分析`];
    const lines = [
      `音域：${noteName(metrics.lowMidi)} ～ ${noteName(metrics.highMidi)}（這段錄音裡唱到的範圍）`,
      `歌聲長度：${Math.round(metrics.voicedSeconds)} 秒，最長的一句 ${metrics.longestPhrase.toFixed(1)} 秒`,
    ];
    if (metrics.centsDev !== null) lines.push(`音準：長音平均偏離 ${metrics.centsDev} 音分（100 音分 = 1 個半音，越小越準）`);
    if (metrics.wobble !== null) lines.push(`長音穩定度：音高起伏約 ±${metrics.wobble.toFixed(2)} 個半音（越小越穩）`);
    return lines;
  }

  /** 整理成可以直接貼給 Claude 的提示詞 */
  function buildPrompt(text, metrics, glideRuns, matches, noteName) {
    const parts = ["我正在自學唱歌，沒有音樂背景。請你當我的歌唱教練，根據下面的資料給我建議。", ""];
    parts.push("【我自己的描述】", String(text || "").trim() || "（沒有填寫）", "");
    const lines = describeMetrics(metrics, noteName);
    if (lines.length) parts.push("【錄音數據】（由網頁的音高偵測算出，只有音高資訊，聽不出音色，僅供參考）", ...lines.map((l) => `- ${l}`), "");
    const recent = (glideRuns || []).slice(-5);
    if (recent.length) {
      parts.push("【滑音練習紀錄】（用「嗚」從低音連續滑到高音，最近幾次）");
      recent.forEach((run, i) => parts.push(`- 第 ${i + 1} 次：貼合度 ${run.accuracy}%，斷層 ${run.breaks} 次，持續發聲 ${Math.round(run.voicedRatio * 100)}%`));
      parts.push("");
    }
    if (matches && matches.length) parts.push("【網站初步判斷】", ...matches.slice(0, 3).map((m) => `- ${m.issue.title}`), "");
    parts.push(
      "請你：",
      "1. 用白話說明最可能的 2～3 個原因，不要用專有名詞，或用了就解釋。",
      "2. 每個原因給 1～2 個今天就能做的練習，並說明做對時身體會有什麼感覺。",
      "3. 如果我的描述太籠統、無法判斷，先問我 2～3 個問題再回答。"
    );
    return parts.join("\n");
  }

  const logic = { ISSUES, QUICK, vbsUrl, trackPitch, summarize, diagnose, describeMetrics, buildPrompt };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = logic;
    return;
  }
  root.VocaDiagnose = logic;

  /* ---------- 畫面 ---------- */

  const P = root.VocaPitch;
  const $ = (selector) => document.querySelector(selector);
  const el = {
    record: $("#diag-record"), file: $("#diag-file"), audio: $("#diag-audio"), audioStatus: $("#diag-audio-status"),
    text: $("#diag-text"), chips: $("#diag-chips"), run: $("#diag-run"), results: $("#diag-results"),
  };
  if (!P || !el.run) return;

  const RECORD_LIMIT = 60;
  const state = { metrics: null, recorder: null, stream: null, timer: 0, seconds: 0, busy: false, objectUrl: "", prompt: "" };
  const escapeHtml = (value) => String(value).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  const noteName = (midi) => P.midiToName(midi);

  function loadGlideRuns() {
    try {
      const runs = JSON.parse(root.localStorage.getItem("voca.glideRuns.v1") || "[]");
      return Array.isArray(runs) ? runs.filter((run) => run && typeof run.accuracy === "number") : [];
    } catch (error) {
      return [];
    }
  }

  /* ----- 錄音與上傳 ----- */

  async function analyzeBlob(blob, label) {
    state.busy = true;
    state.metrics = null;
    el.run.disabled = true;
    if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
    state.objectUrl = URL.createObjectURL(blob);
    el.audio.src = state.objectUrl;
    el.audio.hidden = false;
    el.audioStatus.textContent = `${label}：正在分析音高…`;
    let context = null;
    try {
      const Ctor = root.AudioContext || root.webkitAudioContext;
      context = new Ctor();
      const decoded = await context.decodeAudioData(await blob.arrayBuffer());
      // 多聲道混成單聲道
      const samples = new Float32Array(decoded.length);
      for (let ch = 0; ch < decoded.numberOfChannels; ch += 1) {
        const data = decoded.getChannelData(ch);
        for (let i = 0; i < data.length; i += 1) samples[i] += data[i] / decoded.numberOfChannels;
      }
      const midi = await trackPitch(samples, decoded.sampleRate, P, (ratio) => {
        el.audioStatus.textContent = `${label}：正在分析音高… ${Math.round(ratio * 100)}%`;
      });
      state.metrics = summarize(midi);
      const cut = decoded.duration > MAX_SECONDS ? `（只分析前 ${MAX_SECONDS} 秒）` : "";
      el.audioStatus.textContent = state.metrics.tooShort
        ? `${label}：幾乎沒有偵測到歌聲。請靠近麥克風清唱一小段，或換一個檔案。`
        : `${label}：分析完成${cut}。音域 ${noteName(state.metrics.lowMidi)}～${noteName(state.metrics.highMidi)}，歌聲約 ${Math.round(state.metrics.voicedSeconds)} 秒。`;
    } catch (error) {
      el.audioStatus.textContent = `${label}：這個檔案無法讀取。請換成 mp3、wav 或 m4a，或直接用錄音。`;
    } finally {
      if (context && context.close) context.close();
      state.busy = false;
      el.run.disabled = false;
    }
  }

  function stopRecording() {
    if (state.recorder && state.recorder.state !== "inactive") state.recorder.stop();
  }

  async function startRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !root.MediaRecorder) {
      el.audioStatus.textContent = "這個瀏覽器或頁面無法錄音（需要用 https:// 或 localhost 開啟）。可以改用上傳音檔。";
      return;
    }
    try {
      state.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (error) {
      el.audioStatus.textContent = error && error.name === "NotFoundError"
        ? "找不到麥克風。請接上麥克風，或改用上傳音檔。"
        : "麥克風沒有被允許。請在網址列左邊允許麥克風，或改用上傳音檔。";
      return;
    }
    const chunks = [];
    state.recorder = new root.MediaRecorder(state.stream);
    state.recorder.addEventListener("dataavailable", (event) => { if (event.data.size) chunks.push(event.data); });
    state.recorder.addEventListener("stop", () => {
      root.clearInterval(state.timer);
      state.stream.getTracks().forEach((track) => track.stop());
      el.record.textContent = "重新錄音";
      el.record.classList.remove("is-recording");
      el.file.disabled = false;
      const blob = new Blob(chunks, { type: state.recorder.mimeType || "audio/webm" });
      state.recorder = null;
      analyzeBlob(blob, "你的錄音");
    });
    state.seconds = 0;
    state.recorder.start();
    el.record.textContent = "停止錄音";
    el.record.classList.add("is-recording");
    el.file.disabled = true;
    el.audio.hidden = true;
    el.audioStatus.textContent = `錄音中… 0 秒（最長 ${RECORD_LIMIT} 秒）。清唱一段你覺得卡住的地方。`;
    state.timer = root.setInterval(() => {
      state.seconds += 1;
      el.audioStatus.textContent = `錄音中… ${state.seconds} 秒（最長 ${RECORD_LIMIT} 秒）。清唱一段你覺得卡住的地方。`;
      if (state.seconds >= RECORD_LIMIT) stopRecording();
    }, 1000);
  }

  el.record.addEventListener("click", () => {
    if (state.busy) return;
    if (state.recorder) stopRecording();
    else startRecording();
  });

  el.file.addEventListener("change", () => {
    const file = el.file.files && el.file.files[0];
    if (!file || state.busy) return;
    if (file.size > 40 * 1024 * 1024) {
      el.audioStatus.textContent = "檔案太大了（上限 40 MB）。請剪一小段再上傳。";
      return;
    }
    analyzeBlob(file, `「${file.name}」`);
  });

  /* ----- 描述 ----- */

  el.chips.innerHTML = QUICK.map((phrase) => `<button type="button" class="diag-chip" data-phrase="${escapeHtml(phrase)}">${escapeHtml(phrase)}</button>`).join("");

  function addPhrase(phrase) {
    if (el.text.value.includes(phrase)) return;
    el.text.value = el.text.value.trim() ? `${el.text.value.trim()}、${phrase}` : phrase;
  }
  el.chips.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-phrase]");
    if (chip) addPhrase(chip.dataset.phrase);
  });

  /* ----- 結果 ----- */

  function cardHtml(match) {
    const issue = match.issue;
    const evidence = match.said.map((word) => `<span>你提到「${escapeHtml(word)}」</span>`)
      .concat(match.heard.map((line) => `<span class="is-heard">${escapeHtml(line)}</span>`)).join("");
    const lesson = issue.lesson.type === "guide"
      ? `<a class="diag-lesson" href="#guide" data-guide-open="${issue.lesson.tab}">${issue.lesson.label} <span aria-hidden="true">→</span></a>`
      : `<a class="diag-lesson" href="#glide">${issue.lesson.label} <span aria-hidden="true">→</span></a>`;
    return (
      `<article class="diag-card"><h4>${issue.title}</h4><div class="diag-evidence">${evidence}</div>` +
      `<p class="diag-why">${issue.why}</p>` +
      `<h5>可以試試（挑一個順手的開始）</h5><ul>${issue.tries.map((item) => `<li>${item}</li>`).join("")}</ul>` +
      (issue.caution ? `<p class="diag-caution">${issue.caution}</p>` : "") +
      lesson +
      `<h5>看 VBS 老師怎麼教（不適合就換一組找）</h5><div class="diag-vbs">` +
      issue.vbs.map((keyword) => `<a href="${vbsUrl(keyword)}" target="_blank" rel="noopener">搜尋「${keyword}」<span aria-hidden="true"> ↗</span><span class="sr-only">（在新分頁開啟 YouTube）</span></a>`).join("") +
      `</div></article>`
    );
  }

  function render() {
    const text = el.text.value;
    const runs = loadGlideRuns();
    const result = diagnose(text, state.metrics, runs);

    if (result.empty) {
      el.results.innerHTML = `<div class="diag-note"><strong>還沒有可以判斷的資料</strong><p>先錄一段歌聲，或用自己的話寫下卡住的地方（也可以直接點上面的常見問題）。</p></div>`;
      return;
    }

    let html = "";
    if (result.vague) {
      html += `<div class="diag-note"><strong>這個描述有點籠統，我不太確定你卡在哪裡</strong><p>比較接近下面哪一種感覺？點一個，我再判斷一次。</p><div class="diag-chips">` +
        QUICK.map((phrase) => `<button type="button" class="diag-chip" data-refine="${escapeHtml(phrase)}">${escapeHtml(phrase)}</button>`).join("") + `</div></div>`;
    }
    const lines = describeMetrics(state.metrics, noteName);
    if (lines.length) {
      html += `<div class="diag-note"><strong>這段錄音量到的</strong><ul>${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>` +
        `<p class="diag-fine">只能量到音高。音色（扁、悶、鼻音）量不出來，請寫在描述裡。有伴奏的錄音會不準。</p></div>`;
    }
    if (result.matches.length) {
      const top = result.matches.slice(0, 3);
      const rest = result.matches.slice(3);
      html += `<h3 class="diag-heading">可能的原因與解方<small>同一個問題有好幾種解法，不一定每種都適合你，試了不順就換下一個。</small></h3>`;
      html += `<div class="diag-grid">${top.map(cardHtml).join("")}</div>`;
      if (rest.length) html += `<details class="diag-more"><summary>還有 ${rest.length} 個可能</summary><div class="diag-grid">${rest.map(cardHtml).join("")}</div></details>`;
    }

    state.prompt = buildPrompt(text, state.metrics, runs, result.matches, noteName);
    html += `<div class="diag-note diag-claude"><strong>想要更深入、針對你的建議？</strong>` +
      `<p>上面是網站內建的規則判斷。按下面的按鈕，會把你的描述和數據整理成一段文字，貼到你自己的 Claude（或其他 AI）對話裡，就能繼續追問。</p>` +
      `<div class="diag-actions"><button type="button" class="button button-lime" data-copy-prompt>複製診斷內容</button>` +
      `<a class="diag-lesson" href="https://claude.ai/new" target="_blank" rel="noopener">開啟 Claude <span aria-hidden="true">↗</span></a></div>` +
      `<details class="diag-more"><summary>看看會複製什麼</summary><pre>${escapeHtml(state.prompt)}</pre></details></div>`;
    el.results.innerHTML = html;
  }

  el.run.addEventListener("click", () => {
    if (state.busy) return;
    render();
    el.results.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  el.results.addEventListener("click", async (event) => {
    const refine = event.target.closest("[data-refine]");
    if (refine) {
      addPhrase(refine.dataset.refine);
      render();
      return;
    }
    // 結果裡的課程連結：順便切到對應的視覺引導分頁
    const open = event.target.closest("[data-guide-open]");
    if (open) {
      const tab = document.querySelector(`[data-guide-tab="${open.dataset.guideOpen}"]`);
      if (tab) tab.click();
      return;
    }
    const copy = event.target.closest("[data-copy-prompt]");
    if (!copy) return;
    try {
      await navigator.clipboard.writeText(state.prompt);
      copy.textContent = "已複製，貼到 Claude 就可以了";
    } catch (error) {
      copy.textContent = "無法自動複製，請展開下方手動複製";
    }
  });
})(typeof window !== "undefined" ? window : globalThis);
