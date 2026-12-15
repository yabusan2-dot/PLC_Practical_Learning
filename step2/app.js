// --- Step 2 シミュレーション状態 ---
const state = {
  sensorType: 'SW',       // 'SW' (機械接点) | 'NPN' | 'PNP'
  ssTerminal: '24V',      // '24V' (シンク/NPN入力用) | '0V' (ソース/PNP入力用)
  inputActive: false,     // スイッチ押下 / ワーク検出状態
  memX0: false,           // PLC内部入力 X0
  memY0: false,           // PLC内部出力 Y0
  relayPolarity: 'NORMAL',// 'NORMAL' | 'REVERSE'
  isDamaged: false        // 逆接続ショートによる出力素子パンク状態
};

// --- イベント登録 ---
function initEvents() {
  document.getElementById('sensorTypeSelect').addEventListener('change', (e) => {
    state.sensorType = e.target.value;
    updateSimulation();
  });

  document.getElementById('ssTerminalSelect').addEventListener('change', (e) => {
    state.ssTerminal = e.target.value;
    updateSimulation();
  });

  const btnIn = document.getElementById('btnInputAct');
  btnIn.addEventListener('mousedown', () => { state.inputActive = true; updateSimulation(); });
  btnIn.addEventListener('mouseup', () => { state.inputActive = false; updateSimulation(); });
  btnIn.addEventListener('mouseleave', () => { state.inputActive = false; updateSimulation(); });

  document.getElementById('relayPolaritySelect').addEventListener('change', (e) => {
    state.relayPolarity = e.target.value;
    updateSimulation();
  });

  document.getElementById('btnResetDamage').addEventListener('click', () => {
    state.isDamaged = false;
    state.inputActive = false;
    document.getElementById('outLabPanel').classList.remove('shake-alert');
    updateSimulation();
  });
}

// --- 全体シミュレーション評価 ---
function updateSimulation() {
  // 1. 入力回路の電流向き判定 ('SINK' | 'SOURCE' | 'NONE')
  let flowDir = 'NONE';
  let polarityMatch = true;

  if (state.sensorType === 'SW') {
    // 機械式スイッチは極性を選ばずS/Sと反対電位へ繋がる想定
    polarityMatch = true;
    if (state.inputActive) {
      flowDir = (state.ssTerminal === '24V') ? 'SINK' : 'SOURCE';
    }
  } else if (state.sensorType === 'NPN') {
    // NPNセンサは黒線を0Vに落とす -> S/Sが+24Vのときのみ閉ループ成立
    polarityMatch = (state.ssTerminal === '24V');
    if (state.inputActive && polarityMatch) {
      flowDir = 'SINK';
    }
  } else if (state.sensorType === 'PNP') {
    // PNPセンサは黒線に+24Vを出す -> S/Sが0Vのときのみ閉ループ成立
    polarityMatch = (state.ssTerminal === '0V');
    if (state.inputActive && polarityMatch) {
      flowDir = 'SOURCE';
    }
  }

  // 双方向フォトカプラのどちらかが光れば内部メモリ X0 = 1
  state.memX0 = (flowDir !== 'NONE');

  // 2. ラダー演算 (Y0 := X0)
  state.memY0 = state.memX0;

  // 3. 出力回路の短絡チェック (Y0がON かつ リレー極性がREVERSE ならパンク！)
  if (state.memY0 && state.relayPolarity === 'REVERSE' && !state.isDamaged) {
    state.isDamaged = true;
    triggerDisasterShake();
  }

  renderInputSvg(flowDir, polarityMatch);
  renderLogicViews();
  renderOutputLabSvg();
}

// --- 破損時の画面シェイク演出 ---
function triggerDisasterShake() {
  const panel = document.getElementById('outLabPanel');
  panel.classList.remove('shake-alert');
  void panel.offsetWidth; // リフロー強制でアニメーション再発火
  panel.classList.add('shake-alert');
}

// --- 1. 入力回路 SVG 描画更新 ---
function renderInputSvg(flowDir, polarityMatch) {
  const wireSS = document.getElementById('wireSS');
  const lblSS = document.getElementById('lblSS');

  if (state.ssTerminal === '24V') {
    wireSS.setAttribute('d', 'M 70 65 L 105 65 L 105 75 L 264 75');
    wireSS.setAttribute('class', 'wire v24' + (flowDir === 'SINK' ? ' active-flow' : ''));
    lblSS.textContent = 'S/S = +24V';
} else {
  wireSS.setAttribute('d', 'M 70 225 L 105 225 L 105 75 L 264 75');
  wireSS.setAttribute('class', 'wire v0' + (flowDir === 'SOURCE' ? ' active-flow-rev' : ''));
  lblSS.textContent = 'S/S = 0V';
}


  // 機器ボックスの表示切替
  const title = document.getElementById('devBoxTitle');
  const lblBrown = document.getElementById('lblBrown');
  const lblBlue = document.getElementById('lblBlue');
  const note = document.getElementById('sensorNote');
  const wBrown = document.getElementById('wireBrown');
  const wBlue = document.getElementById('wireBlue');

  if (state.sensorType === 'SW') {
    title.textContent = '機械接点SW';
    lblBrown.style.display = 'none';
    lblBlue.style.display = 'none';
    note.textContent = '※無電圧接点はS/Sの極性を選びません';
    wBrown.style.opacity = (state.ssTerminal === '0V') ? '1' : '0.25';
    wBlue.style.opacity = (state.ssTerminal === '24V') ? '1' : '0.25';
  } else if (state.sensorType === 'NPN') {
    title.textContent = 'NPNセンサ';
    lblBrown.style.display = 'block';
    lblBlue.style.display = 'block';
    note.textContent = '※NPNは黒線を0Vへ落とすため S/S=+24V が必須';
    wBrown.style.opacity = '1';
    wBlue.style.opacity = '1';
  } else {
    title.textContent = 'PNPセンサ';
    lblBrown.style.display = 'block';
    lblBlue.style.display = 'block';
    note.textContent = '※PNPは黒線へ+24Vを出すため S/S=0V が必須';
    wBrown.style.opacity = '1';
    wBlue.style.opacity = '1';
  }

  // 機器内部接点ブレードの動き
  const blade = document.getElementById('devBlade');
  const targetIs24 = (state.sensorType === 'PNP') || (state.sensorType === 'SW' && state.ssTerminal === '0V');
  if (state.inputActive) {
    blade.setAttribute('y1', targetIs24 ? '150' : '195');
    blade.setAttribute('x2', '195');
    blade.setAttribute('y2', '175');
  } else {
    blade.setAttribute('y1', targetIs24 ? '150' : '195');
    blade.setAttribute('x2', '190');
    blade.setAttribute('y2', targetIs24 ? '164' : '184');
  }

  // 黒線（X0入力線）のハイライト
  const wBlack = document.getElementById('wireBlack');
if (state.inputActive) {
  const colorCls = targetIs24 ? 'v24' : 'v0';
  const flowCls = (flowDir === 'SOURCE') ? ' active-flow' : (flowDir === 'SINK' ? ' active-flow-rev' : '');
  wBlack.setAttribute('class', 'wire ' + colorCls + flowCls);
}
 else {
    wBlack.setAttribute('class', 'wire');
  }

  // 双方向フォトカプラ LED1(シンク) / LED2(ソース)
  const ledSink = document.getElementById('ledSink');
  const ledSource = document.getElementById('ledSource');
  const dirLabel = document.getElementById('currentDirLabel');
  const inTop = document.getElementById('inTopBus');
  const inBot = document.getElementById('inBotBus');

  ledSink.setAttribute('fill', flowDir === 'SINK' ? '#22c55e' : '#334155');
  ledSource.setAttribute('fill', flowDir === 'SOURCE' ? '#22c55e' : '#334155');

if (flowDir === 'SINK') {
  dirLabel.textContent = 'S/S → X0';
  inTop.setAttribute('class', 'wire v24 active-flow');
  inBot.setAttribute('class', 'wire v0 active-flow-rev');
} else if (flowDir === 'SOURCE') {
  dirLabel.textContent = 'X0 → S/S';
  inTop.setAttribute('class', 'wire v0 active-flow-rev');
  inBot.setAttribute('class', 'wire v24 active-flow');
}
 else {
    dirLabel.textContent = '電流: なし';
    inTop.setAttribute('class', 'wire');
    inBot.setAttribute('class', 'wire');
  }

  // 上部ステータスバッジ
  const badge = document.getElementById('inputPolarityBadge');
  if (!polarityMatch) {
    badge.className = 'status-badge badge-err';
    badge.textContent = `極性不一致！(${state.sensorType}センサに S/S=${state.ssTerminal} は同電位)`;
  } else {
    badge.className = 'status-badge badge-ok';
    badge.textContent = (state.ssTerminal === '24V')
      ? '極性一致：シンク入力 (NPN接続) 回路'
      : '極性一致：ソース入力 (PNP接続) 回路';
  }
}

// --- 2. 論理層（ラダー・ニモニック・ST）更新 ---
function renderLogicViews() {
  const memText = document.getElementById('memX0Text');
  memText.textContent = state.memX0 ? '1 (ON)' : '0 (OFF)';
  memText.setAttribute('fill', state.memX0 ? '#4ade80' : '#f87171');

  document.getElementById('lad_X0_bar').style.opacity = state.memX0 ? '1' : '0';
  document.getElementById('lad_L2').classList.toggle('on', state.memY0);
  document.getElementById('lad_L3').classList.toggle('on', state.memY0);
  document.getElementById('lad_Y0_glow').style.opacity = state.memY0 ? '0.85' : '0';

  ['mnem0', 'mnem1'].forEach((id, idx) => {
    document.getElementById(id).classList.toggle('on', state.memY0);
    document.getElementById('mVal' + idx).textContent = state.memY0 ? 'ON' : 'OFF';
  });

  const stX0 = document.getElementById('stX0');
  const stY0 = document.getElementById('stY0');
  stX0.textContent = state.memX0 ? 'TRUE' : 'FALSE';
  stX0.className = 'st-val ' + (state.memX0 ? 'true' : 'false');
  stY0.textContent = state.memY0 ? 'TRUE' : 'FALSE';
  stY0.className = 'st-val ' + (state.memY0 ? 'true' : 'false');
}

// --- 3. 出力回路（ダイオード内蔵リレー）SVG 更新 ---
function renderOutputLabSvg() {
  const isRev = (state.relayPolarity === 'REVERSE');
  document.getElementById('relayPlusMark').textContent = isRev ? '-' : '+';
  document.getElementById('relayPlusMark').setAttribute('fill', isRev ? '#3b82f6' : '#ef4444');
  document.getElementById('relayMinusMark').textContent = isRev ? '+' : '-';
  document.getElementById('relayMinusMark').setAttribute('fill', isRev ? '#ef4444' : '#3b82f6');

  // ダイオード記号の向き反転
  const tri = document.getElementById('diodeTriangle');
  const bar = document.getElementById('diodeBar');
  if (!isRev) {
    // 正常：右向き（左から右への電流をブロック）
    tri.setAttribute('points', '370,82 370,98 386,90');
    bar.setAttribute('x1', '386'); bar.setAttribute('x2', '386');
  } else {
    // 逆接続：左向き（右の+24Vから左のY0へ順方向ショート！）
    tri.setAttribute('points', '386,82 386,98 370,90');
    bar.setAttribute('x1', '370'); bar.setAttribute('x2', '370');
  }

  const trText = document.getElementById('trStatusText');
  const outTrWire = document.getElementById('outTrWire');
  const wRelayToY0 = document.getElementById('wireRelayToY0');
  const wPwrToRelay = document.getElementById('wirePwrToRelay');
  const wDiodePath = document.getElementById('wireDiodePath');
  const coilWires = document.querySelectorAll('.wire-coil');
  const burst = document.getElementById('shortBurstGroup');
  const healthBadge = document.getElementById('outHealthBadge');
  const logBox = document.getElementById('disasterLog');

  if (state.isDamaged) {
    // パンク・破損状態
    trText.textContent = '焼損パンク！';
    trText.setAttribute('fill', '#ef4444');
    outTrWire.setAttribute('class', 'wire short-circuit');
    wRelayToY0.setAttribute('class', 'wire short-circuit');
    wPwrToRelay.setAttribute('class', 'wire short-circuit');
    wDiodePath.setAttribute('class', 'wire short-circuit');
    coilWires.forEach(w => w.setAttribute('class', 'wire wire-coil'));
burst.style.display = 'block';
healthBadge.className = 'status-badge badge-err';
healthBadge.textContent = '故障発生：Y0出力素子・内蔵ダイオード焼損！';
logBox.className = 'disaster-log damaged';
logBox.innerHTML = `
🔥 【事故発生】ダイオード逆接続による短絡過電流！
がONになった瞬間、+24V → 内蔵ダイオード（順方向） → Y0端子 → 出力トランジスタ → COM(0V) の経路で負荷抵抗ゼロの短絡電流が流れました。

DC24Vでは派手な煙は出なくとも、独特の焦げ臭い匂いとともにY0のトランジスタや内蔵ダイオードが静かに破壊され、以降その出力点（またはコモン全体）が使えなくなります。
`;
} else if (state.memY0) {
// 正常励磁状態
trText.textContent = 'ON (導通)';
trText.setAttribute('fill', '#4ade80');
outTrWire.setAttribute('class', 'wire v0 active-flow');
wRelayToY0.setAttribute('class', 'wire v0 active-flow');
wPwrToRelay.setAttribute('class', 'wire v24 active-flow');
    coilWires.forEach(w => w.setAttribute('class', 'wire wire-coil v24 active-flow'));

wDiodePath.setAttribute('class', 'wire');
burst.style.display = 'none';
healthBadge.className = 'status-badge badge-ok';
healthBadge.textContent = '正常動作中：リレー励磁ON (ダイオード逆バイアス)';
logBox.className = 'disaster-log';
logBox.innerHTML = `
✅ 【正常励磁中】
内蔵ダイオードが逆向き（カソードが+24V側）に接続されているため、通電中は電流をブロックし、リレーのコイルだけに安全に電流が流れています。OFFにした瞬間の逆起電力もこのダイオードが安全に吸収します。
`;
} else {
// 待機状態
trText.textContent = 'OFF (遮断)';
trText.setAttribute('fill', '#94a3b8');
outTrWire.setAttribute('class', 'wire');
wRelayToY0.setAttribute('class', 'wire');
wPwrToRelay.setAttribute('class', 'wire v24');
    coilWires.forEach(w => w.setAttribute('class', 'wire wire-coil'));

wDiodePath.setAttribute('class', 'wire');
burst.style.display = 'none';
healthBadge.className = 'status-badge badge-ok';
healthBadge.textContent = '出力トランジスタ・リレー：正常';
logBox.className = 'disaster-log';
logBox.innerHTML = `
【正常待機中】
正常接続では、内蔵ダイオードが逆バイアスとなり電流をブロックし、リレーのコイルだけが安全に励磁されます。

※「逆接続ミス！」に切り替えてY0をONにすると、ダイオードが順方向ショートし、派手な煙は出なくとも独特の焦げ臭い匂いとともにY0出力トランジスタや内蔵ダイオードが静かにパンクします。
`;
}
}
// 初期化
initEvents();
updateSimulation();

