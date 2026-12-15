// --- 例題 2 シミュレーション状態 ---
const state = {
  lightBeamOk: true,     // ライトカーテン受光状態 (true=安全・出力ON, false=遮光・出力OFF)
  x1StartPb: false,      // 起動押しボタン X1
  wireMode: 'NONE',      // 'NONE' (未接続) | 'DIRECT' (X0直結:同電位NG) | 'RELAY' (中継リレー変換:OK)
  slot2: 'OPEN',         // ラダー②: センサ入力 X0 の接点 ('OPEN' | 'A' | 'B') -> 正解: 'A'
  slot3: 'OPEN',         // ラダー③: 安全条件 M0 の接点 ('OPEN' | 'A' | 'B') -> 正解: 'A'
  memX0: false,          // PLC内部メモリ X0
  memM0: false,          // 安全正常フラグ M0
  memY0: false           // 機械運転出力 Y0
};

// --- イベント登録 ---
function initEvents() {
  // ライトカーテン受光/遮光トグル
  document.getElementById('btnLightBeam').addEventListener('click', (e) => {
    state.lightBeamOk = !state.lightBeamOk;
    e.target.textContent = state.lightBeamOk
      ? 'ライトカーテン状態：受光中（安全・出力ON）'
      : 'ライトカーテン状態：遮光！（人侵入・出力OFF）';
    e.target.classList.toggle('active', state.lightBeamOk);
    e.target.classList.toggle('blocked', !state.lightBeamOk);
    evaluateAll();
  });

  // 起動PB (X1)
  const btnX1 = document.getElementById('btnStartRun');
  btnX1.addEventListener('mousedown', () => { state.x1StartPb = true; evaluateAll(); });
  btnX1.addEventListener('mouseup', () => { state.x1StartPb = false; evaluateAll(); });
  btnX1.addEventListener('mouseleave', () => { state.x1StartPb = false; evaluateAll(); });

  // 配線方法①のクリック切替
  document.getElementById('wireDesignSlot').addEventListener('click', () => {
    const order = ['NONE', 'DIRECT', 'RELAY'];
    state.wireMode = order[(order.indexOf(state.wireMode) + 1) % order.length];
    evaluateAll();
  });

  // ラダー接点②・③のクリック切替
  const cycleSlot = (key) => {
    const order = ['OPEN', 'A', 'B'];
    state[key] = order[(order.indexOf(state[key]) + 1) % order.length];
    evaluateAll();
  };
  document.getElementById('slot2Group').addEventListener('click', () => cycleSlot('slot2'));
  document.getElementById('slot3Group').addEventListener('click', () => cycleSlot('slot3'));

  // 模範解答セット
  document.getElementById('btnEx2Answer').addEventListener('click', () => {
    state.wireMode = 'RELAY';
    state.slot2 = 'A';
    state.slot3 = 'A';
    evaluateAll();
  });
}

function evalContact(mode, bitVal) {
  if (mode === 'A') return bitVal;
  if (mode === 'B') return !bitVal;
  return false;
}

// --- 全体評価 ---
function evaluateAll() {
  // 1. 物理配線層：PNP出力(+24V) と 既存PLC(S/S=+24V) の成立判定
  if (state.wireMode === 'RELAY') {
    // 中継リレー(CR)のコイルをPNP出力で駆動し、CRのa接点でX0を0Vへ落とす -> 極性変換成功！
    state.memX0 = state.lightBeamOk;
  } else {
    // 'NONE' または 'DIRECT'（+24V同士の同電位でフォトカプラに電流が流れない）
    state.memX0 = false;
  }

  // 2. ラダー論理層
  const slot2Pass = evalContact(state.slot2, state.memX0);
  state.memM0 = slot2Pass;

  const slot3Pass = evalContact(state.slot3, state.memM0);
  state.memY0 = slot3Pass && (state.x1StartPb || state.memY0);

  renderHardwareSvg();
  renderLadderSvg(slot2Pass, slot3Pass);
  updateFeedback();
}

// --- 左ペイン：物理配線 SVG 更新 ---
function renderHardwareSvg() {
  const outTxt = document.getElementById('sensorOutText');
  outTxt.textContent = state.lightBeamOk ? '黒線 = +24V' : '黒線 = 0V(遮断)';
  outTxt.setAttribute('fill', state.lightBeamOk ? '#4ade80' : '#f87171');

  const g = document.getElementById('wireSlotGraphics');
  const pnpActive = state.lightBeamOk;

  if (state.wireMode === 'NONE') {
    g.innerHTML = `
      <text x="234" y="165" fill="#94a3b8" font-size="11" font-family="monospace">未接続</text>
    `;
  } else if (state.wireMode === 'DIRECT') {
    // PNP黒線(+24V)をそのままX0へ直結 -> S/Sも+24Vなので同電位で流れない！
    g.innerHTML = `
      <line x1="200" y1="155" x2="325" y2="155" stroke="${pnpActive ? '#ef4444' : '#475569'}" stroke-width="3"/>
      <text x="220" y="148" fill="#fca5a5" font-size="10" font-family="monospace">X0へ直結</text>
      <text x="218" y="175" fill="#f87171" font-size="10" font-family="monospace">同電位(+24V)!</text>
    `;
  } else {
    // 中継リレー(CR)による極性変換: PNP(+24V)->CRコイル->0V、CRのa接点でX0と0Vを接続
    const coilColor = pnpActive ? '#22c55e' : '#64748b';
    g.innerHTML = `
      <line x1="200" y1="150" x2="225" y2="150" stroke="${pnpActive ? '#ef4444' : '#475569'}" stroke-width="2.5"/>
      <rect x="225" y="141" width="24" height="18" rx="2" fill="#0f172a" stroke="${coilColor}" stroke-width="1.5"/>
      <text x="229" y="153" fill="${coilColor}" font-size="9" font-family="monospace">CR</text>
      <line x1="237" y1="159" x2="237" y2="240" stroke="#3b82f6" stroke-width="2"/>
      <line x1="265" y1="155" x2="325" y2="155" stroke="${pnpActive ? '#3b82f6' : '#475569'}" stroke-width="2.5"/>
      <line x1="265" y1="155" x2="265" y2="240" stroke="#3b82f6" stroke-width="2"/>
      <text x="222" y="193" fill="#4ade80" font-size="9.5" font-family="monospace">リレー極性変換</text>
    `;
  }

  // PLC内部LED & メモリ
  const led = document.getElementById('plcLedX0');
  led.setAttribute('fill', state.memX0 ? '#22c55e' : '#334155');
  const valTxt = document.getElementById('memX0Val');
  valTxt.textContent = state.memX0 ? '1' : '0';
  valTxt.setAttribute('fill', state.memX0 ? '#4ade80' : '#f87171');

  // 上部ステータスバッジ
  const hwBadge = document.getElementById('hwStatusBadge');
  if (state.wireMode === 'DIRECT') {
    hwBadge.className = 'status-badge badge-err';
    hwBadge.textContent = '配線NG：S/S(+24V)とPNP(+24V)が同電位で動作しません！';
  } else if (state.wireMode === 'RELAY') {
    hwBadge.className = 'status-badge badge-ok';
    hwBadge.textContent = '配線OK：中継リレー(CR)でNPNシンク入力へ変換完了';
  } else {
    hwBadge.className = 'status-badge badge-warn';
    hwBadge.textContent = '配線①をクリックして接続方法を選択してください';
  }
}

// --- 右ペイン：ラダー図更新 ---
function drawSlotSymbol(containerId, mode, isConductive, cx, cy) {
  const g = document.getElementById(containerId);
  const strokeColor = isConductive ? '#22c55e' : '#cbd5e1';

  if (mode === 'OPEN') {
    g.innerHTML = `
      <line x1="${cx - 28}" y1="${cy}" x2="${cx - 10}" y2="${cy}" stroke="#64748b" stroke-width="2"/>
      <line x1="${cx + 10}" y1="${cy}" x2="${cx + 28}" y2="${cy}" stroke="#64748b" stroke-width="2"/>
      <text x="${cx - 12}" y="${cy + 4}" fill="#f59e0b" font-size="9.5" font-family="monospace">未設定</text>
    `;
  } else if (mode === 'A') {
    g.innerHTML = `
      <line x1="${cx - 28}" y1="${cy}" x2="${cx - 6}" y2="${cy}" stroke="${strokeColor}" stroke-width="2.5"/>
      <line x1="${cx + 6}" y1="${cy}" x2="${cx + 28}" y2="${cy}" stroke="${strokeColor}" stroke-width="2.5"/>
      <line x1="${cx - 6}" y1="${cy - 7}" x2="${cx - 6}" y2="${cy + 7}" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="${cx + 6}" y1="${cy - 7}" x2="${cx + 6}" y2="${cy + 7}" stroke="#cbd5e1" stroke-width="2"/>
      ${isConductive ? `<line x1="${cx - 6}" y1="${cy}" x2="${cx + 6}" y2="${cy}" stroke="#22c55e" stroke-width="3"/>` : ''}
    `;
  } else {
    g.innerHTML = `
      <line x1="${cx - 28}" y1="${cy}" x2="${cx - 6}" y2="${cy}" stroke="${strokeColor}" stroke-width="2.5"/>
      <line x1="${cx + 6}" y1="${cy}" x2="${cx + 28}" y2="${cy}" stroke="${strokeColor}" stroke-width="2.5"/>
      <line x1="${cx - 6}" y1="${cy - 7}" x2="${cx - 6}" y2="${cy + 7}" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="${cx + 6}" y1="${cy - 7}" x2="${cx + 6}" y2="${cy + 7}" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="${cx - 8}" y1="${cy + 7}" x2="${cx + 8}" y2="${cy - 7}" stroke="${strokeColor}" stroke-width="2"/>
      ${isConductive ? `<line x1="${cx - 6}" y1="${cy}" x2="${cx + 6}" y2="${cy}" stroke="#22c55e" stroke-width="3"/>` : ''}
    `;
  }
}

function renderLadderSvg(slot2Pass, slot3Pass) {
  drawSlotSymbol('slot2Symbol', state.slot2, slot2Pass, 106, 40);
  drawSlotSymbol('slot3Symbol', state.slot3, slot3Pass, 96, 105);

  const setOn = (id, flag) => document.getElementById(id).classList.toggle('on', flag);
  const showBar = (id, flag) => { document.getElementById(id).style.opacity = flag ? '1' : '0'; };

  // 1段目
  setOn('r1_L2', state.memM0);
  setOn('r1_L3', state.memM0);
  document.getElementById('glowM0').style.opacity = state.memM0 ? '0.85' : '0';

  // 2段目
  setOn('r2_L2', slot3Pass);
  setOn('r2_X1_in', slot3Pass);
  showBar('r2_X1_bar', state.x1StartPb);
  setOn('r2_X1_out', slot3Pass && state.x1StartPb);

  setOn('r2_Y0_in', slot3Pass);
  showBar('r2_Y0_bar', state.memY0);
  setOn('r2_Y0_out', slot3Pass && state.memY0);

  setOn('r2_L3', state.memY0);
  setOn('r2_L4', state.memY0);
  document.getElementById('glowY0').style.opacity = state.memY0 ? '0.85' : '0';
}

// --- フィードバック判定 ---
function updateFeedback() {
  const fb = document.getElementById('ex2FeedbackBox');
  const isComplete = (state.wireMode === 'RELAY' && state.slot2 === 'A' && state.slot3 === 'A');

  if (!state.lightBeamOk && state.memY0) {
    // 危険：ライトカーテンが遮光されているのに機械運転(Y0)が動いている！
    fb.className = 'feedback-box danger';
    fb.innerHTML = `
      <strong>🚨 【重大安全違反：遮光時に機械が停止しません！】</strong><br>
      安全ライトカーテンが遮光（危険状態）になっているのに、<code>Y0（機械運転）</code> がONになっています！<br>
      安全機器は「受光正常（X0=1）のときだけ通電を許可する（<strong>a接点</strong>）」で受けないと、遮光時や断線時に機械を止められません。
    `;
  } else if (state.wireMode === 'DIRECT') {
    fb.className = 'feedback-box danger';
    fb.innerHTML = `
      <strong>⚠️ 【極性不一致：PNP出力をシンク入力へ直結しています】</strong><br>
      既存PLCの <code>S/S</code> は <code>+24V</code> に固定されているため、PNPセンサから出た <code>+24V</code> を <code>X0</code> に直結しても電位差ゼロで入力が入りません。<strong>①配線方法</strong> をクリックして <strong>中継リレー(CR)による極性変換</strong> に切り替えてください。
    `;
  } else if (isComplete) {
    fb.className = 'feedback-box success';
    fb.innerHTML = `
      <strong>✅ 【混在ライン設計 完了！】</strong><br>
      ①中継リレー（CR）でPNP(+24V)をNPNシンク入力(0V落とし)へ変換し、②・③をともに <strong>a接点</strong> とすることで、受光正常時のみ運転許可（M0）が出て、遮光や断線時には即座に機械（Y0）が停止する安全な回路が完成しました！
    `;
  } else {
    fb.className = 'feedback-box';
    fb.innerHTML = `
      <strong>【設計のヒント】</strong><br>
      既存のPLCは <code>S/S = +24V</code>（シンク入力）に固定されているため、<code>X0</code> 端子を <code>0V</code> に落とさないと入力がONしません。一方、海外製PNPセンサは受光（安全）時に <code>+24V</code> を出力します。<br>
      左の <strong>①配線方法</strong> と右の接点 <strong>②・③</strong> をクリックして、遮光時に安全停止する回路を完成させてください。
    `;
  }
}

// 初期化
initEvents();
evaluateAll();
