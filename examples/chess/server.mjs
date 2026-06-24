/**
 * Wirebus Chess showcase backend (Solana MAINNET, real on-chain).
 *
 * A shared chessboard where every move is a signed command transaction:
 *   - wirebus          -> send a `move` command (build, sign, broadcast a tx)
 *   - @wirebus/server  -> listen for those transactions and apply them
 *
 * Every move is signed, ordered and permanent on-chain. No wallet connection.
 */
import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  LAMPORTS_PER_SOL,
  sendAndConfirmTransaction,
} from '@solana/web3.js';
import { serve } from '@wirebus/server';
import { sendCommand } from 'wirebus';
import bs58 from 'bs58';

const PORT = process.env.PORT || 8095;
const RPC = process.env.RPC || 'https://api.mainnet-beta.solana.com';
const WS = process.env.WS || 'wss://api.mainnet-beta.solana.com';

const connection = new Connection(RPC, { commitment: 'confirmed', wsEndpoint: WS });

function keypairFromSeed(word) {
  const seed = Buffer.alloc(32);
  Buffer.from(word.slice(0, 32)).copy(seed);
  return Keypair.fromSeed(Uint8Array.from(seed));
}
const inboxKp = keypairFromSeed('wirebus-showcase-chess1');
const INBOX = inboxKp.publicKey.toBase58();

// Funded MAINNET signer. Set SHOWCASE_SIGNER_SECRET (base58). If absent, one is
// generated and logged; moves return a "fund me" error until it has SOL.
const signer = process.env.SHOWCASE_SIGNER_SECRET
  ? Keypair.fromSecretKey(bs58.decode(process.env.SHOWCASE_SIGNER_SECRET))
  : Keypair.generate();

// ── Chess state ─────────────────────────────────────────────────────────────────
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
function startPosition() {
  const b = {};
  const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
  FILES.forEach((f, i) => {
    b[`${f}1`] = 'w' + back[i];
    b[`${f}2`] = 'wP';
    b[`${f}7`] = 'bP';
    b[`${f}8`] = 'b' + back[i];
  });
  return b;
}
let board = startPosition();
let history = [];
const seenSig = new Set();

function isSquare(s) {
  return typeof s === 'string' && /^[a-h][1-8]$/.test(s);
}
function applyMove(from, to, meta) {
  if (meta.signature && seenSig.has(meta.signature)) return false;
  if (meta.signature) seenSig.add(meta.signature);
  const piece = board[from];
  if (!piece) return false;
  const captured = board[to] || null;
  delete board[from];
  board[to] = piece;
  history.unshift({ from, to, piece, captured, ...meta });
  if (history.length > 100) history.length = 100;
  return true;
}

// ── The Wirebus backend: listen on-chain and apply moves ────────────────────────
serve(connection, {
  openMode: true,
  apps: [
    {
      namespace: 'chess',
      controlAddress: INBOX,
      commands: {
        move: {
          description: 'Move a piece from one square to another.',
          schema: { parse: (a) => { if (!isSquare(a?.from) || !isSquare(a?.to)) throw new Error('from/to must be squares like e2'); return a; } },
          handler: (ctx) => {
            const ok = applyMove(ctx.args.from, ctx.args.to, {
              signer: ctx.signer,
              signature: ctx.signature,
              at: new Date().toISOString(),
              mode: 'onchain',
            });
            return { ok };
          },
        },
        reset: {
          description: 'Reset the board to the starting position.',
          handler: (ctx) => {
            board = startPosition();
            history.unshift({ reset: true, signer: ctx.signer, signature: ctx.signature, at: new Date().toISOString(), mode: 'onchain' });
            return { ok: true };
          },
        },
      },
    },
  ],
  onError: (e) => console.warn('[listener]', e.message),
});

// Ensure the inbox account exists (rent-exempt) so per-move reference transfers
// can be 1 lamport instead of the rent minimum. One-time, only if the signer funds.
let inboxReady = false;
async function ensureInbox() {
  if (inboxReady) return;
  const info = await connection.getAccountInfo(new PublicKey(INBOX)).catch(() => null);
  if (info) { inboxReady = true; return; }
  const rent = await connection.getMinimumBalanceForRentExemption(0);
  const tx = new Transaction().add(
    SystemProgram.transfer({ fromPubkey: signer.publicKey, toPubkey: new PublicKey(INBOX), lamports: rent }),
  );
  await sendAndConfirmTransaction(connection, tx, [signer], { commitment: 'confirmed' });
  inboxReady = true;
}

async function requireFunds(min = 5_000_000) {
  const bal = await connection.getBalance(signer.publicKey).catch(() => 0);
  if (bal < min) {
    throw new Error(`Signer ${signer.publicKey.toBase58()} needs mainnet SOL. Fund it (about 0.05 SOL = thousands of moves).`);
  }
}

async function sendChessCommand(cmd, args) {
  await requireFunds();
  await ensureInbox();
  return sendCommand(connection, signer, { controlAddress: INBOX, cmd, args, referenceLamports: 1 });
}

// ── HTTP API ────────────────────────────────────────────────────────────────────
const app = express();
app.use(express.json());

app.get('/api/info', async (_req, res) => {
  const bal = await connection.getBalance(signer.publicKey).catch(() => 0);
  res.json({
    inbox: INBOX,
    signer: signer.publicKey.toBase58(),
    cluster: 'mainnet-beta',
    funded: bal >= 5_000_000,
    balanceSol: bal / LAMPORTS_PER_SOL,
  });
});

app.get('/api/state', (_req, res) => res.json({ board, history }));

app.post('/api/move', async (req, res) => {
  const { from, to } = req.body ?? {};
  if (!isSquare(from) || !isSquare(to)) return res.status(400).json({ error: 'from/to must be squares like e2' });
  if (!board[from]) return res.status(400).json({ error: 'no piece on that square' });
  try {
    const signature = await sendChessCommand('move', { from, to });
    res.json({ signature, cluster: 'mainnet-beta' });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

app.post('/api/reset', async (_req, res) => {
  try {
    const signature = await sendChessCommand('reset', {});
    res.json({ signature });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`Wirebus chess showcase: http://localhost:${PORT}`);
  console.log(`  chess inbox (control address): ${INBOX}`);
  console.log(`  signer (fund on MAINNET): ${signer.publicKey.toBase58()}`);
});
