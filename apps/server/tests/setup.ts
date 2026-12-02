import 'dotenv/config';
import os from 'node:os';
import path from 'node:path';

// Tests keep uploaded files in a temporary folder, not in ./uploads.
process.env.UPLOAD_DIR = path.join(os.tmpdir(), 'homefix-test-uploads');
process.env.JWT_SECRET ??= 'test-secret';
