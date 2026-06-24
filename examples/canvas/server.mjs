/**
 * Wirebus Pixel Canvas (r/place style) on Solana MAINNET.
 *
 * A shared 32x32 board. Each pixel is placed by a signed `paint` command:
 *   - wirebus          -> send the command (build, sign, broadcast a tx)
 *   - @wirebus/server  -> listen for it and apply it
 *
 * Every pixel is signed, ordered and permanent on-chain. No wallet connection.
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

const PORT = process.env.PORT || 8096;
const RPC = process.env.RPC || 'https://api.mainnet-beta.solana.com';
const WS = process.env.WS || 'wss://api.mainnet-beta.solana.com';

const SIZE = 32; // 32 x 32 grid
const COLORS = 16; // palette indices 0..15

const connection = new Connection(RPC, { commitment: 'confirmed', wsEndpoint: WS });

function keypairFromSeed(word) {
  const seed = Buffer.alloc(32);
  Buffer.from(word.slice(0, 32)).copy(seed);
  return Keypair.fromSeed(Uint8Array.from(seed));
}
const INBOX = keypairFromSeed('wirebus-canvas-place1').publicKey.toBase58();

const signer = process.env.SHOWCASE_SIGNER_SECRET
  ? Keypair.fromSecretKey(bs58.decode(process.env.SHOWCASE_SIGNER_SECRET))
  : Keypair.generate();

// ── Canvas state ────────────────────────────────────────────────────────────────
const pixels = {}; // "x,y" -> color index
let painted = 0;
const recent = [];
const seenSig = new Set();

function paint(x, y, color, meta) {
  if (meta.signature && seenSig.has(meta.signature)) return false;
  if (meta.signature) seenSig.add(meta.signature);
  pixels[`${x},${y}`] = color;
  painted++;
  recent.unshift({ x, y, color, ...meta });
  if (recent.length > 30) recent.length = 30;
  return true;
}

const inBounds = (n) => Number.isInteger(n) && n >= 0 && n < SIZE;

// ── The Wirebus backend ─────────────────────────────────────────────────────────
serve(connection, {
  openMode: true,
  apps: [
    {
      namespace: 'canvas',
      controlAddress: INBOX,
      commands: {
        paint: {
          description: 'Paint one pixel: { x, y, color }.',
          schema: {
            parse: (a) => {
              if (!inBounds(a?.x) || !inBounds(a?.y)) throw new Error(`x and y must be 0..${SIZE - 1}`);
              if (!Number.isInteger(a?.color) || a.color < 0 || a.color >= COLORS) throw new Error(`color must be 0..${COLORS - 1}`);
              return a;
            },
          },
          handler: (ctx) =>
            paint(ctx.args.x, ctx.args.y, ctx.args.color, {
              signer: ctx.signer,
              signature: ctx.signature,
              at: new Date().toISOString(),
            }),
        },
      },
    },
  ],
  onError: (e) => console.warn('[listener]', e.message),
});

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

async function sendPaint(args) {
  const bal = await connection.getBalance(signer.publicKey).catch(() => 0);
  if (bal < 5_000_000) throw new Error(`Demo wallet ${signer.publicKey.toBase58()} needs mainnet SOL.`);
  await ensureInbox();
  return sendCommand(connection, signer, { controlAddress: INBOX, cmd: 'paint', args, referenceLamports: 1 });
}

// ── HTTP API ────────────────────────────────────────────────────────────────────
const app = express();
app.use(express.json());

app.get('/api/info', async (_req, res) => {
  const bal = await connection.getBalance(signer.publicKey).catch(() => 0);
  res.json({ inbox: INBOX, signer: signer.publicKey.toBase58(), cluster: 'mainnet-beta', size: SIZE, colors: COLORS, funded: bal >= 5_000_000 });
});

app.get('/api/state', (_req, res) => res.json({ pixels, painted, recent }));

app.post('/api/paint', async (req, res) => {
  const x = Number(req.body?.x), y = Number(req.body?.y), color = Number(req.body?.color);
  if (!inBounds(x) || !inBounds(y) || !Number.isInteger(color) || color < 0 || color >= COLORS) {
    return res.status(400).json({ error: 'invalid x/y/color' });
  }
  try {
    const signature = await sendPaint({ x, y, color });
    res.json({ signature, cluster: 'mainnet-beta' });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`Wirebus canvas: http://localhost:${PORT}`);
  console.log(`  canvas inbox: ${INBOX}`);
  console.log(`  signer: ${signer.publicKey.toBase58()}`);
});
