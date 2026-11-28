import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { generateRandomHex, hashToken } from '../src/server/auth/crypto';
import { ISSUE_RECOVERY_SQL, RECOVERY_MINUTES } from '../src/server/auth/password_recovery';

async function main() {
  const [target, username, ...extra] = process.argv.slice(2);
  if (!['--remote', '--local', '--node'].includes(target) ||
      !/^[a-zA-Z0-9._@+-]{3,64}$/.test(username ?? '') || extra.length) {
    throw new Error('Cú pháp: npx tsx scripts/issue_recovery.ts --remote|--local|--node <tên-đăng-nhập>');
  }
  const code = generateRandomHex(16);
  const hash = await hashToken(code);
  let changes: number;
  if (target === '--node') {
    const { D1DatabaseLocal } = await import('../src/server/db/d1_adapter');
    const { resolveDatabasePath } = await import('../src/server/db/db_config');
    const db = new D1DatabaseLocal(resolveDatabasePath());
    try {
      changes = db.prepare(ISSUE_RECOVERY_SQL).bind(hash, username).run().meta.changes;
    } finally {
      db.close();
    }
  } else {
    const require = createRequire(import.meta.url);
    const wrangler = path.resolve(path.dirname(require.resolve('wrangler/package.json')), 'bin/wrangler.js');
    // The CLI has no SQL bind option. Both values are restricted above, and no shell interprets arguments.
    const sql = ISSUE_RECOVERY_SQL.replace('?', "'" + hash + "'").replace('?', "'" + username + "'") + ' RETURNING user_id';
    const json = execFileSync(process.execPath, [wrangler, 'd1', 'execute', 'DB', target, '--command', sql, '--json'], {encoding: 'utf8'});
    const [result] = JSON.parse(json);
    changes = result.success ? result.results.length : 0;
  }
  if (changes !== 1) throw new Error('Chưa cấp mã. Kiểm tra tên và trạng thái hoạt động của tài khoản.');
  console.log(`Mã khôi phục cho ${username} (một lần, ${RECOVERY_MINUTES} phút): ${code}`);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
