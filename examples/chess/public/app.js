const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const historyEl = $('history');
const statusEl = $('status');
const metaEl = $('meta');
const bannerEl = $('banner');

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = [8, 7, 6, 5, 4, 3, 2, 1];
const GLYPH = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
};
const short = (s) => (s && s.length > 8 ? `${s.slice(0, 4)}…${s.slice(-4)}` : s || '');
const explorer = (sig) => `https://explorer.solana.com/tx/${sig}`;

let board = {};
let selected = null;
let busy = false;

function setStatus(msg, color) {
  statusEl.textContent = msg || '';
  statusEl.style.color = color || 'var(--muted)';
}

function render() {
  boardEl.innerHTML = '';
  RANKS.forEach((rank, r) => {
    FILES.forEach((file, f) => {
      const sq = `${file}${rank}`;
      const cell = document.createElement('button');
      cell.className = 'sq ' + ((r + f) % 2 === 0 ? 'light' : 'dark');
      if (sq === selected) cell.classList.add('sel');
      const piece = board[sq];
      if (piece) {
        const span = document.createElement('span');
        span.className = 'pc ' + (piece[0] === 'w' ? 'wp' : 'bp');
        span.textContent = GLYPH[piece] || '?';
        cell.appendChild(span);
      }
      if (f === 0) {
        const lbl = document.createElement('i');
        lbl.className = 'coord rank';
        lbl.textContent = rank;
        cell.appendChild(lbl);
      }
      if (rank === 1) {
        const lbl = document.createElement('i');
        lbl.className = 'coord file';
        lbl.textContent = file;
        cell.appendChild(lbl);
      }
      cell.addEventListener('click', () => onSquare(sq));
      boardEl.appendChild(cell);
    });
  });
}

async function onSquare(sq) {
  if (busy) return;
  if (!selected) {
    if (!board[sq]) return; // nothing to pick
    selected = sq;
    render();
    setStatus(`Selected ${sq}. Click a target square.`);
    return;
  }
  if (sq === selected) {
    selected = null;
    render();
    setStatus('');
    return;
  }
  const from = selected;
  const to = sq;
  selected = null;
  render();
  await move(from, to);
}

async function move(from, to) {
  busy = true;
  setStatus(`Signing move ${from} to ${to} and sending on-chain…`);
  try {
    const res = await fetch('api/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to }),
    }).then((r) => r.json());
    if (res.signature) {
      setStatus('', 'var(--ink)');
      statusEl.innerHTML = `Move sent on-chain. <a href="${explorer(res.signature)}" target="_blank" rel="noreferrer">${short(res.signature)}</a>`;
    } else {
      setStatus(res.error || 'Move failed.', '#b42318');
    }
    setTimeout(poll, 700);
  } catch (e) {
    setStatus(e.message, '#b42318');
  } finally {
    busy = false;
  }
}

$('reset').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  setStatus('Resetting board on-chain…');
  try {
    const res = await fetch('api/reset', { method: 'POST' }).then((r) => r.json());
    setStatus(res.signature ? 'Board reset.' : res.error || 'Reset failed.', res.signature ? 'var(--muted)' : '#b42318');
    setTimeout(poll, 700);
  } finally {
    busy = false;
  }
});

function renderHistory(history) {
  metaEl.textContent = `${history.length} move${history.length === 1 ? '' : 's'}`;
  if (!history.length) {
    historyEl.innerHTML = '<div class="empty">No moves yet. Make the first one.</div>';
    return;
  }
  historyEl.innerHTML = history
    .map((h) => {
      const tag = h.signature
        ? `<a class="tag onchain" href="${explorer(h.signature)}" target="_blank" rel="noreferrer">on-chain ✓</a>`
        : '';
      const label = h.reset
        ? '<b>board reset</b>'
        : `<b>${(GLYPH[h.piece] || '')} ${h.from} → ${h.to}</b>${h.captured ? ' ×' : ''}`;
      return `<li><div class="msg-top"><span>${label}</span>${tag}</div><div class="who">${short(h.signer)}</div></li>`;
    })
    .join('');
}

async function poll() {
  try {
    const s = await fetch('api/state').then((r) => r.json());
    board = s.board || {};
    render();
    renderHistory(s.history || []);
  } catch {
    setStatus('backend offline', '#b42318');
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
      bannerEl.innerHTML =
        '<b>Free to play.</b> This board runs on Solana mainnet, and the Wirebus wallet covers every transaction fee in the background. Just move, no SOL and no wallet needed.';
    } else {
      bannerEl.className = 'banner';
      bannerEl.innerHTML = `On-chain play is paused: the demo wallet needs mainnet SOL. Fund <code>${info.signer}</code> with about 0.05 SOL to enable moves.`;
    }
  } catch {
    /* ignore */
  }
}

render();
loadInfo();
poll();
setInterval(poll, 2500);
