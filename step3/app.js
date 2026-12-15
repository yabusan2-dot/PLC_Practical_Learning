// --- Step 3 シミュレーション状態 ---
const state = {
  scanTimeMs: 20,         // 模擬スキャンタイム (ms)
  rawX0: false,           // 物理センサの生信号 (X0)
  memX0: false,           // 入力リフレッシュで取り込んだ内部メモリ X0
  prevMemX0: false,       // 前スキャンの X0 (立ち上がり検出用)
  memY0: false,           // 出力 Y0
  actualPassCount: 0,     // 実際にワークが通過した回数
  plcDetectCount: 0,      // PLCが立ち上がり検出(INC D0)できた回数
  lastScanTime: performance.now(),
  scanFlashFrames: 0,     // スキャン実行瞬間の視覚ハイライト用
  history: []             // Canvas波形履歴
};

// --- イベント登録 ---
function initEvents() {
  const slider = document.getElementById('scanSlider');
  slider.addEventListener('input', (e) => {
    setScanTime(Number(e.target.value));
  });

  document.getElementById('btnPresetFast').addEventListener('click', () => setScanTime(20));
  document.getElementById('btnPresetHeavy').addEventListener('click', () => setScanTime(250));

  document.getElementById('btnPulse30').addEventListener('click', () => triggerWorkPulse(30));
  document.getElementById('btnPulse100').addEventListener('click', () => triggerWorkPulse(100));

  document.getElementById('btnResetCount').addEventListener('click', () => {
    state.actualPassCount = 0;
    state.plcDetectCount = 0;
    updateCounterUI();
  });
}

function setScanTime(ms) {
  state.scanTimeMs = ms;
  document.getElementById('scanSlider').value = ms;
  document.getElementById('scanTimeLabel').textContent = ms + ' ms';

  const loadTxt = document.getElementById('heavyLoadText');
  const badge = document.getElementById('scanHealthBadge');
  if (ms >= 100) {
    loadTxt.textContent = '重たいループ処理中! (遅延大)';
    loadTxt.setAttribute('fill', '#f59e0b');
    badge.className = 'status-badge badge-warn';
    badge.textContent = `スキャン肥大化 (${ms}ms) ：短パルス取りこぼし危険！`;
  } else {
    loadTxt.textContent = '軽快 (実機なら1ms以下)';
    loadTxt.setAttribute('fill', '#94a3b8');
    badge.className = 'status-badge badge-ok';
    badge.textContent = '高速スキャン中 (応答良好)';
  }
}

// --- 物理ワーク通過パルス発生 ---
function triggerWorkPulse(durationMs) {
  if (state.rawX0) return; // 連続押下防止
  state.rawX0 = true;
  state.actualPassCount++;
  updateRawX0UI();
  updateCounterUI();

  setTimeout(() => {
    state.rawX0 = false;
    updateRawX0UI();
  }, durationMs);
}

function updateRawX0UI() {
  const txt = document.getElementById('rawX0Text');
  txt.textContent = state.rawX0 ? '生信号: ON (通過中)' : '生信号: OFF';
  txt.setAttribute('fill', state.rawX0 ? '#38bdf8' : '#94a3b8');
}

function updateCounterUI() {
  const missed = Math.max(0, state.actualPassCount - state.plcDetectCount);
  document.getElementById('actualPassCnt').textContent = state.actualPassCount;
  document.getElementById('plcDetectCnt').textContent = state.plcDetectCount;
  document.getElementById('missedCnt').textContent = missed;
}

// --- PLC 1スキャンサイクル実行 ---
function executePlcScan() {
  // 1. 入力リフレッシュ（この瞬間の生信号だけをメモリに取り込む）
  state.prevMemX0 = state.memX0;
  state.memX0 = state.rawX0;

  // 2. プログラム演算
  // 1段目: Y0 := X0
  state.memY0 = state.memX0;
  // 2段目: 立上りエッジ検出 (LDP X0 -> INC D0)
  const risingEdge = state.memX0 && !state.prevMemX0;
  if (risingEdge) {
    state.plcDetectCount++;
    updateCounterUI();
  }

  // 3. 出力リフレッシュ & UI更新
  state.scanFlashFrames = 4;
  updateLogicViews(risingEdge);
}

// --- 右ペイン：ラダー・ニモニック更新 ---
function updateLogicViews(risingEdge) {
  document.getElementById('lad_X0_bar').style.opacity = state.memX0 ? '1' : '0';
  document.getElementById('lad_r1_L2').classList.toggle('on', state.memY0);
  document.getElementById('lad_r1_L3').classList.toggle('on', state.memY0);
  document.getElementById('lad_Y0_glow').style.opacity = state.memY0 ? '0.85' : '0';

  document.getElementById('lad_r2_L2').classList.toggle('on', risingEdge);
  document.getElementById('lad_r2_L3').classList.toggle('on', risingEdge);

  const setMnem = (idx, active, label) => {
    document.getElementById('mnem' + idx).classList.toggle('on', active);
    document.getElementById('mVal' + idx).textContent = label;
  };
  setMnem(0, state.memX0, state.memX0 ? 'ON' : 'OFF');
  setMnem(1, state.memY0, state.memY0 ? 'ON' : 'OFF');
  setMnem(2, risingEdge, risingEdge ? 'PLS!' : 'OFF');
  setMnem(3, risingEdge, `D0=${state.plcDetectCount}`);
}

// --- SVGフェーズ枠ハイライト & Canvas波形描画ループ ---
const canvas = document.getElementById('timingCanvas');
const ctx = canvas.getContext('2d');

function mainLoop(now) {
  if (now - state.lastScanTime >= state.scanTimeMs) {
    executePlcScan();
    state.lastScanTime = now;
  }

  // スキャン実行瞬間のSVG枠フラッシュ演出
  const isFlashing = state.scanFlashFrames > 0;
  ['boxPhase1', 'boxPhase2', 'boxPhase3'].forEach(id => {
    document.getElementById(id).setAttribute('stroke', isFlashing ? '#f59e0b' : '#64748b');
  });

  // 波形データ蓄積
  state.history.push({
    rawX0: state.rawX0 ? 1 : 0,
    memY0: state.memY0 ? 1 : 0,
    scanTick: state.scanFlashFrames === 4 // 立ち上がりフレームのみ縦線描画
  });
  if (state.scanFlashFrames > 0) state.scanFlashFrames--;
  if (state.history.length > 440) state.history.shift();

  drawTimingChart();
  requestAnimationFrame(mainLoop);
}

function drawTimingChart() {
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const leftMargin = 165;
  const plotW = w - leftMargin - 20;
  const stepX = plotW / 440;

  ctx.font = '12px monospace';
  ctx.fillStyle = '#f59e0b';
  ctx.fillText('入力リフレッシュ点', 12, 26);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('物理センサ X0 (生信号)', 12, 72);
  ctx.fillStyle = '#4ade80';
  ctx.fillText('PLC内部認識 / Y0出力', 12, 122);

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  [44, 94].forEach(y => {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  });

  for (let i = 1; i < state.history.length; i++) {
    const prev = state.history[i - 1];
    const curr = state.history[i];
    const x0 = leftMargin + (i - 1) * stepX;
    const x1 = leftMargin + i * stepX;

    // スキャン実行点（オレンジ縦線）
    if (curr.scanTick) {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x1, 8); ctx.lineTo(x1, h - 8); ctx.stroke();
    }

    // 生信号 X0 (y: 82=OFF, 54=ON)
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const y1Prev = prev.rawX0 ? 54 : 82;
    const y1Curr = curr.rawX0 ? 54 : 82;
    ctx.moveTo(x0, y1Prev); ctx.lineTo(x1, y1Prev); ctx.lineTo(x1, y1Curr);
    ctx.stroke();

    // PLC認識・Y0出力 (y: 132=OFF, 104=ON)
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const y0Prev = prev.memY0 ? 104 : 132;
    const y0Curr = curr.memY0 ? 104 : 132;
    ctx.moveTo(x0, y0Prev); ctx.lineTo(x1, y0Prev); ctx.lineTo(x1, y0Curr);
    ctx.stroke();
  }
}

// 初期化・開始
initEvents();
setScanTime(20);
requestAnimationFrame(mainLoop);
