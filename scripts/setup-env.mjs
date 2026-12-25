// Creates .env with strong random secrets. It never changes a .env you already have.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
if (existsSync('.env')) { console.log('.env already exists, so nothing was changed.'); process.exit(0); }
const secret = () => randomBytes(32).toString('hex');
const text = readFileSync('.env.example', 'utf8')
  .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret()}`)
  .replace(/^DATA_KEY=.*$/m, `DATA_KEY=${secret()}`)
  .replace(/^ADMIN_PASSWORD=.*$/m, `ADMIN_PASSWORD=${randomBytes(9).toString('base64url')}`);
writeFileSync('.env', text, { mode: 0o600 });
console.log('Created .env with new secrets. Open it, then add MONGO_URL and your AI keys.');
