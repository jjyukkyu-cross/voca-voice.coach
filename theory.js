/*
 * theory.js — 樂理小教室：88 鍵鋼琴、音名與唱名
 *
 * 點琴鍵會發出對應的音高，並顯示音名（C、D、E…）、唱名（Do、Re、Mi…）和頻率。
 * 也可以開麥克風，看自己唱的音落在哪個琴鍵上（使用 pitch.js）。
 */
(function (root) {
  "use strict";

  const FIRST = 21; // A0，標準鋼琴最低的鍵
  const LAST = 108; // C8，最高的鍵
  const MIDDLE_C = 60;
  const LETTERS = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
  const FLATS = [null, "D♭", null, "E♭", null, null, "G♭", null, "A♭", null, "B♭", null];
  const SOLFEGE = ["Do", null, "Re", null, "Mi", "Fa", null, "Sol", null, "La", null, "Si"];
  const MAJOR_STEPS = [2, 2, 1, 2, 2, 2, 1]; // 全全半全全全半

  /** 琴鍵編號（MIDI，60 = 中央 C）→ 這個音的各種名字 */
  function noteInfo(midi) {
    const pc = ((midi % 12) + 12) % 12;
    const octave = Math.floor(midi / 12) - 1;
    const black = SOLFEGE[pc] === null;
    return {
      midi,
      black,
      octave,
      letter: LETTERS[pc],
      name: `${LETTERS[pc]}${octave}`,
      // 黑鍵有兩個名字：比左邊白鍵高半音（升 ♯），或比右邊白鍵低半音（降 ♭）
      altName: black ? `${FLATS[pc]}${octave}` : null,
      solfege: black ? `升 ${SOLFEGE[pc - 1]}／降 ${SOLFEGE[(pc + 1) % 12]}` : SOLFEGE[pc],
      hz: 440 * Math.pow(2, (midi - 69) / 12),
    };
  }

  /** 從某個音開始的大調音階（八個音） */
  function majorScale(root) {
    const notes = [root];
    MAJOR_STEPS.forEach((step) => notes.push(notes[notes.length - 1] + step));
    return notes;
  }

  const logic = { FIRST, LAST, MIDDLE_C, noteInfo, majorScale };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = logic;
    return;
  }
  root.VocaTheory = logic;

  /* ---------- 畫面 ---------- */

  const $ = (selector) => document.querySelector(selector);
  const el = {
    piano: $("#piano"), scroller: $("#piano-scroll"),
    name: $("#piano-name"), solfege: $("#piano-solfege"), hz: $("#piano-hz"), hint: $("#piano-hint"),
    home: $("#piano-home"), mic: $("#piano-mic"), micStatus: $("#piano-mic-status"),
  };
  if (!el.piano) return;

  const WHITE = 38; // 白鍵寬度（像素），要和 styles.css 的 --white-key 一致
  const keys = {};
  let audioCtx = null;
  let labelMode = "both";

  // 建立 88 個琴鍵
  (function build() {
    let whiteIndex = 0;
    let html = "";
    for (let midi = FIRST; midi <= LAST; midi += 1) {
      const info = noteInfo(midi);
      const spoken = `${info.name}，${info.solfege}${midi === MIDDLE_C ? "，中央 C" : ""}`;
      if (info.black) {
        html += `<button type="button" class="piano-key is-black" data-midi="${midi}" style="left:${whiteIndex * WHITE - 12}px" aria-label="${spoken}"></button>`;
      } else {
        html +=
          `<button type="button" class="piano-key is-white${midi === MIDDLE_C ? " is-middle" : ""}" data-midi="${midi}" style="left:${whiteIndex * WHITE}px" aria-label="${spoken}">` +
          `<span class="key-letter">${info.letter === "C" ? info.name : info.letter}</span><span class="key-solfege">${info.solfege}</span></button>`;
        whiteIndex += 1;
      }
    }
    el.piano.style.width = `${whiteIndex * WHITE}px`;
    el.piano.innerHTML = html;
    el.piano.querySelectorAll(".piano-key").forEach((key) => { keys[key.dataset.midi] = key; });
  })();

  function scrollToKey(midi, smooth) {
    const key = keys[midi];
    if (!key) return;
    const left = key.offsetLeft - el.scroller.clientWidth / 2 + WHITE / 2;
    if (el.scroller.scrollTo) el.scroller.scrollTo({ left, behavior: smooth ? "smooth" : "auto" });
    else el.scroller.scrollLeft = left;
  }

  function describe(midi) {
    const info = noteInfo(midi);
    el.name.textContent = info.black ? `${info.name}（也叫 ${info.altName}）` : info.name;
    el.solfege.textContent = info.solfege;
    el.hz.textContent = `${info.hz.toFixed(1)} Hz`;
    el.hint.textContent =
      midi === MIDDLE_C ? "這是「中央 C」，鋼琴正中間的 Do，也是認位置的基準點。"
        : info.black ? "黑鍵：比左邊的白鍵高半音（升 ♯），也可以說比右邊的白鍵低半音（降 ♭），所以有兩個名字。"
          : `數字 ${info.octave} 代表第幾組。同一個字母、數字多 1，就是高一個八度。`;
  }

  /** 發出一個像鋼琴一樣會漸漸變小的音 */
  function playNote(midi, when, seconds) {
    const Ctor = root.AudioContext || root.webkitAudioContext;
    if (!Ctor) return;
    if (!audioCtx) audioCtx = new Ctor();
    audioCtx.resume();
    const start = Math.max(audioCtx.currentTime, when || 0);
    const length = seconds || 1.4;
    const hz = noteInfo(midi).hz;
    const gain = audioCtx.createGain();
    // 低音聽起來比較小聲，稍微補一點；高音則收一點
    const volume = 0.22 * Math.min(1.6, Math.max(0.45, Math.pow(261.6 / hz, 0.35)));
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + length);
    gain.connect(audioCtx.destination);
    [[1, "triangle", 1], [2, "sine", 0.28], [3, "sine", 0.08]].forEach(([multiple, type, level]) => {
      if (hz * multiple > 12000) return;
      const osc = audioCtx.createOscillator();
      const part = audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = hz * multiple;
      part.gain.value = level;
      osc.connect(part).connect(gain);
      osc.start(start);
      osc.stop(start + length + 0.05);
    });
  }

  function flash(midi, ms) {
    const key = keys[midi];
    if (!key) return;
    key.classList.add("is-down");
    root.setTimeout(() => key.classList.remove("is-down"), ms || 260);
  }

  function press(midi) {
    playNote(midi);
    flash(midi);
    describe(midi);
  }

  el.piano.addEventListener("pointerdown", (event) => {
    const key = event.target.closest("[data-midi]");
    if (!key) return;
    press(Number(key.dataset.midi));
  });
  // 鍵盤操作：Enter／空白鍵彈奏，左右鍵移到隔壁的琴鍵
  el.piano.addEventListener("keydown", (event) => {
    const key = event.target.closest("[data-midi]");
    if (!key) return;
    const midi = Number(key.dataset.midi);
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      press(midi);
    } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const next = keys[midi + (event.key === "ArrowRight" ? 1 : -1)];
      if (next) next.focus();
    }
  });

  el.home.addEventListener("click", () => {
    scrollToKey(MIDDLE_C, true);
    press(MIDDLE_C);
  });

  // 琴鍵上要顯示哪種名字
  document.querySelectorAll('input[name="piano-labels"]').forEach((input) => {
    input.addEventListener("change", () => {
      if (!input.checked) return;
      labelMode = input.value;
      el.piano.dataset.labels = labelMode;
    });
  });

  /* ----- 小課程的示範按鈕 ----- */

  let demoTimers = [];
  function playSequence(notes, gap) {
    demoTimers.forEach((id) => root.clearTimeout(id));
    demoTimers = [];
    scrollToKey(notes[Math.floor(notes.length / 2)], true);
    notes.forEach((midi, i) => {
      demoTimers.push(root.setTimeout(() => {
        playNote(midi, 0, 1.1);
        flash(midi, gap * 0.85);
        describe(midi);
      }, i * gap));
    });
  }

  const DEMOS = {
    names: () => playSequence([60, 62, 64, 65, 67, 69, 71], 480),
    octave: () => playSequence([48, 60, 72], 750),
    half: () => playSequence([64, 65], 700), // Mi → Fa：中間沒有黑鍵，是半音
    whole: () => playSequence([60, 62], 700), // Do → Re：中間隔一個黑鍵，是全音
    chromatic: () => playSequence([60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72], 300),
    scaleC: () => playSequence(majorScale(60), 430),
    scaleD: () => playSequence(majorScale(62), 430), // 升 2 個 key 的同一個音階
  };
  document.querySelectorAll("[data-theory-demo]").forEach((button) => {
    button.addEventListener("click", () => {
      const demo = DEMOS[button.dataset.theoryDemo];
      if (demo) demo();
    });
  });

  /* ----- 用聲音找音 ----- */

  const P = root.VocaPitch;
  const mic = { stream: null, analyser: null, data: null, lit: null, on: false };

  function stopMic() {
    if (mic.stream) mic.stream.getTracks().forEach((track) => track.stop());
    if (mic.lit) mic.lit.classList.remove("is-sung");
    Object.assign(mic, { stream: null, analyser: null, lit: null, on: false });
    el.mic.textContent = "用我的聲音找音";
    el.mic.setAttribute("aria-pressed", "false");
  }

  function micFrame() {
    if (!mic.on) return;
    mic.analyser.getFloatTimeDomainData(mic.data);
    const found = P.detectPitch(mic.data, audioCtx.sampleRate);
    const midi = found ? Math.round(P.hzToMidi(found.hz)) : null;
    const key = midi === null ? null : keys[midi] || null;
    if (key !== mic.lit) {
      if (mic.lit) mic.lit.classList.remove("is-sung");
      if (key) {
        key.classList.add("is-sung");
        describe(midi);
        const info = noteInfo(midi);
        el.micStatus.textContent = `你現在唱的是 ${info.name}（${info.solfege}）`;
        // 唱的音跑到畫面外時，把鋼琴捲過去
        const view = el.scroller;
        if (key.offsetLeft < view.scrollLeft + 40 || key.offsetLeft > view.scrollLeft + view.clientWidth - 80) scrollToKey(midi, true);
      }
      mic.lit = key;
    }
    root.requestAnimationFrame(micFrame);
  }

  el.mic.addEventListener("click", async () => {
    if (mic.on) {
      stopMic();
      el.micStatus.textContent = "麥克風已關閉。";
      return;
    }
    if (!P || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      el.micStatus.textContent = "這個頁面無法使用麥克風（需要用 https:// 或 localhost 開啟）。";
      return;
    }
    try {
      mic.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (error) {
      el.micStatus.textContent = error && error.name === "NotFoundError" ? "找不到麥克風。" : "麥克風沒有被允許。請在網址列左邊允許麥克風後再試一次。";
      return;
    }
    const Ctor = root.AudioContext || root.webkitAudioContext;
    if (!audioCtx) audioCtx = new Ctor();
    await audioCtx.resume();
    mic.analyser = audioCtx.createAnalyser();
    mic.analyser.fftSize = audioCtx.sampleRate > 50000 ? 4096 : 2048;
    audioCtx.createMediaStreamSource(mic.stream).connect(mic.analyser);
    mic.data = new Float32Array(mic.analyser.fftSize);
    mic.on = true;
    el.mic.textContent = "關閉麥克風";
    el.mic.setAttribute("aria-pressed", "true");
    el.micStatus.textContent = "聆聽中… 哼一個長音，看看它落在哪個琴鍵。聲音不會被錄下或上傳。";
    root.requestAnimationFrame(micFrame);
  });

  root.addEventListener("pagehide", stopMic);
  el.piano.dataset.labels = labelMode;
  describe(MIDDLE_C);
  // 等版面排好再把鋼琴捲到中央 C
  root.requestAnimationFrame(() => scrollToKey(MIDDLE_C, false));
})(typeof window !== "undefined" ? window : globalThis);
