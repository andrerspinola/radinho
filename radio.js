// ── FREQUENCIES WHERE PHOTOS UNLOCK ──
// Each photo appears only when dialed to its exact frequency
const STATIONS = [
  { freq: 920, photoIdx: 0 },
  { freq: 954, photoIdx: 1 },
  { freq: 988, photoIdx: 2 },
  { freq: 1023, photoIdx: 3 },
  { freq: 1067, photoIdx: 4 },
];

const LOCK_RANGE = 4; // ±4 units = ±0.4 MHz lock window

// ── STATE ──
let currentFreq    = 880;
let lockedStation  = null;
let channel        = null;
let partnerOnline  = false;
let isTalking      = false;
let volAngle       = -40;
let toneAngle      = -40;
let isDraggingVol  = false;
let isDraggingTone = false;
let dragStartY     = 0;
let dragStartAngle = 0;

// ── ELEMENTS ──
const dialInput    = document.getElementById('dialInput');
const freqValue    = document.getElementById('freqValue');
const signalBars   = document.getElementById('signalBars');
const dialNeedle   = document.getElementById('dialNeedle');
const dialKnob     = document.getElementById('dialKnob');
const volKnob      = document.getElementById('volKnob');
const toneKnob     = document.getElementById('toneKnob');
const talkBtn      = document.getElementById('talkBtn');
const statusDot    = document.getElementById('statusDot');
const statusText   = document.getElementById('statusText');
const photoImg     = document.getElementById('photoImg');
const photoOverlay = document.getElementById('photoOverlay');
const photoCaption = document.getElementById('photoCaption');
const noSignal     = document.getElementById('noSignal');
const staticOv     = document.getElementById('staticOverlay');
const chatArea     = document.getElementById('chatArea');
const chatHint     = document.getElementById('chatHint');
const flashEl      = document.getElementById('flash');
const capMain      = document.getElementById('capMain');
const capSub       = document.getElementById('capSub');

// ── BROADCAST CHANNEL (real-time between tabs) ──
function initChannel(freq) {
  if (channel) channel.close();
  const name = `radio_freq_${freq}`;
  channel = new BroadcastChannel(name);

  channel.onmessage = (e) => {
    const msg = e.data;

    if (msg.type === 'ping') {
      partnerOnline = true;
      channel.postMessage({ type: 'pong' });
      setConnected(true);
      addChat('◈ parceiro conectado na mesma frequência ◈', 'system');
      // sync photo to partner
      if (lockedStation !== null) {
        channel.postMessage({ type: 'photo', idx: lockedStation.photoIdx });
      }
    }

    if (msg.type === 'pong') {
      partnerOnline = true;
      setConnected(true);
      addChat('◈ parceiro conectado na mesma frequência ◈', 'system');
    }

    if (msg.type === 'photo') {
      showPhoto(msg.idx);
    }

    if (msg.type === 'msg') {
      addChat(msg.text, 'theirs');
    }

    if (msg.type === 'disconnect') {
      partnerOnline = false;
      setConnected(false);
      addChat('◈ parceiro saiu da frequência ◈', 'system');
    }
  };

  // announce presence
  channel.postMessage({ type: 'ping' });

  // ping again after 500ms in case other tab was already open
  setTimeout(() => {
    if (!partnerOnline) channel.postMessage({ type: 'ping' });
  }, 500);
}

function closeChannel() {
  if (channel) {
    channel.postMessage({ type: 'disconnect' });
    channel.close();
    channel = null;
  }
  partnerOnline = false;
  setConnected(false);
}

// ── CONNECTION STATE ──
function setConnected(connected) {
  if (connected) {
    statusDot.className = 'status-dot on';
    statusText.textContent = 'conectado ♡';
    talkBtn.classList.add('connected');
  } else {
    talkBtn.classList.remove('connected');
  }
}

// ── FREQUENCY LOGIC ──
function getFreqDisplay(val) {
  return (val / 10).toFixed(1);
}

function findStation(val) {
  return STATIONS.find(s => Math.abs(s.freq - val) <= LOCK_RANGE) || null;
}

function getSignalStrength(val, station) {
  if (!station) return 0;
  const dist = Math.abs(station.freq - val);
  if (dist <= 1) return 5;
  if (dist <= 2) return 4;
  if (dist <= 3) return 3;
  return 2;
}

function updateDial(val) {
  currentFreq = val;
  const display = getFreqDisplay(val);
  freqValue.textContent = display;

  // move needle
  const pct = (val - 880) / (1080 - 880);
  const trackW = dialInput.offsetWidth;
  const thumbW = 18;
  const left = thumbW / 2 + pct * (trackW - thumbW);
  dialNeedle.style.left = left + 'px';

  // rotate dial knob visually
  const angle = -140 + pct * 280;
  dialKnob.style.transform = `rotate(${angle}deg)`;

  // check for station lock
  const station = findStation(val);
  const strength = getSignalStrength(val, station);
  updateSignal(strength);

  if (station && station !== lockedStation) {
    // just locked onto a station
    lockedStation = station;
    onStationLocked(station, val);
  } else if (!station && lockedStation) {
    // lost station
    lockedStation = null;
    onStationLost();
  }
}

function updateSignal(strength) {
  signalBars.className = 'signal-bars' + (strength ? ` s${strength}` : '');
}

function onStationLocked(station, val) {
  const isCentered = Math.abs(station.freq - val) <= 1;

  if (isCentered) {
    staticOv.classList.remove('on');
    showPhoto(station.photoIdx);
    statusDot.className = 'status-dot searching';
    statusText.textContent = `${getFreqDisplay(station.freq)} MHz — procurando...`;

    // open broadcast channel for this freq
    initChannel(station.freq);
  } else {
    staticOv.classList.add('on');
    hidePhoto();
  }
}

function onStationLost() {
  staticOv.classList.add('on');
  setTimeout(() => staticOv.classList.remove('on'), 300);
  hidePhoto();
  closeChannel();
  statusDot.className = 'status-dot';
  statusText.textContent = 'procurando sinal...';
  partnerOnline = false;
}

// ── PHOTO ──
function showPhoto(idx) {
  const p = PHOTOS[idx];
  if (!p) return;

  // flash
  flashEl.classList.add('snap');
  setTimeout(() => flashEl.classList.remove('snap'), 120);

  photoImg.src = p.data;
  noSignal.classList.add('hidden');
  photoOverlay.classList.remove('active');

  photoImg.onload = () => {
    photoImg.classList.add('visible');
    capMain.textContent = p.caption;
    capSub.textContent = p.sub;
    photoCaption.classList.add('visible');
  };
}

function hidePhoto() {
  photoImg.classList.remove('visible');
  photoCaption.classList.remove('visible');
  photoOverlay.classList.add('active');
  setTimeout(() => {
    noSignal.classList.remove('hidden');
  }, 300);
}

// ── CHAT ──
function addChat(text, type) {
  if (chatHint) chatHint.style.display = 'none';

  const div = document.createElement('div');
  div.className = `chat-msg ${type}`;
  div.textContent = text;
  chatArea.appendChild(div);
  chatArea.scrollTop = chatArea.scrollHeight;
}

// ── TALK BUTTON (send photo + ping) ──
talkBtn.addEventListener('mousedown', () => {
  if (!lockedStation) return;
  isTalking = true;
  talkBtn.classList.add('talking');

  // send current photo to partner
  if (partnerOnline && channel) {
    channel.postMessage({ type: 'photo', idx: lockedStation.photoIdx });
    channel.postMessage({ type: 'msg', text: `♪ foto enviada — ${getFreqDisplay(lockedStation.freq)} MHz` });
    addChat(`♪ foto enviada — ${getFreqDisplay(lockedStation.freq)} MHz`, 'mine');
  } else {
    addChat('ninguém na frequência ainda...', 'system');
  }
});

talkBtn.addEventListener('mouseup', () => {
  isTalking = false;
  talkBtn.classList.remove('talking');
});
talkBtn.addEventListener('touchstart', (e) => { e.preventDefault(); talkBtn.dispatchEvent(new Event('mousedown')); });
talkBtn.addEventListener('touchend',   (e) => { e.preventDefault(); talkBtn.dispatchEvent(new Event('mouseup')); });

// ── DIAL INPUT ──
dialInput.addEventListener('input', () => {
  updateDial(parseInt(dialInput.value));
});

// ── DECORATIVE KNOB DRAG (vol/tone) ──
function setupKnobDrag(knob, getAngle, setAngle) {
  knob.addEventListener('mousedown', (e) => {
    isDraggingVol = knob === volKnob;
    isDraggingTone = knob === toneKnob;
    dragStartY = e.clientY;
    dragStartAngle = getAngle();
    e.preventDefault();
  });
}

setupKnobDrag(volKnob,  () => volAngle,  a => { volAngle = a;  volKnob.style.transform  = `rotate(${a}deg)`; });
setupKnobDrag(toneKnob, () => toneAngle, a => { toneAngle = a; toneKnob.style.transform = `rotate(${a}deg)`; });

window.addEventListener('mousemove', (e) => {
  if (!isDraggingVol && !isDraggingTone) return;
  const dy = dragStartY - e.clientY;
  const newAngle = Math.max(-140, Math.min(140, (isDraggingVol ? volAngle : toneAngle) + dy * 1.5));
  if (isDraggingVol) {
    volAngle = newAngle;
    volKnob.style.transform = `rotate(${newAngle}deg)`;
    dragStartY = e.clientY;
  } else {
    toneAngle = newAngle;
    toneKnob.style.transform = `rotate(${newAngle}deg)`;
    dragStartY = e.clientY;
  }
});

window.addEventListener('mouseup', () => {
  isDraggingVol = false;
  isDraggingTone = false;
});

// ── CLEANUP ON CLOSE ──
window.addEventListener('beforeunload', () => {
  closeChannel();
});

// ── INIT ──
updateDial(880);
hidePhoto();
noSignal.classList.remove('hidden');
volKnob.style.transform  = `rotate(${volAngle}deg)`;
toneKnob.style.transform = `rotate(${toneAngle}deg)`;
