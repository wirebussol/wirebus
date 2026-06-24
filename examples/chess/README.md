# Wirebus Chess Showcase

A complete, runnable mini app that shows Wirebus end to end: a **live, shared
chessboard on Solana mainnet where every move is a signed command, with no wallet
connection**.

It uses the real published packages:

- [`wirebus`](https://www.npmjs.com/package/wirebus) , build, sign and send the `move` command.
- [`@wirebus/server`](https://www.npmjs.com/package/@wirebus/server) , listen for those transactions and apply them.

## Run it

```bash
npm install
# the signer must hold a little mainnet SOL (see below)
npm start          # http://localhost:8095
```

A stable signer is created in a gitignored `.env` on first generation. Fund that
address with about **0.05 SOL on mainnet** (thousands of moves) to enable play.
Or set your own `SHOWCASE_SIGNER_SECRET`.

## How it works

1. Click a piece and a target square.
2. The backend sends a `move` command transaction with `wirebus`.
3. The transaction lands on Solana mainnet, signed, ordered, permanent.
4. `@wirebus/server` streams it (websocket + backfill) and decodes it.
5. The interpreter validates it and runs the `move` handler, updating the board.
6. Everyone sees the move live, each with an explorer link.

## Notes (honest)

- Real mainnet: each move costs a tiny network fee, so the signer needs SOL. The
  inbox is created once (rent-exempt), then each move uses a 1-lamport reference,
  so per move cost is essentially just the network fee.
- This is a shared board, anyone can move any piece. Full chess legality lives in
  the `move` handler and is easy to add.
- Board state is in memory and resets on restart.

Config via env: `PORT`, `RPC`, `WS`, `SHOWCASE_SIGNER_SECRET` (base58 mainnet key).
