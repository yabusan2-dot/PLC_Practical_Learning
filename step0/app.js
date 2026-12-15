// --- Step 0 有配線電磁リレー状態 ---
const state = {
  startPressed: false,  // 起動ボタン(NO) 押下状態
  stopPressed: false,   // 停止ボタン(NC) 押下状態
  cr1Energized: false   // 電磁リレー CR1 励磁状態（自己保持）
};

// --- イベント登録 ---
function initEvents() {
  const btnStart = document.getElementById('btnStartPb');
  btnStart.addEventListener('mousedown', () => { state.startPressed = true; evaluateRelay(); });
  btnStart.addEventListener('mouseup', () => { state.startPressed = false; evaluateRelay(); });
  btnStart.addEventListener('mouseleave', () => { state.startPressed = false; evaluateRelay(); });

  const btnStop = document.getElementById('btnStopPb');
  btnStop.addEventListener('mousedown', () => { state.stopPressed = true; evaluateRelay(); });
  btnStop.addEventListener('mouseup', () => { state.stopPressed = false; evaluateRelay(); });
  btnStop.addEventListener('mouseleave', () => { state.stopPressed = false; evaluateRelay(); });
}

// --- 電気回路とリレー動作の評価 ---
function evaluateRelay() {
  const stopClosed = !state.stopPressed; // 停止ボタン(NC)は未押下時に閉路
  const startClosed = state.startPressed;

  // 有配線ロジック: 停止(NC)が閉じており、かつ「起動(NO)押下」または「CR1自己保持接点①が閉」
  const nextEnergized = stopClosed && (startClosed || state.cr1Energized);
  state.cr1Energized = nextEnergized;

  renderRelaySvg(stopClosed, startClosed);
  updateStoryHighlight(stopClosed, startClosed);
}

// --- 左ペイン：有配線リレー SVG 更新 ---
function renderRelaySvg(stopClosed, startClosed) {
  // 1. 停止ボタン(NC)のブレードと導通
  const stopBlade = document.getElementById('stopBlade');
  stopBlade.setAttribute('y2', stopClosed ? '73' : '58');

  const wPwrMain = document.getElementById('wPwrMain');
  const wAfterStop = document.getElementById('wAfterStop');
  const wire_v24 = document.getElementById('wire_v24');
  const wStartIn = document.getElementById('wStartIn');
  const wBypassIn = document.getElementById('wBypassIn');

  if (stopClosed) {
    wPwrMain.setAttribute('class', 'wire v24' + (state.cr1Energized ? ' active-flow' : ''));
    wAfterStop.setAttribute('class', 'wire v24' + (state.cr1Energized ? ' active-flow' : ''));
    wire_v24.setAttribute('class', 'wire v24' + (state.cr1Energized ? ' active-flow' : ''));
    wStartIn.setAttribute('class', 'wire v24' + ((startClosed && state.cr1Energized) ? ' active-flow' : ''));
    wBypassIn.setAttribute('class', 'wire v24' + (state.cr1Energized ? ' active-flow' : ''));
  } else {
    wPwrMain.setAttribute('class', 'wire');
    wAfterStop.setAttribute('class', 'wire');
    wire_v24.setAttribute('class', 'wire');
    wStartIn.setAttribute('class', 'wire');
    wBypassIn.setAttribute('class', 'wire');
  }

  // 2. 起動ボタン(NO)のブレードと導通
  const startBlade = document.getElementById('startBlade');
  startBlade.setAttribute('y2', startClosed ? '70' : '57');

  const startPathActive = stopClosed && startClosed;
  document.getElementById('wStartOut').setAttribute(
    'class',
    'wire' + (startPathActive ? ' v24 active-flow' : '')
  );

  // 3. 電磁リレー CR1 の接点①(自己保持) & 接点②(負荷用)
  const c1 = document.getElementById('cr1Contact1');
  const c2 = document.getElementById('cr1Contact2');
  c1.setAttribute('y2', state.cr1Energized ? '145' : '134');
  c2.setAttribute('y2', state.cr1Energized ? '232' : '221');

  // 機械的リンク線の強調
  const linkColor = state.cr1Energized ? '#22c55e' : '#f59e0b';
  document.getElementById('mechLink1').setAttribute('stroke', linkColor);
  document.getElementById('mechLink2').setAttribute('stroke', linkColor);

  // 4. 自己保持バイパス(迂回路)の導通
  const bypassActive = stopClosed && state.cr1Energized;
  document.getElementById('wBypassOut').setAttribute(
    'class',
    'wire' + (bypassActive ? ' v24 active-flow' : '')
  );

  // 5. コイル励磁と0V帰還線
  const coilCore = document.getElementById('coilCore');
  const magTxt = document.getElementById('magnetStatusText');
  const wToCoil = document.getElementById('wToCoil');
  const wCoilTo0V = document.getElementById('wCoilTo0V');

  if (state.cr1Energized) {
    coilCore.setAttribute('fill', 'rgba(239, 68, 68, 0.35)');
    coilCore.setAttribute('stroke', '#ef4444');
    magTxt.textContent = '(電磁石ON!)';
    magTxt.setAttribute('fill', '#fca5a5');
    wToCoil.setAttribute('class', 'wire v24 active-flow');
    wCoilTo0V.setAttribute('class', 'wire v0 active-flow');
  } else {
    coilCore.setAttribute('fill', '#0f172a');
    coilCore.setAttribute('stroke', '#94a3b8');
    magTxt.textContent = '(磁力OFF)';
    magTxt.setAttribute('fill', '#94a3b8');
    wToCoil.setAttribute('class', 'wire');
    wCoilTo0V.setAttribute('class', 'wire v0');
  }

  // 6. 外部負荷（運転ランプ）の点灯
  const lamp = document.getElementById('runLampCircle');
  const wLampIn = document.getElementById('wLampIn');
  const wLampOut = document.getElementById('wLampOut');

  if (state.cr1Energized) {
    lamp.setAttribute('fill', '#22c55e');
    lamp.setAttribute('stroke', '#4ade80');
    lamp.setAttribute('filter', 'drop-shadow(0 0 8px #22c55e)');
    wLampIn.setAttribute('class', 'wire v24 active-flow');
    wLampOut.setAttribute('class', 'wire v0 active-flow');
  } else {
    lamp.setAttribute('fill', '#1e293b');
    lamp.setAttribute('stroke', '#64748b');
    lamp.removeAttribute('filter');
    wLampIn.setAttribute('class', 'wire');
    wLampOut.setAttribute('class', 'wire v0');
  }

  // 上部ステータスバッジ更新
  const badge = document.getElementById('relayStateBadge');
  if (state.cr1Energized && !startClosed) {
    badge.className = 'status-badge badge-on';
    badge.textContent = '自己保持中：迂回路（バイパス）でコイル励磁を継続中！';
  } else if (state.cr1Energized && startClosed) {
    badge.className = 'status-badge badge-on';
    badge.textContent = '励磁ON：起動ボタン経路から通電（指を離しても保持されます）';
  } else {
    badge.className = 'status-badge badge-off';
    badge.textContent = '状態：待機中（コイル無励磁・接点開放）';
  }
}

// --- 右ペイン：4段階ストーリーカードのハイライト連動 ---
function updateStoryHighlight(stopClosed, startClosed) {
  let activeStep = 1;
  if (!stopClosed) {
    activeStep = 4; // 停止ボタン押下中
  } else if (state.cr1Energized && startClosed) {
    activeStep = 2; // 起動ボタンを押して励磁開始
  } else if (state.cr1Energized && !startClosed) {
    activeStep = 3; // 指を離してバイパス自己保持中
  } else {
    activeStep = 1; // 待機状態
  }

  for (let i = 1; i <= 4; i++) {
    document.getElementById('stepCard' + i).classList.toggle('active-step', i === activeStep);
  }
}

// 初期化
initEvents();
evaluateRelay();

// --- 下部パネル：シンプルリレー（別回路ON/OFF）の動作 ---
function initBasicRelayDemo() {
  const btn = document.getElementById('btnBasicPb');
  if (!btn) return;

  const setBasicState = (pressed) => {
    // ボタンブレード
    document.getElementById('bBtnBlade').setAttribute('y2', pressed ? '70' : '57');

    // 左側（制御回路）通電
    document.getElementById('bWirePwr').setAttribute('class', 'wire' + (pressed ? ' v24 active-flow' : ''));
    document.getElementById('bWireToCoil').setAttribute('class', 'wire' + (pressed ? ' v24 active-flow' : ''));
    document.getElementById('bWireCoilRet').setAttribute('class', 'wire v0' + (pressed ? ' active-flow' : ''));

    // コイル・リンク・接点動作
    const coil = document.getElementById('bCoilCore');
    coil.setAttribute('fill', pressed ? 'rgba(239, 68, 68, 0.35)' : '#0f172a');
    coil.setAttribute('stroke', pressed ? '#ef4444' : '#94a3b8');
    document.getElementById('bMechLink').setAttribute('stroke', pressed ? '#22c55e' : '#f59e0b');
    document.getElementById('bRelayContact').setAttribute('x2', pressed ? '305' : '318');

    // 右側（別電源回路）通電＆ランプ点灯
    const w1 = document.getElementById('bLoadWire1');
    const w2 = document.getElementById('bLoadWire2');
    const w3 = document.getElementById('bLoadWire3');
    const lamp = document.getElementById('bLoadLamp');
    const badge = document.getElementById('basicRelayBadge');

    if (pressed) {
      w1.setAttribute('style', 'stroke:#f59e0b;');
      w1.setAttribute('class', 'wire active-flow');
      w2.setAttribute('style', 'stroke:#f59e0b;');
      w2.setAttribute('class', 'wire active-flow');
      w3.setAttribute('style', 'stroke:#38bdf8;');
      w3.setAttribute('class', 'wire active-flow');
      lamp.setAttribute('fill', '#facc15');
      lamp.setAttribute('stroke', '#fef08a');
      lamp.setAttribute('filter', 'drop-shadow(0 0 8px #facc15)');
      badge.className = 'status-badge badge-on';
      badge.textContent = '基本動作：コイル励磁 → 別電源のランプが点灯！';
    } else {
      [w1, w2, w3].forEach(w => { w.removeAttribute('style'); w.setAttribute('class', 'wire'); });
      lamp.setAttribute('fill', '#1e293b');
      lamp.setAttribute('stroke', '#64748b');
      lamp.removeAttribute('filter');
      badge.className = 'status-badge badge-off';
      badge.textContent = '基本動作：ボタン未押下（別回路OFF）';
    }
  };

  btn.addEventListener('mousedown', () => setBasicState(true));
  btn.addEventListener('mouseup', () => setBasicState(false));
  btn.addEventListener('mouseleave', () => setBasicState(false));
}

initBasicRelayDemo();


