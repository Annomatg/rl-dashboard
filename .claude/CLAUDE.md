# RL Dashboard - Training Experiment Manager

**Stack**: React + Vite + Tailwind CSS (frontend) | FastAPI + Python (backend)

## Project Overview

Web dashboard for managing RL training experiments. Frontend on port 5173, backend on port 8000.

## Project Structure

- `frontend/` - React app (Vite, Tailwind CSS, React Query)
- `backend/` - FastAPI server (spawns Python training scripts from rl-training repo)
- `tests/` - Playwright E2E tests + pytest unit tests
- `DevServer/` - C# dev server

## Environment Variables

- `RL_TRAINING_DIR` - Path to rl-training repo (default: sibling `../rl-training`)
- `GAME_DIR` - Path to game repo for ONNX deployment (default: sibling `../cars-proto`)

## Key Commands

- `cd frontend && npm run dev` - Start frontend dev server
- `cd backend && uvicorn main:app --port 8000` - Start backend
- `npx playwright test` - Run E2E tests
- `pytest tests/` - Run backend tests

## Related Repos

- **RL Training**: `F:\Work\Godot\rl-training` - Python scripts + experiments.json
- **Game**: `F:\Work\Godot\cars-proto` - ONNX model deployment target
