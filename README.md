# Protocar RL Frontend Dashboard

A local web-based dashboard for managing the Protocar reinforcement learning training pipeline. View experiments, run tests, visualize debug images, and deploy ONNX models to the Godot game.

## Features

- **Dashboard**: Best experiment summary, total counts, and top 10 experiments
- **Experiments List**: Browse all experiments with filtering and sorting
- **Test Runner**: Execute tests on any experiment with configurable parameters
- **Debug Image Gallery**: View and navigate debug episode visualizations
- **ONNX Export**: Export models to ONNX format and deploy to the game
- **TensorBoard**: Launch and manage TensorBoard for training visualization

## Technology Stack

### Frontend
- React (Vite)
- Tailwind CSS (dark theme)
- React Query (API caching)

### Backend
- Python 3.x
- FastAPI
- File-based storage (experiments.json, test_results.json)

## Prerequisites

- Python 3.x with existing venv at `python/venv`
- Node.js v18+
- npm

## Quick Start

1. Run the setup script:
   ```bash
   ./init.sh
   ```

2. Access the application:
   - Frontend: http://localhost:5173
   - Backend API: http://localhost:8000
   - API Docs: http://localhost:8000/docs

## Project Structure

```
RLTraining/
├── frontend/               # React frontend
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   ├── pages/          # Page components
│   │   ├── api/            # API client functions
│   │   └── App.jsx         # Main app component
│   └── package.json
├── backend/                # FastAPI backend
│   ├── main.py             # API entry point
│   ├── routers/            # API route handlers
│   └── requirements.txt
├── python/                 # Existing RL training scripts
│   ├── experiments.json    # Experiment data
│   ├── debug_images/       # Debug episode images
│   │   └── test_results.json
│   ├── train.py            # Training script
│   └── export_onnx.py      # ONNX export script
└── init.sh                 # Development setup script
```

## API Endpoints

### Experiments
- `GET /api/experiments` - List all experiments
- `GET /api/experiments/best` - Get best experiment
- `GET /api/experiments/{id}` - Get single experiment

### Testing
- `POST /api/test/run` - Start test run
- `GET /api/test/status` - Get test status
- `GET /api/test/results` - Get test results
- `POST /api/test/cancel` - Cancel running test

### Export
- `POST /api/onnx/export` - Export to ONNX
- `POST /api/onnx/deploy` - Deploy to game folder
- `GET /api/onnx/status` - Get export status

### TensorBoard
- `POST /api/tensorboard/launch` - Start TensorBoard
- `POST /api/tensorboard/stop` - Stop TensorBoard
- `GET /api/tensorboard/status` - Check status

### Files
- `GET /api/images` - List debug images
- `GET /api/images/{filename}` - Get debug image

## Development

### Backend Development
```bash
source python/venv/Scripts/activate  # Windows
source python/venv/bin/activate      # Unix
cd backend
uvicorn main:app --reload --port 8000
```

### Frontend Development
```bash
cd frontend
npm install
npm run dev
```

## Data Sources

- **experiments.json**: Experiment history and results
- **debug_images/**: Episode visualization images
- **debug_images/test_results.json**: Test run results
