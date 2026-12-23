const {spawn} = require('child_process');
const path = require('path');

const children = [
  spawn(process.execPath, [path.join(__dirname, 'server.cjs')], {
    cwd: __dirname,
    stdio: 'inherit',
  }),
  spawn(process.execPath, [path.join(__dirname, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', '127.0.0.1'], {
    cwd: __dirname,
    stdio: 'inherit',
  }),
];

function stop() {
  for (const child of children) {
    if (!child.killed) child.kill();
  }
}

for (const child of children) {
  child.on('exit', (code) => {
    stop();
    process.exitCode = code || 0;
  });
}

process.on('SIGINT', () => {
  stop();
  process.exit();
});
process.on('SIGTERM', () => {
  stop();
  process.exit();
});
