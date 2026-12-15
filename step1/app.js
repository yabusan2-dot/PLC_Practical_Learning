// --- Step 1 シミュレーション状態 ---
const state = {
  sw0Pressed: false,  // SW0 (物理NC b接点) 押下状態
  sw1Pressed: false,  // SW1 (物理NO a接点) 押下状態
  wireBroken: false,  // SW0 -> X0 断線故障
  memX0: true,        // 入力 X0 (NCなので通常ON)
  memX1: false,       // 入力 X1 (運転開始)
  memY0: true,        // 出力 Y0 (通電中ランプ・安全条件)
  memY1: false        // 出力 Y1 (運転中自己保持)
};

// --- イベント登録 ---
function initEvents() {
  const btnSw0 = document.getElementById('btnSw0Press');
  btnSw0.addEventListener('mousedown', () => { state.sw0Pressed = true; stepSimulation(); });
  btnSw0.addEventListener('mouseup', () => { state.sw0Pressed = false; stepSimulation(); });
  btnSw0.addEventListener('mouseleave', () => { state.sw0Pressed = false; stepSimulation(); });

  const btnSw1 = document.getElementById('btnSw1Press');
  btnSw1.addEventListener('mousedown', () => { state.sw1Pressed = true; stepSimulation(); });
  btnSw1.addEventListener('mouseup', () => { state.sw1Pressed = false; stepSimulation(); });
  btnSw1.addEventListener('mouseleave', () => { state.sw1Pressed = false; stepSimulation(); });

  document.getElementById('btnWireBreak').addEventListener('click', (e) => {
    state.wireBroken = !state.wireBroken;
    e.target.textContent = state.wireBroken ? '断線故障: 発生中!' : '断線故障: なし';
    e.target.classList.toggle('active', state.wireBroken);
    stepSimulation();
  });
}

// --- 物理層と論理層の評価 ---
function stepSimulation() {
  // 1. 物理配線評価 (SW0はNCなので未押下時に閉路)
  const sw0Closed = !state.sw0Pressed;
  state.memX0 = sw0Closed && !state.wireBroken;
  state.memX1 = state.sw1Pressed;

  // 2. ラダー論理評価 (2段構成)
  // 1段目: Y0 := X0 (通電正常監視)
  state.memY0 = state.memX0;
  // 2段目: Y1 := Y0 AND (X1 OR Y1) (安全条件Y0を前提とした運転自己保持)
  state.memY1 = state.memY0 && (state.memX1 || state.memY1);

  updateHardwareSvg(sw0Closed);
  updateLogicViews();
}

// --- 左ペイン：物理配線 SVG 更新 ---
function updateHardwareSvg(sw0Closed) {
  // SW0 (NC) 接点ブレード
  const sw0Blade = document.getElementById('sw0Blade');
  sw0Blade.setAttribute('y2', sw0Closed ? '88' : '72');

  // SW1 (NO) 接点ブレード
  const sw1Blade = document.getElementById('sw1Blade');
  sw1Blade.setAttribute('y2', state.sw1Pressed ? '165' : '152');

  // 断線マーク
  document.getElementById('breakMark').style.display = state.wireBroken ? 'block' : 'none';

  // X0 配線ハイライト
  const w0Out1 = document.getElementById('wireSw0Out1');
  const w0Out2 = document.getElementById('wireSw0Out2');
  const inW0 = document.getElementById('inWireX0');
  w0Out1.setAttribute('class', 'wire ' + (sw0Closed ? 'v24' : '') + (state.memX0 ? ' active-flow' : ''));
  w0Out2.setAttribute('class', 'wire ' + (state.memX0 ? 'v24 active-flow' : ''));
  inW0.setAttribute('class', 'wire ' + (state.memX0 ? 'v24 active-flow' : ''));

  // X1 配線ハイライト
  const w1Out = document.getElementById('wireSw1Out');
  const inW1 = document.getElementById('inWireX1');
  w1Out.setAttribute('class', 'wire ' + (state.memX1 ? 'v24 active-flow' : ''));
  inW1.setAttribute('class', 'wire ' + (state.memX1 ? 'v24 active-flow' : ''));

  // LED & メモリ数値
  document.getElementById('ledX0').setAttribute('fill', state.memX0 ? '#22c55e' : '#334155');
  const txtX0 = document.getElementById('memX0Text');
  txtX0.textContent = state.memX0 ? '1' : '0';
  txtX0.setAttribute('fill', state.memX0 ? '#4ade80' : '#f87171');

  document.getElementById('ledX1').setAttribute('fill', state.memX1 ? '#22c55e' : '#334155');
  const txtX1 = document.getElementById('memX1Text');
  txtX1.textContent = state.memX1 ? '1' : '0';
  txtX1.setAttribute('fill', state.memX1 ? '#4ade80' : '#f87171');
}

// --- 右ペイン：ラダー・ニモニック・ST 更新 ---
function updateLogicViews() {
  const setClass = (id, cls, active) => document.getElementById(id).classList.toggle(cls, active);
  const showBar = (id, isOn) => { document.getElementById(id).style.opacity = isOn ? '1' : '0'; };

  // === 1段目: X0 -> Y0 ===
  setClass('lad_r1_L1', 'on', true);
  showBar('lad_r1_X0_bar', state.memX0);
  setClass('lad_r1_L2', 'on', state.memY0);
  setClass('lad_r1_L3', 'on', state.memY0);
  document.getElementById('lad_Y0_glow').style.opacity = state.memY0 ? '0.85' : '0';

  // === 2段目: Y0 -> (X1 // Y1) -> Y1 ===
  setClass('lad_r2_L1', 'on', true);
  showBar('lad_r2_Y0_bar', state.memY0);
  setClass('lad_r2_L2', 'on', state.memY0);

  setClass('lad_r2_X1_in', 'on', state.memY0);
  showBar('lad_r2_X1_bar', state.memX1);
  setClass('lad_r2_X1_out', 'run-on', state.memY0 && state.memX1);

  setClass('lad_r2_Y1_in', 'on', state.memY0);
  showBar('lad_r2_Y1_bar', state.memY1);
  setClass('lad_r2_Y1_out', 'run-on', state.memY0 && state.memY1);

  setClass('lad_r2_L3', 'run-on', state.memY1);
  setClass('lad_r2_L4', 'run-on', state.memY1);
  document.getElementById('lad_Y1_glow').style.opacity = state.memY1 ? '0.9' : '0';

  // ニモニック更新
  const mnemStates = [
    state.memX0, // 0000 LD X0
    state.memY0, // 0001 OUT Y0
    state.memY0, // 0002 LD Y0
    state.memX1, // 0003 AND( X1
    state.memY1, // 0004 OR Y1 )
    state.memY1  // 0005 OUT Y1
  ];
  mnemStates.forEach((isOn, idx) => {
    document.getElementById('mnem' + idx).classList.toggle('on', isOn);
    document.getElementById('mVal' + idx).textContent = isOn ? 'ON' : 'OFF';
  });

  // ST言語変数モニタ更新
  const updateSt = (id, val) => {
    const el = document.getElementById(id);
    el.textContent = val ? 'TRUE' : 'FALSE';
    el.className = 'st-val ' + (val ? 'true' : 'false');
  };
  updateSt('stX0', state.memX0);
  updateSt('stX1', state.memX1);
  updateSt('stY0', state.memY0);
  updateSt('stY1', state.memY1);

  // 状態バッジ更新
  const badge = document.getElementById('systemStateBadge');
  if (!state.memY0) {
    badge.className = 'status-badge badge-err';
    badge.textContent = '異常/停止：X0遮断により Y0・Y1 強制OFF';
  } else if (state.memY1) {
    badge.className = 'status-badge badge-run';
    badge.textContent = 'Y0:通電正常 / Y1:運転中 (自己保持)';
  } else {
    badge.className = 'status-badge badge-ok';
    badge.textContent = 'Y0:通電正常 / Y1:待機中 (停止)';
  }
}

// 初期化
initEvents();
stepSimulation();
