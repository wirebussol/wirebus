# Changelog

## 0.1.1

- Ship dual ESM + CommonJS builds with a proper `exports` map (works cleanly in
  Node ESM, CommonJS and bundlers like Vite).
- Add `sideEffects: false` for better tree-shaking.
- Add `examples/` and this changelog.
- No API changes.

## 0.1.0

- Initial release. The client SDK:
  - `encodeEnvelope` / `decodeEnvelope` / `isEnvelopeV1` (frozen v1 envelope).
  - `buildCommandTransaction` (unsigned, for any wallet).
  - `sendCommand` (sign with a Keypair and send, for scripts/bots/agents).
  - `buildMemoInstruction`, `MEMO_PROGRAM_ID`, `MAX_MEMO_BYTES`,
    `DEFAULT_REFERENCE_LAMPORTS`.
