// --- 例題 1 シミュレーション状態 ---
const state = {
  // 入力状態
  x0PowerOk: true,     // X0: メイン電源・安全(NC) 正常=true [Eキー]
  x1Brake: false,      // X1: ブレーキ踏込 [Bキー長押し]
  x2StartPb: false,    // X2: スタートボタン [Sキー長押し]
  x3DriveReq: false,   // X3: シフト「D」駆動指令 [Dキートグル]

  // 急所スロット設定: 'OPEN' (未接続) | 'A' (a接点) | 'B' (b接点)
  slot1: 'OPEN',       // 急所①: 起動条件のブレーキ X1 (正解: 'A')
  slot2: 'OPEN',       // 急所②: Dレンジ始動禁止インターロック X3 (正解: 'B')
  slot3: 'OPEN',       // 急所③: ロック解除の前提条件 Y0 (正解: 'A')
  slot4: 'OPEN',       // 急所④: モータ駆動のロック解除確認 Y1 (正解: 'A')

  // 出力状態
  y0Ready: false,      // Y0: システム起動完了 (自己保持)
  y1Unlock: false,     // Y1: 機械ロック・駐車ブレーキ解除 (Y0が生きている間保持)
  y2Motor: false       // Y2: 駆動モータ出力
};

// --- イベント登録（マウス ＆ キーボード対応） ---
function initEvents() {
  const toggleX0 = () => {
    state.x0PowerOk = !state.x0PowerOk;
    const btn = document.getElementById('btnToggleX0');
    btn.textContent = state.x0PowerOk
      ? 'X0: 電源/安全(NC) [Eキー]'
      : 'X0: 電源/安全(NC) [遮断!] [Eキー]';
    btn.classList.toggle('active', state.x0PowerOk);
    evaluateAll();
  };

  const toggleX3 = () => {
    state.x3DriveReq = !state.x3DriveReq;
    const btn = document.getElementById('btnToggleX3');
    btn.textContent = state.x3DriveReq
      ? 'X3: シフト「D」指令 [ON] [Dキー]'
      : 'X3: シフト「D」指令 [OFF] [Dキー]';
    btn.classList.toggle('active', state.x3DriveReq);
    evaluateAll();
  };

  document.getElementById('btnToggleX0').addEventListener('click', toggleX0);
  document.getElementById('btnToggleX3').addEventListener('click', toggleX3);

  const btnX1 = document.getElementById('btnHoldX1');
  btnX1.addEventListener('mousedown', () => { state.x1Brake = true; evaluateAll(); });
  btnX1.addEventListener('mouseup', () => { state.x1Brake = false; evaluateAll(); });
  btnX1.addEventListener('mouseleave', () => { state.x1Brake = false; evaluateAll(); });

  const btnX2 = document.getElementById('btnHoldX2');
  btnX2.addEventListener('mousedown', () => { state.x2StartPb = true; evaluateAll(); });
  btnX2.addEventListener('mouseup', () => { state.x2StartPb = false; evaluateAll(); });
  btnX2.addEventListener('mouseleave', () => { state.x2StartPb = false; evaluateAll(); });

  // キーボード操作 (E / B / S / D)
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'e') toggleX0();
    if (k === 'd') toggleX3();
    if (k === 'b') { state.x1Brake = true; evaluateAll(); }
    if (k === 's') { state.x2StartPb = true; evaluateAll(); }
  });

  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'b') { state.x1Brake = false; evaluateAll(); }
    if (k === 's') { state.x2StartPb = false; evaluateAll(); }
  });

  // 急所スロット①〜④のクリック切替
  const cycleSlot = (key) => {
    const order = ['OPEN', 'A', 'B'];
    state[key] = order[(order.indexOf(state[key]) + 1) % order.length];
    evaluateAll();
  };
  document.getElementById('slot1Group').addEventListener('click', () => cycleSlot('slot1'));
  document.getElementById('slot2Group').addEventListener('click', () => cycleSlot('slot2'));
  document.getElementById('slot3Group').addEventListener('click', () => cycleSlot('slot3'));
  document.getElementById('slot4Group').addEventListener('click', () => cycleSlot('slot4'));

  // 模範解答セットボタン
  document.getElementById('btnAutoAnswer').addEventListener('click', () => {
    state.slot1 = 'A';
    state.slot2 = 'B'; // Dレンジ時は始動禁止(b接点)
    state.slot3 = 'A';
    state.slot4 = 'A';
    evaluateAll();
  });
}

// --- 接点評価ヘルパー ---
function evalContact(mode, bitVal) {
  if (mode === 'A') return bitVal;
  if (mode === 'B') return !bitVal;
  return false; // 'OPEN' (未接続)
}

// --- 全体ロジック評価 ---
function evaluateAll() {
  // 1段目: Y0 := X0 AND ((X2 AND slot1(X1) AND slot2(X3)) OR Y0)
  const slot1Pass = evalContact(state.slot1, state.x1Brake);
  const slot2Pass = evalContact(state.slot2, state.x3DriveReq);
  const startBranch = state.x2StartPb && slot1Pass && slot2Pass;
  state.y0Ready = state.x0PowerOk && (startBranch || state.y0Ready);

  // 2段目: Y1 := slot3(Y0) AND (X1 OR Y1) ※発進時にブレーキを離してもY0が生きている間は解除保持
  const slot3Pass = evalContact(state.slot3, state.y0Ready);
  state.y1Unlock = slot3Pass && (state.x1Brake || state.y1Unlock);

  // 3段目: Y2 := Y0 AND slot4(Y1) AND X3
  const slot4Pass = evalContact(state.slot4, state.y1Unlock);
  state.y2Motor = state.y0Ready && slot4Pass && state.x3DriveReq;

  renderSlotsSvg(slot1Pass, slot2Pass, slot3Pass, slot4Pass);
  renderLadderLines(slot1Pass, slot2Pass, slot3Pass, slot4Pass, startBranch);
  renderMechanismAndFeedback();
}
// --- 急所スロットの接点シンボル描画 (a接点 / b接点 / 未接続) ---
function drawSlotSymbol(containerId, mode, isConductive, cx, cy) {
  const g = document.getElementById(containerId);
  const strokeColor = isConductive ? '#22c55e' : '#cbd5e1';

  if (mode === 'OPEN') {
    g.innerHTML = `
      <line x1="${cx - 25}" y1="${cy}" x2="${cx - 10}" y2="${cy}" stroke="#64748b" stroke-width="2"/>
      <line x1="${cx + 10}" y1="${cy}" x2="${cx + 25}" y2="${cy}" stroke="#64748b" stroke-width="2"/>
      <text x="${cx - 11}" y="${cy + 4}" fill="#f59e0b" font-size="9.5" font-family="monospace">未設定</text>
    `;
  } else if (mode === 'A') {
    g.innerHTML = `
      <line x1="${cx - 25}" y1="${cy}" x2="${cx - 6}" y2="${cy}" stroke="${strokeColor}" stroke-width="2.5"/>
      <line x1="${cx + 6}" y1="${cy}" x2="${cx + 25}" y2="${cy}" stroke="${strokeColor}" stroke-width="2.5"/>
      <line x1="${cx - 6}" y1="${cy - 7}" x2="${cx - 6}" y2="${cy + 7}" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="${cx + 6}" y1="${cy - 7}" x2="${cx + 6}" y2="${cy + 7}" stroke="#cbd5e1" stroke-width="2"/>
      ${isConductive ? `<line x1="${cx - 6}" y1="${cy}" x2="${cx + 6}" y2="${cy}" stroke="#22c55e" stroke-width="3"/>` : ''}
    `;
  } else {
    g.innerHTML = `
      <line x1="${cx - 25}" y1="${cy}" x2="${cx - 6}" y2="${cy}" stroke="${strokeColor}" stroke-width="2.5"/>
      <line x1="${cx + 6}" y1="${cy}" x2="${cx + 25}" y2="${cy}" stroke="${strokeColor}" stroke-width="2.5"/>
      <line x1="${cx - 6}" y1="${cy - 7}" x2="${cx - 6}" y2="${cy + 7}" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="${cx + 6}" y1="${cy - 7}" x2="${cx + 6}" y2="${cy + 7}" stroke="#cbd5e1" stroke-width="2"/>
      <line x1="${cx - 8}" y1="${cy + 7}" x2="${cx + 8}" y2="${cy - 7}" stroke="${strokeColor}" stroke-width="2"/>
      ${isConductive ? `<line x1="${cx - 6}" y1="${cy}" x2="${cx + 6}" y2="${cy}" stroke="#22c55e" stroke-width="3"/>` : ''}
    `;
  }
}

function renderSlotsSvg(slot1Pass, slot2Pass, slot3Pass, slot4Pass) {
  drawSlotSymbol('slot1Symbol', state.slot1, slot1Pass, 145, 34);
  drawSlotSymbol('slot2Symbol', state.slot2, slot2Pass, 216, 34);
  drawSlotSymbol('slot3Symbol', state.slot3, slot3Pass, 83, 115);
  drawSlotSymbol('slot4Symbol', state.slot4, slot4Pass, 134, 215);
}

// --- ラダー導通ハイライト更新 ---
function renderLadderLines(slot1Pass, slot2Pass, slot3Pass, slot4Pass, startBranch) {
  const setOn = (id, flag) => document.getElementById(id).classList.toggle('on', flag);
  const showBar = (id, flag) => { document.getElementById(id).style.opacity = flag ? '1' : '0'; };

  // 1段目
  showBar('r1_X0_bar', state.x0PowerOk);
  setOn('r1_L2', state.x0PowerOk);

  showBar('r1_X2_bar', state.x2StartPb);
  const afterX2 = state.x0PowerOk && state.x2StartPb;
  setOn('r1_L3', afterX2);
  setOn('r1_L4', afterX2 && slot1Pass);
  setOn('r1_L5', state.x0PowerOk && startBranch);

  setOn('r1_Y0_in', state.x0PowerOk);
  showBar('r1_Y0_bar', state.y0Ready);
  setOn('r1_Y0_out', state.x0PowerOk && state.y0Ready);

  setOn('r1_L6', state.y0Ready);
  setOn('r1_L7', state.y0Ready);

  // 2段目
  setOn('r2_L2', slot3Pass);
  setOn('r2_X1_in', slot3Pass);
  showBar('r2_X1_bar', state.x1Brake);
  setOn('r2_X1_out', slot3Pass && state.x1Brake);

  setOn('r2_Y1_in', slot3Pass);
  showBar('r2_Y1_bar', state.y1Unlock);
  setOn('r2_Y1_out', slot3Pass && state.y1Unlock);

  setOn('r2_L3', state.y1Unlock);
  setOn('r2_L4', state.y1Unlock);

  // 3段目
  showBar('r3_Y0_bar', state.y0Ready);
  setOn('r3_L2', state.y0Ready);
  setOn('r3_L3', state.y0Ready && slot4Pass);
  showBar('r3_X3_bar', state.x3DriveReq);
  setOn('r3_L4', state.y2Motor);
  setOn('r3_L5', state.y2Motor);
  
    // コイル発光制御
  document.getElementById('lad_Y0_glow').style.opacity = state.y0Ready ? '0.85' : '0';
  document.getElementById('lad_Y1_glow').style.opacity = state.y1Unlock ? '0.85' : '0';
  document.getElementById('lad_Y2_glow').style.opacity = state.y2Motor ? '0.85' : '0';

}

// --- 左ペイン機構図 ＆ 安全判定フィードバック ---
function renderMechanismAndFeedback() {
  // ボタンの押下状態も視覚反映（キーボード操作時用）
  document.getElementById('btnHoldX1').style.outline = state.x1Brake ? '2px solid #38bdf8' : 'none';
  document.getElementById('btnHoldX2').style.outline = state.x2StartPb ? '2px solid #38bdf8' : 'none';

  // ① Y0 システム起動
  const lampY0 = document.getElementById('lampY0');
  const descY0 = document.getElementById('mechY0Desc');
  lampY0.setAttribute('fill', state.y0Ready ? '#22c55e' : '#334155');
  descY0.textContent = state.y0Ready
    ? 'システム起動完了（READY点灯・自己保持中）'
    : '停止中（DレンジOFF ＋ [B]ブレーキ踏込 ＋ [S]スタート押下で起動）';

  // ② Y1 ロック機構
  const boxLock = document.getElementById('boxLockMech');
  const descY1 = document.getElementById('mechY1Desc');
  const pinBar = document.getElementById('lockPinBar');
  const pinTxt = document.getElementById('lockPinText');

  if (state.y1Unlock) {
    boxLock.setAttribute('stroke', '#38bdf8');
    descY1.textContent = '【通電励磁】ロックピン引込・ブレーキ解除保持中！（発進可能）';
    descY1.setAttribute('fill', '#38bdf8');
    pinBar.setAttribute('y', '84');
    pinBar.setAttribute('fill', '#38bdf8');
    pinTxt.textContent = 'FREE';
    pinTxt.setAttribute('fill', '#38bdf8');
  } else {
    boxLock.setAttribute('stroke', '#ef4444');
    descY1.textContent = '【無励磁作動】現在ロック拘束中（安全側）';
    descY1.setAttribute('fill', '#fca5a5');
    pinBar.setAttribute('y', '102');
    pinBar.setAttribute('fill', '#ef4444');
    pinTxt.textContent = 'LOCK';
    pinTxt.setAttribute('fill', '#fca5a5');
  }

  // ③ Y2 モータ駆動
  const boxDrive = document.getElementById('boxDriveMech');
  const descY2 = document.getElementById('mechY2Desc');
  const lampY2 = document.getElementById('lampY2');

  lampY2.setAttribute('fill', state.y2Motor ? '#22c55e' : '#334155');
  descY2.textContent = state.y2Motor ? '駆動モータ通電・走行中！（[E]キー電源断で緊急ロック停止）' : '駆動停止中';

  // 危険状態チェック
  const alertBadge = document.getElementById('safetyAlertBadge');
  const fbBox = document.getElementById('exFeedbackBox');
  const isAllCorrect = (state.slot1 === 'A' && state.slot2 === 'B' && state.slot3 === 'A' && state.slot4 === 'A');

  if (state.y2Motor && !state.y1Unlock) {
    boxDrive.setAttribute('stroke', '#ef4444');
    alertBadge.className = 'status-badge badge-err';
    alertBadge.textContent = '重大危険：ロック拘束中にモータ駆動（機構破損）！';
    fbBox.className = 'feedback-box danger';
    fbBox.innerHTML = `
      <strong>🚨 【重大インターロック違反：機構破損・モータ焼損】</strong><br>
      機械ロック（Y1）が解除されていないのに、駆動モータ（Y2）へ通電してしまいました！スロット <strong>④Y1</strong> を <strong>a接点</strong> にしてください。
    `;
  } else if (state.y1Unlock && !state.y0Ready) {
    alertBadge.className = 'status-badge badge-err';
    alertBadge.textContent = '危険：システム未起動なのにロック解除（無通電安全違反）！';
    fbBox.className = 'feedback-box danger';
    fbBox.innerHTML = `
      <strong>⚠️ 【フェイルセーフ違反：システム未起動時のロック解除】</strong><br>
      システムが起動（Y0=ON）していないのにロックが外れています。スロット <strong>③Y0</strong> は <strong>a接点</strong> に修正してください。
    `;
  } else {
    boxDrive.setAttribute('stroke', '#475569');
    if (isAllCorrect) {
      alertBadge.className = 'status-badge badge-ok';
      alertBadge.textContent = state.y2Motor ? '安全シーケンス成立：正常走行中' : '設計完了：安全インターロック正常';
      fbBox.className = 'feedback-box success';
      fbBox.innerHTML = `
        <strong>✅ 【安全シーケンス設計 完了！】</strong><br>
        ①ブレーキ踏込（a接点）と②Dレンジ非選択（<strong>b接点</strong>＝急発進防止）を満たして起動（Y0）→ ③Y0成立後にブレーキ確認でロック解除保持（Y1）→ ブレーキを離して④Y1解除確認後に[D]レンジで発進（Y2）する安全な回路が完成しました！
      `;
    } else {
      alertBadge.className = 'status-badge badge-ok';
      alertBadge.textContent = '機構状態：安全ロック中（演習中）';
      fbBox.className = 'feedback-box';
      fbBox.innerHTML = `
        <strong>【演習課題】</strong>
        点線枠 <strong>①〜④</strong> をクリックして適切な接点（a接点 / b接点）を設定してください。<br>
        ・<strong>キーボード操作：</strong> <code>[B]</code>長押しでブレーキ、押しながら <code>[S]</code>でスタート起動！起動後はブレーキを離し、<code>[D]</code>でシフトD発進、<code>[E]</code>で電源遮断（即座に全停止・再ロック）を確認できます。
      `;
    }
  }
}

// 初期化
initEvents();
evaluateAll();
