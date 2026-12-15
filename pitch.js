/*
 * pitch.js — 音高偵測（YIN 演算法）
 *
 * 全部在瀏覽器內計算，不需要任何帳號或伺服器。
 * 參考：de Cheveigné & Kawahara (2002), "YIN, a fundamental frequency estimator
 * for speech and music".
 */
(function (root) {
  "use strict";

  const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

  /**
   * 從一小段聲波估計音高。
   * @param {Float32Array} buffer 聲波取樣（-1 ~ 1）
   * @param {number} sampleRate 取樣率（Hz）
   * @returns {{hz:number, clarity:number}|null} 沒有偵測到穩定音高時回傳 null
   */
  function detectPitch(buffer, sampleRate, options) {
    const opts = options || {};
    const threshold = opts.threshold ?? 0.15;
    const minHz = opts.minHz ?? 70;
    const maxHz = opts.maxHz ?? 1000;
    const minRms = opts.minRms ?? 0.01;

    const half = Math.floor(buffer.length / 2);
    if (half < 8) return null;

    // 1. 音量太小（沒在唱）就不算
    let energy = 0;
    for (let i = 0; i < buffer.length; i += 1) energy += buffer[i] * buffer[i];
    if (Math.sqrt(energy / buffer.length) < minRms) return null;

    const tauMin = Math.max(2, Math.floor(sampleRate / maxHz));
    const tauMax = Math.min(half - 1, Math.ceil(sampleRate / minHz));
    if (tauMax <= tauMin) return null;

    // 2. 差異函式：把聲波往後移 tau 格，看和原本差多少。
    //    差異最小的 tau 就是波形重複一次的長度（週期）。
    // 3. 累積平均正規化，避免誤選太小的 tau。
    const cmnd = new Float32Array(tauMax + 1);
    cmnd[0] = 1;
    let runningSum = 0;
    for (let tau = 1; tau <= tauMax; tau += 1) {
      let sum = 0;
      for (let i = 0; i < half; i += 1) {
        const delta = buffer[i] - buffer[i + tau];
        sum += delta * delta;
      }
      runningSum += sum;
      cmnd[tau] = runningSum > 0 ? (sum * tau) / runningSum : 1;
    }

    // 4. 找第一個低於門檻的谷底
    let tau = -1;
    for (let t = tauMin; t <= tauMax; t += 1) {
      if (cmnd[t] < threshold) {
        while (t + 1 <= tauMax && cmnd[t + 1] < cmnd[t]) t += 1;
        tau = t;
        break;
      }
    }
    if (tau === -1) return null;

    // 5. 拋物線內插，讓結果比「整數格」更精細
    let refined = tau;
    if (tau > 1 && tau < tauMax) {
      const a = cmnd[tau - 1];
      const b = cmnd[tau];
      const c = cmnd[tau + 1];
      const denom = a + c - 2 * b;
      if (denom !== 0) refined = tau + (a - c) / (2 * denom);
    }

    const hz = sampleRate / refined;
    if (!Number.isFinite(hz) || hz < minHz || hz > maxHz) return null;
    return { hz, clarity: 1 - cmnd[tau] };
  }

  /** 頻率 (Hz) → MIDI 音高數字（可帶小數；69 = A4 = 440 Hz） */
  function hzToMidi(hz) {
    return 69 + 12 * Math.log2(hz / 440);
  }

  /** MIDI 音高數字 → 頻率 (Hz) */
  function midiToHz(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /** MIDI 音高數字 → 音名，例如 69 → "A4" */
  function midiToName(midi) {
    const rounded = Math.round(midi);
    const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
    return `${name}${Math.floor(rounded / 12) - 1}`;
  }

  /** 和最接近的音差多少音分（100 音分 = 1 個半音） */
  function centsOff(midi) {
    return Math.round((midi - Math.round(midi)) * 100);
  }

  function median(values) {
    if (!values.length) return null;
    const sorted = Array.from(values).sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  const api = { detectPitch, hzToMidi, midiToHz, midiToName, centsOff, median };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VocaPitch = api;
})(typeof window !== "undefined" ? window : globalThis);
