const { spawnSync } = require('node:child_process');
const res = spawnSync(process.execPath, ['--test', 'tests/liftlings.test.js'], { stdio: 'inherit' });
process.exit(res.status ?? 1);
