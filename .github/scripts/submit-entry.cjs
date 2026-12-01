const fs = require('fs');
const crypto = require('crypto');
const nacl = require('tweetnacl');
const bs58 = require('bs58').default;
const sdk = require('@makedotfun/sdk');
const SLUG = 'u-rainaaprilia-the-funniest-thing-your-washing-f35fe2c3';
const REPO_URL = 'https://github.com/bonnieqin-makefun/washing-machine-bounty';
const API_KEY = process.env.MAKEFUN_API_KEY;
const SEED_HEX = process.env.WALLET_SEED;
const cfg = JSON.parse(fs.readFileSync('submit-config.json', 'utf8'));
const COMMIT_SHA = cfg.commit_sha;
const WALLET = cfg.wallet;
const seed = Buffer.from(SEED_HEX, 'hex');
if (seed.length !== 32) { console.log('WALLET_SEED is not 32 bytes'); process.exit(1); }
const kp = nacl.sign.keyPair.fromSeed(seed);
const address = bs58.encode(kp.publicKey);
console.log('derived wallet:', address);
if (address !== WALLET) { console.log('DERIVED WALLET DOES NOT MATCH submit-config.json'); process.exit(1); }
const secretKey = kp.secretKey;
const signer = { address: address, signMessage: async function (m) { return nacl.sign.detached(m, secretKey); } };
const NL = String.fromCharCode(10);
async function main() {
  const me = await fetch('https://make.fun/api/me', { headers: { 'x-api-key': API_KEY } });
  console.log('ME status:', me.status, (await me.text()).slice(0, 200));
  if (me.status !== 200) { console.log('API KEY INVALID'); return; }
  const wres = await fetch('https://make.fun/api/me/wallets', { headers: { 'x-api-key': API_KEY } });
  const wlist = await wres.json();
  console.log('WALLETS status:', wres.status, 'wallets:', JSON.stringify(wlist.wallets));
  const reg = wlist.register;
  const issuedAt = new Date().toISOString();
  let walletMessage;
  try {
    walletMessage = sdk.formatWalletMessage({ domain: reg.domain, account: reg.account, wallet: address, issuedAt: issuedAt });
  } catch (e) {
    walletMessage = ['make.fun wallet v1', 'Domain: ' + reg.domain, 'Account: ' + reg.account, 'Wallet: ' + address, 'Issued At: ' + issuedAt].join(NL);
  }
  console.log('WALLET MESSAGE:');
  console.log(walletMessage);
  const walletSig = await sdk.signTextBase58(signer, walletMessage);
  const rres = await fetch('https://make.fun/api/me/wallets', { method: 'POST', headers: { 'x-api-key': API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ message: walletMessage, signature: walletSig }) });
  console.log('REGISTER status:', rres.status, (await rres.text()).slice(0, 500));
  if (rres.status !== 200 && rres.status !== 201) { console.log('WALLET REGISTRATION FAILED'); return; }
  const sessionBytes = fs.readFileSync('session-2026-12-01-washing-machine.json');
  const sessionSha = crypto.createHash('sha256').update(sessionBytes).digest('hex');
  console.log('SESSION sha256:', sessionSha, 'bytes:', sessionBytes.length);
  const runBytes = fs.readFileSync('makefun-run.json');
  let nonce;
  try { nonce = sdk.newEntryNonce(); } catch (e) { const a = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'; nonce = Array.from(crypto.randomBytes(16)).map(function (b) { return a[b % 62]; }).join(''); }
  const entryIssuedAt = new Date().toISOString();
  const entryMessage = ['make.fun entry v1', 'Domain: make.fun', 'Competition: ' + SLUG, 'Repo: ' + REPO_URL, 'Commit: ' + COMMIT_SHA, 'Transcripts: ' + sessionSha, 'Wallet: ' + address, 'Nonce: ' + nonce, 'Issued At: ' + entryIssuedAt].join(NL);
  console.log('ENTRY MESSAGE:');
  console.log(entryMessage);
  const entrySig = await sdk.signTextBase58(signer, entryMessage);
  console.log('ENTRY SIGNATURE:', entrySig);
  const form = new FormData();
  form.append('repo_url', REPO_URL);
  form.append('commit_sha', COMMIT_SHA);
  form.append('title', 'The funniest thing my washing machine would say');
  form.append('entry_message', entryMessage);
  form.append('entry_signature', entrySig);
  form.append('transcripts', new Blob([sessionBytes], { type: 'application/json' }), 'session-2026-12-01-washing-machine.json');
  form.append('makefun-run.json', new Blob([runBytes], { type: 'application/json' }), 'makefun-run.json');
  const sres = await fetch('https://make.fun/api/competitions/' + SLUG + '/submissions', { method: 'POST', headers: { 'x-api-key': API_KEY }, body: form });
  const stext = await sres.text();
  console.log('SUBMIT status:', sres.status);
  console.log('SUBMIT body:', stext.slice(0, 2000));
  let sid = null;
  try { const sj = JSON.parse(stext); sid = sj.id || sj.submission_id || (sj.submission && sj.submission.id) || (sj.entry && sj.entry.id) || null; console.log('SUBMISSION ID:', sid); } catch (e) {}
  if (sid) {
    const cres = await fetch('https://make.fun/api/submissions/' + sid + '/status', { headers: { 'x-api-key': API_KEY } });
    console.log('STATUS check:', cres.status, (await cres.text()).slice(0, 800));
  }
  console.log('SUBMIT_DONE');
}
main().catch(function (e) { console.log('FATAL:', e && e.stack ? e.stack : String(e)); process.exit(1); });
