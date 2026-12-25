import { spawn } from 'node:child_process';

const procs = [];

function launch(cmd, args, name) {
  const child = spawn(cmd, args, { stdio: 'inherit', shell: false });
  child.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  procs.push(child);
}

launch('node', ['server/index.js'], 'API');
launch('pnpm', ['exec', 'vite', '--host', '0.0.0.0'], 'CLIENT');

function shutdown() {
  for (const p of procs) p.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
