const { spawn } = require('child_process');
const path = require('path');

// Determine the path to uvicorn based on OS
const isWindows = process.platform === 'win32';
const venvPath = path.join(__dirname, 'python', 'venv');
const uvicornPath = isWindows
  ? path.join(venvPath, 'Scripts', 'uvicorn.exe')
  : path.join(venvPath, 'bin', 'uvicorn');

const backendDir = path.join(__dirname, 'backend');

console.log('Starting FastAPI backend...');
console.log('Uvicorn path:', uvicornPath);
console.log('Working directory:', backendDir);

const backend = spawn(uvicornPath, [
  'main:app',
  '--reload',
  '--host', '0.0.0.0',
  '--port', '8001'
], {
  cwd: backendDir,
  stdio: 'inherit'
});

backend.on('error', (err) => {
  console.error('Failed to start backend:', err);
});

backend.on('close', (code) => {
  console.log(`Backend process exited with code ${code}`);
});
