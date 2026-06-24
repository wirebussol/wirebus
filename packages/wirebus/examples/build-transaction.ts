/**
 * Build a command transaction and hand it to a wallet to sign and send.
 * The site never holds a session or your keys, no wallet connect.
 */
import { Connection, PublicKey } from '@solana/web3.js';
import { buildCommandTransaction } from 'wirebus';

export async function placeMove(
  connection: Connection,
  wallet: { publicKey: PublicKey; sendTransaction: (tx: any, c: Connection) => Promise<string> },
) {
  const tx = buildCommandTransaction({
    payer: wallet.publicKey,
    controlAddress: 'CONTROL_ADDRESS_OF_THE_APP',
    cmd: 'move',
    args: { x: 1, y: 2 },
  });

  // The wallet sets the blockhash, signs and sends. One transaction, no session.
  const signature = await wallet.sendTransaction(tx, connection);
  return signature;
}
