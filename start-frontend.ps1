# Start RLTraining Frontend
# This script starts the React development server

Write-Host "Starting RLTraining Frontend..." -ForegroundColor Green

# Get the script directory (RLTraining root)
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

# Change to frontend directory
Write-Host "Changing to frontend directory..." -ForegroundColor Cyan
Set-Location "$scriptDir\frontend"

# Check if node_modules exists
if (-not (Test-Path "node_modules")) {
    Write-Host "node_modules not found. Running npm install..." -ForegroundColor Yellow
    npm install
}

# Start React dev server
Write-Host "Starting React dev server on http://localhost:5173..." -ForegroundColor Cyan
Write-Host "Opening browser..." -ForegroundColor Cyan
Write-Host "Press Ctrl+C to stop the server" -ForegroundColor Yellow
Write-Host ""

# Open the browser after a short delay
Start-Sleep -Seconds 2
Start-Process "http://localhost:5173"

# Start the dev server (this will block)
npm run dev
