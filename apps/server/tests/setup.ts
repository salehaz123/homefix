import 'dotenv/config';
import os from 'node:os';
import path from 'node:path';

// Tests keep uploaded files in a temporary folder, not in ./uploads.
process.env.UPLOAD_DIR = path.join(os.tmpdir(), 'homefix-test-uploads');
process.env.JWT_SECRET ??= 'test-secret';

// Tests never call the real AI (no cost, no key needed): they use a pretend one.
delete process.env.ANTHROPIC_API_KEY;
