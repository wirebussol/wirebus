const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const paletteEl = $('palette');
const statusEl = $('status');
const recentEl = $('recent');
const metaEl = $('meta');
const bannerEl = $('banner');

const SIZE = 32;
const CELL = canvas.width / SIZE; // 16px
const PALETTE = [
  '#ffffff', '#e4e4e4', '#888888', '#222222',
  '#ef4444', '#f97316', '#f59e0b', '#eab308',
  '#22c55e', '#10b981', '#06b6d4', '#3b82f6',
  '#6366f1', '#a855f7', '#ec4899', '#7c2d12',
];

let pixels = {};
let selected = 11; // a nice blue
let busy = false;

const short = (s) => (s && s.length > 8 ? `${s.slice(0, 4)}…${s.slice(-4)}` : s || '');
const explorer = (sig) => `https://explorer.solana.com/tx/${sig}`;

function buildPalette() {
  paletteEl.innerHTML = '';
  PALETTE.forEach((hex, i) => {
    const b = document.createElement('button');
    b.className = 'swatch' + (i === selected ? ' sel' : '');
    b.style.background = hex;
    b.title = `color ${i}`;
    b.addEventListener('click', () => {
      selected = i;
      buildPalette();
    });
    paletteEl.appendChild(b);
  });
}

function render() {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // painted pixels
  for (const key in pixels) {
    const [x, y] = key.split(',').map(Number);
    ctx.fillStyle = PALETTE[pixels[key]] || '#000';
    ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
  }
  // subtle grid
  ctx.strokeStyle = 'rgba(10,10,10,0.06)';
  ctx.lineWidth = 1;
  for (let i = 1; i < SIZE; i++) {
    ctx.beginPath(); ctx.moveTo(i * CELL, 0); ctx.lineTo(i * CELL, canvas.height); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * CELL); ctx.lineTo(canvas.width, i * CELL); ctx.stroke();
  }
}

canvas.addEventListener('click', async (e) => {
  if (busy) return;
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((e.clientX - rect.left) / rect.width) * SIZE);
  const y = Math.floor(((e.clientY - rect.top) / rect.height) * SIZE);
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  busy = true;
  statusEl.textContent = `Signing pixel (${x}, ${y}) and sending on-chain…`;
  statusEl.style.color = 'var(--muted)';
  try {
    const res = await fetch('api/paint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ x, y, color: selected }),
    }).then((r) => r.json());
    if (res.signature) {
      statusEl.innerHTML = `Pixel sent on-chain. <a href="${explorer(res.signature)}" target="_blank" rel="noreferrer">${short(res.signature)}</a>`;
      statusEl.style.color = 'var(--ink)';
      // optimistic paint
      pixels[`${x},${y}`] = selected;
      render();
    } else {
      statusEl.textContent = res.error || 'Paint failed.';
      statusEl.style.color = '#b42318';
    }
    setTimeout(poll, 700);
  } catch (err) {
    statusEl.textContent = err.message;
    statusEl.style.color = '#b42318';
  } finally {
    busy = false;
  }
});

function renderRecent(recent) {
  metaEl.textContent = `${recent.length ? recent.length : 0} shown`;
  if (!recent.length) {
    recentEl.innerHTML = '<div class="empty">No pixels yet. Place the first one.</div>';
    return;
  }
  recentEl.innerHTML = recent
    .map((p) => {
      const tag = p.signature
        ? `<a class="tag onchain" href="${explorer(p.signature)}" target="_blank" rel="noreferrer">on-chain ✓</a>`
        : '';
      return `<li><div class="msg-top"><span><b>(${p.x}, ${p.y})</b> <span style="display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:middle;background:${PALETTE[p.color] || '#000'};border:1px solid var(--line)"></span></span>${tag}</div><div class="who">${short(p.signer)}</div></li>`;
    })
    .join('');
}

async function poll() {
  try {
    const s = await fetch('api/state').then((r) => r.json());
    pixels = s.pixels || {};
    render();
    renderRecent(s.recent || []);
    if (metaEl && typeof s.painted === 'number') metaEl.textContent = `${s.painted} pixels`;
  } catch {
    statusEl.textContent = 'backend offline';
    statusEl.style.color = '#b42318';
  }
}

async function loadInfo() {
  try {
    const info = await fetch('api/info').then((r) => r.json());
    $('d-inbox').textContent = info.inbox;
    $('d-signer').textContent = info.signer;
    bannerEl.hidden = false;
    if (info.funded) {
      bannerEl.className = 'banner ok';
      bannerEl.innerHTML = '<b>Free to paint.</b> This canvas runs on Solana mainnet, and the Wirebus wallet covers every transaction fee in the background. Just paint, no SOL and no wallet needed.';
    } else {
      bannerEl.className = 'banner';
      bannerEl.innerHTML = `On-chain painting is paused: the demo wallet needs mainnet SOL. Fund <code>${info.signer}</code> to enable it.`;
    }
  } catch {
    /* ignore */
  }
}

buildPalette();
render();
loadInfo();
poll();
setInterval(poll, 2500);
