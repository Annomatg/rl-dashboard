# Start RLTraining Backend
# This script activates the Python virtual environment and starts the FastAPI server

Write-Host "Starting RLTraining Backend..." -ForegroundColor Green

# Get the script directory (RLTraining root)
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

# Activate virtual environment
Write-Host "Activating Python virtual environment..." -ForegroundColor Cyan
& "$scriptDir\python\venv\Scripts\Activate.ps1"

# Change to backend directory
Write-Host "Changing to backend directory..." -ForegroundColor Cyan
Set-Location "$scriptDir\backend"

# Start FastAPI server
Write-Host "Starting FastAPI server on http://localhost:8000..." -ForegroundColor Cyan
Write-Host "API Docs available at http://localhost:8000/docs" -ForegroundColor Yellow
Write-Host "Press Ctrl+C to stop the server" -ForegroundColor Yellow
Write-Host ""

uvicorn main:app --reload --port 8000
