// --- 例題 3 シミュレーション状態 ---
const state = {
  sysPowerOn: false,     // 設備メイン電源
  bootProgress: 0,       // 外部検査ユニット立ち上がり進捗 (0〜100%, 2.0秒で100%)
  x1UnitReady: false,    // 外部ユニットREADY信号 X1 (100%到達でON)
  rawX0Work: false,      // 光電センサ X0 生信号
  memX0: false,          // 入力リフレッシュ取込後 X0
  prevMemX0: false,      // 前スキャンの X0
  errNgActive: false,    // 検査NG発生フラグ (エラーA)
  errOtherActive: false, // 非常停止等その他エラー (エラーB: 通常false)

  // 演習スロット設定（初期状態はバグ入り！）
  slot1Ready: 'BYPASS',  // 急所①: 'BYPASS'(直結バグ) | 'A'(a接点:正解) | 'B'(b接点)
  slot2Detect: 'LEVEL',  // 急所②: 'LEVEL'(a接点連続加算バグ) | 'PULSE'(立上り↑:正解)
  slot3Coil: 'DOUBLE',   // 急所③: 'DOUBLE'(ダブルコイル後勝ちバグ) | 'OR_MERGE'(M1/M2統合:正解)

  scanTimeMs: 200,       // 初期は重たい無駄ループあり(200ms)
  lastScanTime: performance.now(),
  realWorkCount: 0,
  plcWorkCount: 0,
  memY0Run: false,       // コンベア運転許可 Y0
  memY1Alarm: false,     // 異常警報ランプ Y1
  workAnimX: 40,
  workMoving: false
};

// --- イベント登録 ---
function initEvents() {
  document.getElementById('btnSysPower').addEventListener('click', (e) => {
    state.sysPowerOn = !state.sysPowerOn;
    e.target.textContent = state.sysPowerOn ? '① 設備メイン電源 [ON]' : '① 設備メイン電源 [OFF]';
    e.target.classList.toggle('active', state.sysPowerOn);
    if (!state.sysPowerOn) {
      state.bootProgress = 0;
      state.x1UnitReady = false;
      state.errNgActive = false;
    }
  });

  document.getElementById('btnSendWork').addEventListener('click', () => {
    // コンベア停止中(Y0=OFF)はワーク自体が流れない
    if (!state.memY0Run) {
      const badge = document.getElementById('lineStatusBadge');
      badge.className = 'status-badge badge-warn';
      badge.textContent = 'コンベア停止中(Y0=OFF)のためワークを流せません！';
      return;
    }

    if (state.rawX0Work) return;
    state.rawX0Work = true;
    state.realWorkCount++;
    state.workMoving = true;
    state.workAnimX = 40;
    document.getElementById('ex3RealCnt').textContent = state.realWorkCount;

    // 35msの高速通過パルス
    setTimeout(() => {
      state.rawX0Work = false;
    }, 35);
  });


  document.getElementById('btnTriggerErr').addEventListener('click', () => {
    state.errNgActive = true;
  });

  document.getElementById('loopLoadSelect').addEventListener('change', (e) => {
    state.scanTimeMs = (e.target.value === 'HEAVY') ? 200 : 15;
  });

  document.getElementById('btnResetEx3').addEventListener('click', () => {
    state.realWorkCount = 0;
    state.plcWorkCount = 0;
    state.errNgActive = false;
    document.getElementById('ex3RealCnt').textContent = '0';
    document.getElementById('ex3PlcCnt').textContent = '0';
  });

  // スロット①〜③クリック切替
  document.getElementById('ex3Slot1').addEventListener('click', () => {
    const order = ['BYPASS', 'A', 'B'];
    state.slot1Ready = order[(order.indexOf(state.slot1Ready) + 1) % order.length];
    renderAll();
  });

  document.getElementById('ex3Slot2').addEventListener('click', () => {
    state.slot2Detect = (state.slot2Detect === 'LEVEL') ? 'PULSE' : 'LEVEL';
    renderAll();
  });

  document.getElementById('ex3Slot3').addEventListener('click', () => {
    state.slot3Coil = (state.slot3Coil === 'DOUBLE') ? 'OR_MERGE' : 'DOUBLE';
    renderAll();
  });

  // 模範解答セット
  document.getElementById('btnEx3Answer').addEventListener('click', () => {
    state.slot1Ready = 'A';
    state.slot2Detect = 'PULSE';
    state.slot3Coil = 'OR_MERGE';
    state.scanTimeMs = 15;
    document.getElementById('loopLoadSelect').value = 'LIGHT';
    renderAll();
  });
}

// --- PLC 1スキャンサイクル演算（上から下への実行順序） ---
function executePlcScan() {
  // 0. 入力リフレッシュ
  state.prevMemX0 = state.memX0;
  state.memX0 = state.rawX0Work;

  // 1段目: コンベア運転許可 Y0
  let readyCond = false;
  if (state.slot1Ready === 'BYPASS') readyCond = state.sysPowerOn; // 電源ON即運転（フライングバグ）
  else if (state.slot1Ready === 'A') readyCond = state.sysPowerOn && state.x1UnitReady;
  else if (state.slot1Ready === 'B') readyCond = state.sysPowerOn && !state.x1UnitReady;
  state.memY0Run = readyCond;

  // 2段目: ワークカウント [INC D0]
  // ※Y0運転中 かつ 外部検査ユニットがリンクアップ完了(X1=ON)していないと正常検出できない！
  if (state.memY0Run && state.x1UnitReady) {
    const detectTrigger = (state.slot2Detect === 'PULSE')
      ? (state.memX0 && !state.prevMemX0) // 立上りエッジ(↑)
      : state.memX0;                      // a接点連続ON
    if (detectTrigger) {
      state.plcWorkCount++;
      document.getElementById('ex3PlcCnt').textContent = state.plcWorkCount;
    }
  }

  // 3段目: 異常警報出力 Y1（ダブルコイルの挙動再現）
  if (state.slot3Coil === 'DOUBLE') {
    // 前半で OUT Y1 := errNgActive を評価し、
    // 後半の行で OUT Y1 := errOtherActive (false) が上書き（後勝ち）するため Y1 が消える！
    let tempY1 = state.errNgActive;
    tempY1 = state.errOtherActive; // 後勝ち上書き！
    state.memY1Alarm = tempY1;
  } else {
    // 内部リレー M1, M2 に受けて最後に OR で OUT Y1
    const m1 = state.errNgActive;
    const m2 = state.errOtherActive;
    state.memY1Alarm = m1 || m2;
  }

  renderAll();
}
// --- 全体UI・SVG描画更新 ---
function renderAll() {
  renderLineSvg();
  renderLadderSlots();
  renderFeedback();
}

// --- 左ペイン：ライン状態 SVG 更新 ---
function renderLineSvg() {
  // 立ち上がりプログレスバー
  const bar = document.getElementById('bootProgressBar');
  const bootTxt = document.getElementById('bootStatusText');
  bar.setAttribute('width', (260 * (state.bootProgress / 100)).toFixed(0));

  if (!state.sysPowerOn) {
    bar.setAttribute('fill', '#475569');
    bootTxt.textContent = '電源OFF (READY X1=0)';
    bootTxt.setAttribute('fill', '#94a3b8');
  } else if (state.x1UnitReady) {
    bar.setAttribute('fill', '#22c55e');
    bootTxt.textContent = 'リンクアップ完了! (X1=1)';
    bootTxt.setAttribute('fill', '#4ade80');
  } else {
    bar.setAttribute('fill', '#f59e0b');
    bootTxt.textContent = `起動中... ${Math.floor(state.bootProgress)}% (X1=0)`;
    bootTxt.setAttribute('fill', '#fbbf24');
  }

// コンベアベルトの破線アニメーション制御
document.getElementById('conveyorBeltLine').classList.toggle('conveyor-running', state.memY0Run);



  // ワークアニメーション表示
  const wBox = document.getElementById('workBox');
  wBox.style.opacity = state.workMoving ? '1' : '0';
  wBox.setAttribute('x', state.workAnimX);

  // 警報ランプ Y1
  const lamp = document.getElementById('lampAlarmY1');
  const alarmTxt = document.getElementById('alarmTextY1');
  if (state.memY1Alarm) {
    lamp.setAttribute('fill', '#ef4444');
    lamp.setAttribute('filter', 'drop-shadow(0 0 6px #ef4444)');
    alarmTxt.textContent = 'Y1 = ON (異常警報点灯!)';
    alarmTxt.setAttribute('fill', '#fca5a5');
  } else {
    lamp.setAttribute('fill', '#334155');
    lamp.removeAttribute('filter');
    alarmTxt.textContent = state.errNgActive
      ? 'Y1 = OFF (NG発生中なのに不点灯!)'
      : 'Y1 = OFF (消灯中)';
    alarmTxt.setAttribute('fill', state.errNgActive ? '#f59e0b' : '#94a3b8');
  }

  // 上部ステータスバッジ
  const badge = document.getElementById('lineStatusBadge');
  if (!state.sysPowerOn) {
    badge.className = 'status-badge badge-warn';
    badge.textContent = '停止中（まず①設備メイン電源をONにしてください）';
  } else if (state.memY0Run && !state.x1UnitReady) {
    badge.className = 'status-badge badge-err';
    badge.textContent = '異常：ユニット未起動のままコンベアがフライング運転！';
  } else if (state.memY0Run) {
    badge.className = 'status-badge badge-ok';
    badge.textContent = '正常運転中（ユニットリンクアップ完了・検査可能）';
  } else {
    badge.className = 'status-badge badge-warn';
    badge.textContent = '立ち上がり待機中（約2秒後に自動運転開始）';
  }
}

// --- 右ペイン：ラダー図スロット描画 ---
function renderLadderSlots() {
  // 急所①: X1(READY)
  const s1 = document.getElementById('ex3Slot1Sym');
  const c1 = state.memY0Run ? '#22c55e' : '#cbd5e1';
  if (state.slot1Ready === 'BYPASS') {
    s1.innerHTML = `
      <line x1="65" y1="36" x2="141" y2="36" stroke="${state.sysPowerOn ? '#ef4444' : '#64748b'}" stroke-width="2.5"/>
      <text x="74" y="46" fill="#fca5a5" font-size="9.5" font-family="monospace">直結(待ちなし)</text>
    `;
  } else if (state.slot1Ready === 'A') {
    s1.innerHTML = `
      <line x1="65" y1="36" x2="96" y2="36" stroke="${c1}" stroke-width="2.5"/>
      <line x1="110" y1="36" x2="141" y2="36" stroke="${c1}" stroke-width="2.5"/>
      <line x1="96" y1="29" x2="96" y2="43" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="110" y1="29" x2="110" y2="43" stroke="#cbd5e1" stroke-width="2"/>
      ${state.x1UnitReady ? '<line x1="96" y1="36" x2="110" y2="36" stroke="#22c55e" stroke-width="3"/>' : ''}
    `;
  } else {
    s1.innerHTML = `
      <line x1="65" y1="36" x2="96" y2="36" stroke="${c1}" stroke-width="2.5"/>
      <line x1="110" y1="36" x2="141" y2="36" stroke="${c1}" stroke-width="2.5"/>
      <line x1="96" y1="29" x2="96" y2="43" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="110" y1="29" x2="110" y2="43" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="94" y1="43" x2="112" y2="29" stroke="#f59e0b" stroke-width="2"/>
    `;
  }

  document.getElementById('r1_L2').classList.toggle('on', state.memY0Run);
  document.getElementById('r1_L3').classList.toggle('on', state.memY0Run);
  document.getElementById('glowEx3Y0').style.opacity = state.memY0Run ? '0.85' : '0';

  // 2段目
  document.getElementById('r2_Y0_bar').style.opacity = state.memY0Run ? '1' : '0';
  document.getElementById('r2_L2').classList.toggle('on', state.memY0Run);

  const s2 = document.getElementById('ex3Slot2Sym');
  if (state.slot2Detect === 'LEVEL') {
    s2.innerHTML = `
      <line x1="105" y1="100" x2="138" y2="100" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="154" y1="100" x2="189" y2="100" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="138" y1="93" x2="138" y2="107" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="154" y1="93" x2="154" y2="107" stroke="#cbd5e1" stroke-width="2"/>
      <text x="115" y="115" fill="#fca5a5" font-size="9" font-family="monospace">a接点(連続加算)</text>
    `;
  } else {
    s2.innerHTML = `
      <line x1="105" y1="100" x2="138" y2="100" stroke="#22c55e" stroke-width="2"/>
      <line x1="154" y1="100" x2="189" y2="100" stroke="#22c55e" stroke-width="2"/>
      <line x1="138" y1="93" x2="138" y2="107" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="154" y1="93" x2="154" y2="107" stroke="#cbd5e1" stroke-width="2"/>
      <text x="142" y="104" fill="#38bdf8" font-size="11" font-weight="bold">↑</text>
      <text x="115" y="115" fill="#4ade80" font-size="9" font-family="monospace">立上りパルス(↑)</text>
    `;
  }

  // 急所③: ダブルコイル(NG) vs OR並列統合(OK) の実ラダー記号描画
  const s3 = document.getElementById('ex3Slot3Sym');
  if (state.slot3Coil === 'DOUBLE') {
    const ngColor = state.errNgActive ? '#22c55e' : '#64748b';
    s3.innerHTML = `
      <!-- 上段：検査NG -> OUT Y1 -->
      <text x="72" y="168" class="svg-label" fill="#fca5a5">検査NG</text>
      <line x1="20" y1="180" x2="82" y2="180" stroke="#22c55e" stroke-width="2"/>
      <line x1="82" y1="173" x2="82" y2="187" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="96" y1="173" x2="96" y2="187" stroke="#cbd5e1" stroke-width="2"/>
      ${state.errNgActive ? '<line x1="82" y1="180" x2="96" y2="180" stroke="#22c55e" stroke-width="3"/>' : ''}
      <line x1="96" y1="180" x2="345" y2="180" stroke="${ngColor}" stroke-width="2"/>
      <text x="335" y="168" class="svg-label" fill="#fca5a5">Y1 (警報)</text>
      <path d="M 350 173 Q 342 180 350 187" stroke="#cbd5e1" stroke-width="2" fill="none"/>
      <path d="M 372 173 Q 380 180 372 187" stroke="#cbd5e1" stroke-width="2" fill="none"/>
      <line x1="376" y1="180" x2="440" y2="180" stroke="${ngColor}" stroke-width="2"/>
      <text x="155" y="175" fill="#fca5a5" font-size="10" font-family="monospace">← ここでONにしても…</text>

      <!-- 下段：他異常 -> OUT Y1 (後勝ち上書き！) -->
      <text x="72" y="213" class="svg-label" fill="#fca5a5">他異常</text>
      <line x1="20" y1="225" x2="82" y2="225" stroke="#22c55e" stroke-width="2"/>
      <line x1="82" y1="218" x2="82" y2="232" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="96" y1="218" x2="96" y2="232" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="96" y1="225" x2="345" y2="225" stroke="#64748b" stroke-width="2"/>
      <text x="335" y="213" class="svg-label" fill="#ef4444" font-weight="bold">Y1 (重複!)</text>
      <path d="M 350 218 Q 342 225 350 232" stroke="#ef4444" stroke-width="2" fill="none"/>
      <path d="M 372 218 Q 380 225 372 232" stroke="#ef4444" stroke-width="2" fill="none"/>
      <line x1="376" y1="225" x2="440" y2="225" stroke="#64748b" stroke-width="2"/>
      <text x="155" y="220" fill="#f87171" font-size="10" font-family="monospace">← 後勝ちOFFで上書き！</text>
    `;
  } else {
    const ngColor = state.errNgActive ? '#22c55e' : '#64748b';
    const outColor = state.memY1Alarm ? '#22c55e' : '#64748b';
    s3.innerHTML = `
      <!-- 上段ブランチ：検査NG -->
      <text x="72" y="168" class="svg-label" fill="#4ade80">検査NG</text>
      <line x1="20" y1="180" x2="82" y2="180" stroke="#22c55e" stroke-width="2"/>
      <line x1="82" y1="173" x2="82" y2="187" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="96" y1="173" x2="96" y2="187" stroke="#cbd5e1" stroke-width="2"/>
      ${state.errNgActive ? '<line x1="82" y1="180" x2="96" y2="180" stroke="#22c55e" stroke-width="3"/>' : ''}
      <line x1="96" y1="180" x2="145" y2="180" stroke="${ngColor}" stroke-width="2"/>

      <!-- 下段OR並列ブランチ：他異常 -->
      <path d="M 55 180 L 55 225 L 82 225" stroke="#22c55e" stroke-width="2" fill="none"/>
      <text x="72" y="213" class="svg-label" fill="#cbd5e1">他異常</text>
      <line x1="82" y1="218" x2="82" y2="232" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="96" y1="218" x2="96" y2="232" stroke="#cbd5e1" stroke-width="2"/>
      <path d="M 96 225 L 145 225 L 145 180" stroke="#64748b" stroke-width="2" fill="none"/>

      <!-- OR合流 -> 単一の Y1 コイル -->
      <line x1="145" y1="180" x2="345" y2="180" stroke="${outColor}" stroke-width="2.5"/>
      <text x="330" y="168" class="svg-label" fill="#4ade80" font-weight="bold">Y1 (警報・1箇所)</text>
      <path d="M 350 173 Q 342 180 350 187" stroke="#cbd5e1" stroke-width="2" fill="none"/>
      <path d="M 372 173 Q 380 180 372 187" stroke="#cbd5e1" stroke-width="2" fill="none"/>
      ${state.memY1Alarm ? '<circle cx="361" cy="180" r="8" fill="#ef4444" opacity="0.85"/>' : ''}
      <line x1="376" y1="180" x2="440" y2="180" stroke="${outColor}" stroke-width="2.5"/>
      <text x="165" y="205" fill="#4ade80" font-size="10" font-family="monospace">OR並列で1つのY1コイルに集約！</text>
    `;
  }
}

// --- フィードバック判定 ---
function renderFeedback() {
  const fb = document.getElementById('ex3FeedbackBox');
  const allFixed = (
    state.slot1Ready === 'A' &&
    state.slot2Detect === 'PULSE' &&
    state.slot3Coil === 'OR_MERGE' &&
    state.scanTimeMs <= 20
  );

  if (state.errNgActive && !state.memY1Alarm) {
    fb.className = 'feedback-box danger';
    fb.innerHTML = `
      <strong>🚨 【ダブルコイルの罠（後勝ち上書き）発生中！】</strong><br>
      検査NGが発生しているのに警報ランプ <code>Y1</code> が点灯しません！上の段で <code>Y1</code> をONにしても、下の段の <code>OUT Y1</code> がOFFで上書きしているためです。<strong>③警報出力回路</strong> をクリックして <strong>M1/M2統合</strong> に修正してください。
    `;
  } else if (state.memY0Run && !state.x1UnitReady) {
    fb.className = 'feedback-box danger';
    fb.innerHTML = `
      <strong>⚠️ 【立ち上がりタイムラグ無視（フライング運転）！】</strong><br>
      外部検査ユニットのリンクアップ（約2.0秒）が完了する前にコンベアが動き出しています！<strong>①X1(READY)</strong> をクリックして <strong>a接点</strong> に設定してください。
    `;
  } else if (allFixed) {
    fb.className = 'feedback-box success';
    fb.innerHTML = `
      <strong>✅ 【全バグ修正完了！安定稼働ライン達成】</strong><br>
      ①ユニット起動待ち（X1 a接点）、②軽快スキャン＋立上りパルス検出（↑）、③内部リレー（M1/M2）によるダブルコイル解消のすべてが揃いました！高速ワーク通過も検査NG警報も確実に動作します。
    `;
  } else {
    fb.className = 'feedback-box';
    fb.innerHTML = `
      <strong>【デバッグ課題】</strong><br>
      1. <strong>①X1(READY)</strong>：ユニット起動完了（約2秒後）を待つ接点を選択<br>
      2. <strong>②X0(検出方式)</strong>：「立上りパルス(↑)」を選び、左上「メインスキャン負荷」も<strong>軽快処理(15ms)</strong>へ変更<br>
      3. <strong>③警報出力回路</strong>：<code>Y1</code> の<strong>ダブルコイル</strong>を内部リレー統合へ修正
    `;
  }
}

// --- メインタイマーループ ---
let prevFrameTime = performance.now();

function mainLoop(now) {
  const dt = now - prevFrameTime;
  prevFrameTime = now;

  // 外部ユニット立ち上がり進行（2000msで100%）
  if (state.sysPowerOn && state.bootProgress < 100) {
    state.bootProgress = Math.min(100, state.bootProgress + (dt / 2000) * 100);
    if (state.bootProgress >= 100) {
      state.x1UnitReady = true;
    }
  }

  // ワーク移動アニメーション
  if (state.workMoving) {
    state.workAnimX += (dt / 1000) * 650;
    if (state.workAnimX > 420) {
      state.workMoving = false;
    }
  }

  // PLC スキャンサイクル実行判定
  if (now - state.lastScanTime >= state.scanTimeMs) {
    executePlcScan();
    state.lastScanTime = now;
  } else {
    renderLineSvg();
  }

  requestAnimationFrame(mainLoop);
}

// 初期化・開始
initEvents();
renderAll();
requestAnimationFrame(mainLoop);
