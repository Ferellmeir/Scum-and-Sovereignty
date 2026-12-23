const {spawn} = require('child_process');
const path = require('path');

const children = [
  spawn(process.execPath, [path.join(__dirname, 'server.cjs')], {
    cwd: __dirname,
    stdio: 'inherit',
  }),
  spawn(process.execPath, [
    path.join(__dirname, 'node_modules', 'vite', 'bin', 'vite.js'),
    '--host',
    '0.0.0.0',
    '--port',
    '5173',
    '--strictPort',
  ], {
    cwd: __dirname,
    stdio: 'inherit',
  }),
];

function stop() {
  for (const child of children) {
    if (!child.killed) child.kill();
  }
}

children[0].on('exit', (code) => {
  if (code !== 0) {
    console.warn('Multiplayer server process did not start; an existing server may already be using the configured port.');
  }
});

children[1].on('exit', (code) => {
  stop();
  process.exitCode = code || 0;
});

process.on('SIGINT', () => {
  stop();
  process.exit();
});
process.on('SIGTERM', () => {
  stop();
  process.exit();
});
