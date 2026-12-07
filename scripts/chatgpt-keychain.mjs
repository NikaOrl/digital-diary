import { execFile, spawnSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const attributes = [
  '-a',
  'local-credentials',
  '-s',
  'com.nikaorl.digitaldiary.chatgpt',
];
const security = '/usr/bin/security';
const nonceLength = 12;
const tagLength = 16;

async function findKey() {
  const { stdout } = await run(security, [
    'find-generic-password',
    ...attributes,
    '-w',
  ]);
  const hex = stdout.trim();
  if (!/^[a-f0-9]{64}$/i.test(hex)) {
    throw new Error('Invalid Keychain entry.');
  }
  return Buffer.from(hex, 'hex');
}

export function createKeychainEncryption(storageDir) {
  let key;

  async function prepare() {
    if (key) return;
    try {
      key = await findKey();
    } catch (error) {
      if (
        error.code !== 44 ||
        existsSync(join(storageDir, 'chatgpt-auth.json'))
      )
        throw error;
      const secret = randomBytes(32).toString('hex');
      // Pass the key via stdin, so it never appears in the process arguments.
      const result = spawnSync(security, ['-i'], {
        input: `add-generic-password ${attributes.join(' ')} -w ${secret}\n`,
        stdio: ['pipe', 'ignore', 'ignore'],
      });
      if (result.error) throw result.error;
      key = await findKey();
    }
  }

  return {
    prepare,
    provider: {
      id: 'diary-macos-keychain-aes-256-gcm-v1',
      async isAvailable() {
        try {
          key ??= await findKey();
          return true;
        } catch {
          return false;
        }
      },
      async encrypt(plaintext) {
        key ??= await findKey();
        const nonce = randomBytes(nonceLength);
        const cipher = createCipheriv('aes-256-gcm', key, nonce);
        const encrypted = Buffer.concat([
          cipher.update(plaintext, 'utf8'),
          cipher.final(),
        ]);
        return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]);
      },
      async decrypt(ciphertext) {
        key ??= await findKey();
        const bytes = Buffer.from(ciphertext);
        const nonce = bytes.subarray(0, nonceLength);
        const tag = bytes.subarray(nonceLength, nonceLength + tagLength);
        const decipher = createDecipheriv('aes-256-gcm', key, nonce);
        decipher.setAuthTag(tag);
        return Buffer.concat([
          decipher.update(bytes.subarray(nonceLength + tagLength)),
          decipher.final(),
        ]).toString('utf8');
      },
    },
  };
}
