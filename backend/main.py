"""
Protocar RL Frontend - FastAPI Backend
======================================

Main entry point for the FastAPI backend server.
Provides REST API for the React frontend to interact with
experiments, test execution, ONNX export, and TensorBoard.
"""

import os
import json
import subprocess
import shutil
import logging
from pathlib import Path
from typing import Optional
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, validator

# Import progress parser
from progress_parser import parse_training_progress, parse_test_progress, parse_batch_progress, parse_batch_experiment_sets_progress, parse_refinement_set_progress, parse_top_refinement_sets_progress

# Import PPO utilities
from ppo_utils import validate_batch_size, add_ppo_flags_to_command

# Import process registry
from process_registry import ProcessRegistry

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Paths - dashboard root and RL training repo (configurable via env vars)
SCRIPT_DIR = Path(__file__).parent
DASHBOARD_ROOT = SCRIPT_DIR.parent

# RL Training repo location (default: sibling directory)
RL_TRAINING_DIR = Path(os.environ.get(
    "RL_TRAINING_DIR",
    str(DASHBOARD_ROOT.parent / "rl-training")
))
PYTHON_DIR = RL_TRAINING_DIR / "python"
EXPERIMENTS_FILE = PYTHON_DIR / "experiments.json"
DEBUG_IMAGES_DIR = PYTHON_DIR / "debug_images"
TEST_RESULTS_FILE = DEBUG_IMAGES_DIR / "test_results.json"
MODELS_DIR = RL_TRAINING_DIR / "models"

# Game repo location (for ONNX model deployment)
GAME_DIR = Path(os.environ.get(
    "GAME_DIR",
    str(DASHBOARD_ROOT.parent / "cars-proto")
))
DEPLOY_TARGET = GAME_DIR / "Modules" / "Vehicles" / "Models" / "vehicle_model.onnx"

# Process tracking - using centralized registry
running_processes = ProcessRegistry.create_running_processes_dict()

# Storage for running process output file handles
log_file_handles = ProcessRegistry.create_log_file_handles_dict()

# Run parameters for progress tracking
run_params = ProcessRegistry.create_run_params_dict()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage application lifecycle - validate paths on startup, cleanup on shutdown."""
    # Validate RL training directory exists
    if not PYTHON_DIR.exists():
        logger.error(f"RL Training python directory not found: {PYTHON_DIR}")
        logger.error(f"Set RL_TRAINING_DIR environment variable to point to the rl-training repo")
    else:
        logger.info(f"RL Training directory: {RL_TRAINING_DIR}")
    if not GAME_DIR.exists():
        logger.warning(f"Game directory not found: {GAME_DIR} (ONNX deployment will fail)")
    yield
    # Cleanup on shutdown
    for name, proc in running_processes.items():
        if proc and proc.poll() is None:
            proc.terminate()


app = FastAPI(
    title="Protocar RL Frontend API",
    description="Backend API for RL training dashboard",
    version="3.0.0",
    lifespan=lifespan
)

# CORS for local development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ================== Pydantic Models ==================

class TestRunRequest(BaseModel):
    experiment_id: str
    episodes: int = 100
    render: bool = False
    scenario_level: Optional[int] = Field(default=None, ge=0, le=2)


class OnnxExportRequest(BaseModel):
    experiment_id: str


class OnnxDeployRequest(BaseModel):
    experiment_id: str


class RefinementRequest(BaseModel):
    experiment_id: str  # Single ID instead of list
    train_steps: int = Field(default=20000, ge=1000, le=10000000)
    test_episodes: int = Field(default=200, ge=10, le=1000)

    # Optional PPO parameter overrides
    learning_rate: Optional[float] = Field(default=None, ge=1e-6, le=1e-2)
    batch_size: Optional[int] = Field(default=None, ge=16, le=512)
    n_epochs: Optional[int] = Field(default=None, ge=1, le=50)
    clip_range: Optional[float] = Field(default=None, ge=0.01, le=0.4)

    @validator('batch_size')
    def validate_batch_size_field(cls, v):
        return validate_batch_size(v)


class ExplorerOpenRequest(BaseModel):
    path: str
    select_file: bool = True


class ResetExperimentsRequest(BaseModel):
    note: str = "Experiments reset via web UI"


class NewTrainingRequest(BaseModel):
    # Essential parameters
    timesteps: int = Field(default=200000, ge=10000, le=10000000)
    learning_rate: float = Field(default=0.0003, ge=1e-6, le=1e-2)
    scenario_level: int = Field(default=2, ge=0, le=2)

    # PPO Hyperparameters
    n_steps: int = Field(default=2048, ge=128, le=8192)
    batch_size: int = Field(default=64, ge=16, le=512)
    n_epochs: int = Field(default=10, ge=1, le=50)
    gamma: float = Field(default=0.99, ge=0.9, le=0.999)
    gae_lambda: float = Field(default=0.95, ge=0.9, le=1.0)
    clip_range: float = Field(default=0.2, ge=0.1, le=0.4)
    ent_coef: float = Field(default=0.0, ge=0.0, le=0.1)
    vf_coef: float = Field(default=0.5, ge=0.1, le=1.0)
    max_grad_norm: float = Field(default=0.5, ge=0.1, le=1.0)

    # Training Configuration
    checkpoint_frequency: int = Field(default=50000, ge=10000, le=500000)
    max_steps_per_episode: int = Field(default=1000, ge=100, le=5000)
    num_parallel_envs: int = Field(default=12, ge=1, le=32)

    # Optional reward parameters (if not provided, uses existing reward_config.json)
    reward_params: Optional[dict] = None


class BatchExperimentsRequest(BaseModel):
    experiments: int = Field(default=10, ge=1, le=100)
    train_steps: int = Field(default=200000, ge=10000, le=10000000)
    test_episodes: int = Field(default=100, ge=10, le=1000)


class BatchExperimentSetsRequest(BaseModel):
    num_sets: int = Field(default=10, ge=1, le=200)
    train_steps: int = Field(default=1000000, ge=10000, le=10000000)
    test_episodes: int = Field(default=100, ge=10, le=1000)
    seeds: str = Field(default="101,202,303,404,505,606,707,808")
    name_prefix: str = Field(default="batch_set")
    resume: bool = False
    scenario_level: int = Field(default=2, ge=0, le=2)


class RefinementSetBatchRequest(BaseModel):
    parent_experiment_id: Optional[int] = Field(default=None, ge=1)
    resume_set_id: Optional[int] = Field(default=None, ge=1)
    train_steps: int = Field(default=2000000, ge=10000, le=10000000)
    test_episodes: int = Field(default=100, ge=10, le=1000)
    seeds: str = Field(default="101,202,303,404,505,606,707,808")

    # Add optional PPO parameter overrides
    learning_rate: Optional[float] = Field(default=None, ge=1e-6, le=1e-2)
    batch_size: Optional[int] = Field(default=None, ge=16, le=512)
    n_epochs: Optional[int] = Field(default=None, ge=1, le=50)
    clip_range: Optional[float] = Field(default=None, ge=0.01, le=0.4)
    scenario_level: Optional[int] = Field(default=None, ge=0, le=2)

    @validator('batch_size')
    def validate_batch_size_field(cls, v):
        return validate_batch_size(v)

    @validator('resume_set_id')
    def validate_xor_parent_or_resume(cls, v, values):
        parent_id = values.get('parent_experiment_id')
        # XOR: either parent_experiment_id OR resume_set_id, not both, not neither
        if (parent_id is None and v is None) or (parent_id is not None and v is not None):
            raise ValueError(
                'Must provide either parent_experiment_id (for new refinement set) '
                'OR resume_set_id (to resume existing set), but not both'
            )
        return v


class TopRefinementSetsRequest(BaseModel):
    top_n: int = Field(default=5, ge=1, le=50)
    train_steps: int = Field(ge=10000, le=10000000)
    test_episodes: int = Field(default=100, ge=10, le=1000)
    source: str = Field(default="experiments")
    sort_by: str = Field(default="score")
    seeds: str = Field(default="101,202,303,404,505,606,707,808")
    resume: bool = False

    # Optional PPO parameter overrides
    learning_rate: Optional[float] = Field(default=None, ge=1e-6, le=1e-2)
    batch_size: Optional[int] = Field(default=None, ge=16, le=512)
    n_epochs: Optional[int] = Field(default=None, ge=1, le=50)
    clip_range: Optional[float] = Field(default=None, ge=0.01, le=0.4)
    scenario_level: Optional[int] = Field(default=None, ge=0, le=2)

    @validator('source')
    def validate_source(cls, v):
        valid_sources = ['experiments', 'experiment-sets', 'refinement-sets']
        if v not in valid_sources:
            raise ValueError(f'source must be one of {valid_sources}')
        return v

    @validator('sort_by')
    def validate_sort_by(cls, v):
        valid_sorts = ['score', 'success', 'reward']
        if v not in valid_sorts:
            raise ValueError(f'sort_by must be one of {valid_sorts}')
        return v

    @validator('batch_size')
    def validate_batch_size_field(cls, v):
        return validate_batch_size(v)


# ================== Helper Functions ==================

def load_experiments():
    """Load experiments from JSON file."""
    if not EXPERIMENTS_FILE.exists():
        return {"experiment_history": [], "best_experiment": None}
    with open(EXPERIMENTS_FILE, "r") as f:
        return json.load(f)


def load_test_results():
    """Load test results from JSON file."""
    if not TEST_RESULTS_FILE.exists():
        return None
    with open(TEST_RESULTS_FILE, "r") as f:
        return json.load(f)


def get_experiment_by_id(experiment_id: str):
    """Find experiment by ID in history."""
    data = load_experiments()
    # Try to convert to int for comparison since JSON may have integer IDs
    try:
        experiment_id_int = int(experiment_id)
    except (ValueError, TypeError):
        experiment_id_int = None

    for exp in data.get("experiment_history", []):
        exp_id = exp.get("id")
        # Compare as both string and integer
        if exp_id == experiment_id or exp_id == experiment_id_int:
            return exp
    return None


def load_experiment_sets():
    """Load experiment sets from JSON file."""
    data = load_experiments()
    return data.get("experiment_sets", [])


def get_experiment_set_by_id(set_id: int):
    """Find experiment set by ID."""
    sets = load_experiment_sets()
    for s in sets:
        if s.get("set_id") == set_id:
            return s
    return None


def get_experiments_by_ids(experiment_ids: list):
    """Get multiple experiments by their IDs."""
    data = load_experiments()
    experiments = []
    for exp in data.get("experiment_history", []):
        if exp.get("id") in experiment_ids:
            experiments.append(exp)
    # Sort by success rate descending
    experiments.sort(key=lambda x: x.get("results", {}).get("success_rate", 0), reverse=True)
    return experiments


def load_refinement_sets():
    """Load refinement sets from JSON file."""
    data = load_experiments()
    sets = data.get("refinement_sets", [])

    # Compute statistics for each set
    for refinement_set in sets:
        training_config = refinement_set.get('training_config', {})
        experiment_ids = refinement_set.get('experiment_ids', [])

        total_runs = len(training_config.get('seeds', []))
        completed_runs = len(experiment_ids)

        # Update statistics with computed values
        if 'statistics' not in refinement_set:
            refinement_set['statistics'] = {}

        refinement_set['statistics']['total_runs'] = total_runs
        refinement_set['statistics']['completed_runs'] = completed_runs

    return sets


def get_refinement_set_by_id(set_id: int):
    """Find refinement set by ID."""
    sets = load_refinement_sets()
    for s in sets:
        if s.get("set_id") == set_id:
            return s
    return None


def cleanup_process_resources(process_key: str):
    """Close log file handle for a process."""
    if process_key in log_file_handles and log_file_handles[process_key]:
        try:
            log_file_handles[process_key].close()
        except Exception:
            pass  # Ignore errors during cleanup
        log_file_handles[process_key] = None


def read_log_file_with_tail(log_file_path: Path, tail_lines: Optional[int] = None) -> dict:
    """Read log file, optionally returning only the last N lines.

    Args:
        log_file_path: Path to the log file
        tail_lines: Number of lines to return from end (None = all lines)

    Returns:
        dict with:
            - content: The log file content (string)
            - total_lines: Total number of lines in file
            - showing_lines: Number of lines returned
            - truncated: Whether content was truncated

    Raises:
        HTTPException: If file not found or read error
    """
    if not log_file_path.exists():
        raise HTTPException(status_code=404, detail="Log file not found")

    try:
        with open(log_file_path, 'r', encoding='utf-8', errors='replace') as f:
            lines = f.readlines()

        total_lines = len(lines)

        if tail_lines is not None and total_lines > tail_lines:
            content = ''.join(lines[-tail_lines:])
            truncated = True
            showing_lines = tail_lines
        else:
            content = ''.join(lines)
            truncated = False
            showing_lines = total_lines

        return {
            "content": content,
            "total_lines": total_lines,
            "showing_lines": showing_lines,
            "truncated": truncated
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error reading log file: {str(e)}")


# ================== Experiments Endpoints ==================

@app.get("/api/experiments")
async def get_experiments():
    """Get all experiments from experiments.json."""
    data = load_experiments()
    return data.get("experiment_history", [])


@app.get("/api/experiments/best")
async def get_best_experiment():
    """Get the best experiment."""
    data = load_experiments()
    best = data.get("best_experiment")
    if not best:
        raise HTTPException(status_code=404, detail="No best experiment found")
    return best


@app.get("/api/experiments/{experiment_id}")
async def get_experiment(experiment_id: str):
    """Get a single experiment by ID."""
    exp = get_experiment_by_id(experiment_id)
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found")
    return exp


@app.get("/api/experiment-sets")
async def get_experiment_sets():
    """Get all experiment sets."""
    sets = load_experiment_sets()
    return sets


@app.get("/api/experiment-sets/compare")
async def compare_experiment_sets(ids: str):
    """Compare multiple experiment sets side-by-side.

    Args:
        ids: Comma-separated list of set IDs (e.g., "1,2,3")
    """
    # Parse IDs
    try:
        set_ids = [int(id.strip()) for id in ids.split(",")]
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid set IDs format. Use comma-separated integers.")

    if len(set_ids) < 2:
        raise HTTPException(status_code=400, detail="At least 2 sets are required for comparison")

    # Import and use ExperimentSetManager from reward_optimizer.py
    import sys
    sys.path.insert(0, str(PYTHON_DIR))

    try:
        from reward_optimizer import ExperimentSetManager, ExperimentTracker

        # Use EXPERIMENTS_FILE to ensure tests can mock the database
        tracker = ExperimentTracker(db_path=str(EXPERIMENTS_FILE))
        manager = ExperimentSetManager(tracker)
        comparison = manager.compare_sets(set_ids)

        return comparison
    except ImportError as e:
        logger.error(f"Failed to import ExperimentSetManager: {e}")
        raise HTTPException(status_code=500, detail="Failed to load comparison module")
    except Exception as e:
        logger.error(f"Comparison failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/experiment-sets/{set_id}")
async def get_experiment_set(set_id: int):
    """Get a single experiment set by ID."""
    experiment_set = get_experiment_set_by_id(set_id)
    if not experiment_set:
        raise HTTPException(status_code=404, detail="Experiment set not found")
    return experiment_set


@app.get("/api/experiment-sets/{set_id}/experiments")
async def get_experiment_set_experiments(set_id: int):
    """Get all experiments belonging to a specific set."""
    experiment_set = get_experiment_set_by_id(set_id)
    if not experiment_set:
        raise HTTPException(status_code=404, detail="Experiment set not found")

    experiment_ids = experiment_set.get("experiment_ids", [])
    experiments = get_experiments_by_ids(experiment_ids)
    return experiments


# ================== Refinement Sets Data Endpoints ==================

@app.get("/api/refinement-sets")
async def get_refinement_sets():
    """Get all refinement sets."""
    sets = load_refinement_sets()
    return sets


@app.get("/api/refinement-sets/compare")
async def compare_refinement_sets(ids: str):
    """Compare multiple refinement sets side-by-side with parent info.

    Args:
        ids: Comma-separated list of set IDs (e.g., "1,2,3")
    """
    # Parse IDs
    try:
        set_ids = [int(id.strip()) for id in ids.split(",")]
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid set IDs format. Use comma-separated integers.")

    if len(set_ids) < 1:
        raise HTTPException(status_code=400, detail="At least 1 set is required for comparison")

    # Import and use RefinementSetManager from reward_optimizer.py
    import sys
    sys.path.insert(0, str(PYTHON_DIR))

    try:
        from reward_optimizer import RefinementSetManager, ExperimentTracker

        # Use EXPERIMENTS_FILE to ensure tests can mock the database
        tracker = ExperimentTracker(db_path=str(EXPERIMENTS_FILE))
        manager = RefinementSetManager(tracker)

        # Get all requested refinement sets with parent info
        comparison_data = []
        for set_id in set_ids:
            refinement_set = manager.get_refinement_set(set_id)
            if not refinement_set:
                raise HTTPException(status_code=404, detail=f"Refinement set {set_id} not found")

            # Get parent experiment
            parent_id = refinement_set.get("parent_experiment_id")
            parent_exp = tracker.get_experiment_by_id(parent_id) if parent_id else None

            comparison_data.append({
                "refinement_set": refinement_set,
                "parent_experiment": parent_exp
            })

        return {
            "sets": comparison_data,
            "count": len(comparison_data)
        }
    except (ImportError, ModuleNotFoundError) as e:
        # Fallback: Read directly from experiments.json
        logger.info(f"Using fallback comparison (reward_optimizer not available): {e}")

        experiments_data = load_experiments()
        refinement_sets = experiments_data.get("refinement_sets", [])
        experiment_history = experiments_data.get("experiment_history", [])

        comparison_data = []
        for set_id in set_ids:
            # Find refinement set
            refinement_set = next((s for s in refinement_sets if s.get("set_id") == set_id), None)
            if not refinement_set:
                raise HTTPException(status_code=404, detail=f"Refinement set {set_id} not found")

            # Find parent experiment
            parent_exp = None
            parent_id = refinement_set.get("parent_experiment_id")
            if parent_id:
                parent_exp = next(
                    (e for e in experiment_history if e.get("id") == parent_id),
                    None
                )

            comparison_data.append({
                "refinement_set": refinement_set,
                "parent_experiment": parent_exp
            })

        return {
            "sets": comparison_data,
            "count": len(comparison_data)
        }
    except HTTPException:
        # Re-raise HTTP exceptions as-is
        raise
    except Exception as e:
        logger.error(f"Comparison failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/refinement-sets/{set_id}")
async def get_refinement_set(set_id: int):
    """Get a single refinement set by ID."""
    refinement_set = get_refinement_set_by_id(set_id)
    if not refinement_set:
        raise HTTPException(status_code=404, detail="Refinement set not found")
    return refinement_set


@app.get("/api/refinement-sets/{set_id}/experiments")
async def get_refinement_set_experiments(set_id: int):
    """Get all experiments belonging to a specific refinement set."""
    refinement_set = get_refinement_set_by_id(set_id)
    if not refinement_set:
        raise HTTPException(status_code=404, detail="Refinement set not found")

    experiment_ids = refinement_set.get("experiment_ids", [])
    experiments = get_experiments_by_ids(experiment_ids)
    return experiments


# ================== Experiments Endpoints ==================

@app.post("/api/experiments/reset")
async def reset_experiments(request: ResetExperimentsRequest):
    """Reset experiments to empty state with backup."""

    # Create backup with timestamp
    backup_path = None
    if EXPERIMENTS_FILE.exists():
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_path = PYTHON_DIR / f"experiments_backup_{timestamp}.json"
        shutil.copy(EXPERIMENTS_FILE, backup_path)
        logger.info(f"Created backup at {backup_path}")

    # Create fresh experiments file
    fresh_data = {
        "experiment_history": [],
        "best_experiment": None,
        "notes": request.note
    }
    with open(EXPERIMENTS_FILE, 'w') as f:
        json.dump(fresh_data, f, indent=2)

    # Clean up debug images (existing pattern from line 186-192)
    deleted_images = 0
    if DEBUG_IMAGES_DIR.exists():
        for img in DEBUG_IMAGES_DIR.glob("debug_episode*.png"):
            try:
                img.unlink()
                deleted_images += 1
            except Exception:
                pass

    # Clean up test results
    deleted_test_results = False
    if TEST_RESULTS_FILE.exists():
        try:
            TEST_RESULTS_FILE.unlink()
            deleted_test_results = True
        except Exception:
            pass

    return {
        "status": "success",
        "backup_path": str(backup_path) if backup_path else None,
        "deleted_images": deleted_images,
        "deleted_test_results": deleted_test_results
    }


# ================== Test Endpoints ==================

@app.post("/api/test/run")
async def run_test(request: TestRunRequest):
    """Start a test run using train.py --test."""
    global running_processes

    # Check if test is already running
    if running_processes["test"] and running_processes["test"].poll() is None:
        raise HTTPException(status_code=409, detail="A test is already running")

    # Get experiment to find model path
    exp = get_experiment_by_id(request.experiment_id)
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found")

    model_path = exp.get("model_path")
    if not model_path:
        raise HTTPException(status_code=400, detail="Experiment has no model path")

    # Clear debug images folder before running test
    if DEBUG_IMAGES_DIR.exists():
        for img in DEBUG_IMAGES_DIR.glob("debug_episode*.png"):
            try:
                img.unlink()
            except Exception:
                pass  # Ignore errors when deleting images

    # Build command
    cmd = [
        str(PYTHON_DIR / "venv" / "Scripts" / "python.exe"),
        "-u",  # Unbuffered output for real-time progress tracking
        str(PYTHON_DIR / "train.py"),
        "--test", model_path,
        "--test-episodes", str(request.episodes)
    ]
    if request.render:
        cmd.append("--render")
    if request.scenario_level is not None:
        cmd.extend(["--scenario-level", str(request.scenario_level)])

    # Start process with output capture for progress tracking
    try:
        # Create a log file for stdout/stderr
        log_file_path = PYTHON_DIR / "test_output.log"
        log_file = open(log_file_path, "w", buffering=1)

        running_processes["test"] = subprocess.Popen(
            cmd,
            cwd=str(PYTHON_DIR),
            stdout=log_file,
            stderr=subprocess.STDOUT,
            text=True
        )
        # Track log file handle for cleanup
        log_file_handles["test"] = log_file
        # Store run parameters for progress tracking
        run_params["test"] = {"episodes": request.episodes}
        return {"status": "started", "pid": running_processes["test"].pid}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/test/status")
async def get_test_status():
    """Get the status of a running test."""
    proc = running_processes.get("test")
    if not proc:
        return {"status": "idle"}

    poll = proc.poll()
    if poll is None:
        # Parse progress from test log
        progress = None
        if "episodes" in run_params["test"]:
            log_path = PYTHON_DIR / "test_output.log"
            progress = parse_test_progress(
                str(log_path),
                run_params["test"]["episodes"]
            )

        response = {"status": "running", "pid": proc.pid}
        if progress:
            response["progress"] = progress
        return response
    else:
        # Process has completed - clear it so next status check returns "idle"
        running_processes["test"] = None
        # Close log file handle
        if "test" in log_file_handles and log_file_handles["test"]:
            log_file_handles["test"].close()
            log_file_handles["test"] = None
        return {"status": "completed", "return_code": poll}


@app.get("/api/test/results")
async def get_test_results():
    """Get the latest test results."""
    results = load_test_results()
    if not results:
        raise HTTPException(status_code=404, detail="No test results found")
    return results


@app.post("/api/test/cancel")
async def cancel_test():
    """Cancel a running test."""
    proc = running_processes.get("test")
    if not proc or proc.poll() is not None:
        raise HTTPException(status_code=404, detail="No test is running")

    proc.terminate()
    running_processes["test"] = None
    return {"status": "cancelled"}


@app.get("/api/test/logs")
async def get_test_logs(tail: Optional[int] = 1000):
    """Get the test log file contents. tail=0 returns all lines, tail=N returns last N lines."""
    log_file_path = PYTHON_DIR / "test_output.log"
    tail_lines = tail if tail and tail > 0 else None
    result = read_log_file_with_tail(log_file_path, tail_lines)

    return {
        "logs": result["content"],
        "metadata": {
            "total_lines": result["total_lines"],
            "showing_lines": result["showing_lines"],
            "truncated": result["truncated"]
        }
    }


# ================== Training/Refinement Endpoints ==================

@app.post("/api/training/refine")
async def start_refinement(request: RefinementRequest):
    """Start a refinement training session using run_experiment.py --refine."""
    global running_processes

    logger.info(f"Refinement: Request received with experiment_id={request.experiment_id}, train_steps={request.train_steps}, test_episodes={request.test_episodes}")

    # Check if refinement is already running
    if running_processes["refinement"] and running_processes["refinement"].poll() is None:
        logger.warning("Refinement: Already running, rejecting new request")
        raise HTTPException(status_code=409, detail="A refinement is already running")

    # Validate experiment exists
    logger.info(f"Refinement: Looking up experiment {request.experiment_id}")
    exp = get_experiment_by_id(request.experiment_id)
    if not exp:
        logger.error(f"Refinement: Experiment {request.experiment_id} not found")
        raise HTTPException(status_code=404, detail=f"Experiment {request.experiment_id} not found")

    logger.info(f"Refinement: Experiment found: {exp.get('id')}")

    # Build command using run_experiment.py --refine
    python_exe = PYTHON_DIR / "venv" / "Scripts" / "python.exe"
    run_experiment_script = PYTHON_DIR / "run_experiment.py"

    logger.info(f"Refinement: Python executable: {python_exe} (exists: {python_exe.exists()})")
    logger.info(f"Refinement: Run experiment script: {run_experiment_script} (exists: {run_experiment_script.exists()})")
    logger.info(f"Refinement: Working directory: {PYTHON_DIR}")

    cmd = [
        str(python_exe),
        "-u",  # Unbuffered output for real-time progress tracking
        str(run_experiment_script),
        "--refine", str(request.experiment_id),
        "--train-steps", str(request.train_steps),
        "--test-episodes", str(request.test_episodes)
    ]

    # Add optional PPO parameter flags using shared utility
    add_ppo_flags_to_command(
        cmd,
        learning_rate=request.learning_rate,
        batch_size=request.batch_size,
        n_epochs=request.n_epochs,
        clip_range=request.clip_range
    )

    logger.info(f"Refinement: Starting with command: {' '.join(cmd)}")

    # Start process with output capture for debugging
    try:
        # Create a log file for stdout/stderr
        log_file_path = PYTHON_DIR / "refinement_output.log"
        log_file = open(log_file_path, "w", buffering=1)

        running_processes["refinement"] = subprocess.Popen(
            cmd,
            cwd=str(PYTHON_DIR),
            stdout=log_file,
            stderr=subprocess.STDOUT,
            text=True
        )
        # Track log file handle for cleanup
        log_file_handles["refinement"] = log_file

        logger.info(f"Refinement: Process started with PID {running_processes['refinement'].pid}")
        logger.info(f"Refinement: Output being logged to {log_file_path}")

        # Store run parameters for progress tracking
        import time
        run_params["refinement"] = {
            "train_steps": request.train_steps,
            "test_episodes": request.test_episodes,
            "start_time": time.time()
        }

        return {
            "status": "started",
            "pid": running_processes["refinement"].pid,
            "experiment_id": request.experiment_id,
            "train_steps": request.train_steps,
            "test_episodes": request.test_episodes,
            "log_file": str(log_file_path)
        }
    except Exception as e:
        logger.error(f"Refinement: Failed to start process: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/training/refine/status")
async def get_refinement_status():
    """Get the status of a running refinement."""
    proc = running_processes.get("refinement")
    if not proc:
        return {"status": "idle"}

    poll = proc.poll()
    if poll is None:
        # Parse multi-stage progress from run_experiment.py logs
        progress = None
        log_path = PYTHON_DIR / "refinement_output.log"

        try:
            # Read recent logs to detect current stage (use more lines like batch experiments)
            from progress_parser import read_tail, get_current_stage
            recent_logs = read_tail(str(log_path), lines=500)
        except Exception as e:
            logger.error(f"Failed to read refinement logs: {e}")
            recent_logs = ""

        # Detect stage and parse appropriate progress
        # Use shared helper to get current stage
        try:
            from progress_parser import get_current_stage

            # Map stage numbers to names
            stage_names = {
                "1": "generating",
                "2": "building",
                "3": "training",
                "4": "testing",
                "5": "analyzing"
            }

            # Get the most recent stage using shared helper
            stage_num = get_current_stage(recent_logs)
            stage_name = stage_names.get(stage_num, "preparing") if stage_num else "preparing"

            # Parse detailed progress for training/testing stages
            if stage_num == "3":
                # Training stage - parse training progress
                if "train_steps" in run_params["refinement"]:
                    progress = parse_training_progress(
                        str(log_path),
                        run_params["refinement"]["train_steps"]
                    )
                    if progress:
                        progress["overall_stage"] = "Training (3/5)"
                    else:
                        progress = {"stage": "training", "message": "Training model (3/5)"}
                else:
                    progress = {"stage": "training", "message": "Training model (3/5)"}
            elif stage_num == "4":
                # Testing stage - parse test progress
                if "test_episodes" in run_params["refinement"]:
                    from progress_parser import parse_test_progress
                    progress = parse_test_progress(
                        str(log_path),
                        run_params["refinement"]["test_episodes"]
                    )
                    if progress:
                        progress["overall_stage"] = "Testing (4/5)"
                    else:
                        progress = {"stage": "testing", "message": "Testing model (4/5)"}
                else:
                    progress = {"stage": "testing", "message": "Testing model (4/5)"}
            elif stage_num == "1":
                progress = {"stage": "generating", "message": "Generating RewardCalculator.cs (1/5)"}
            elif stage_num == "2":
                progress = {"stage": "building", "message": "Building C# project (2/5)"}
            elif stage_num == "5":
                progress = {"stage": "analyzing", "message": "Analyzing results (5/5)"}
            else:
                # No stage detected yet
                progress = {"stage": "preparing", "message": "Starting refinement..."}
        except Exception as e:
            logger.error(f"Failed to parse progress: {e}", exc_info=True)
            progress = None

        # Always include progress object so frontend shows progress bar
        if not progress:
            progress = {"stage": "running", "message": "Training in progress..."}

        response = {"status": "running", "pid": proc.pid, "progress": progress}
        return response
    else:
        # Process has completed - clear it so next status check returns "idle"
        running_processes["refinement"] = None
        # Close log file handle
        if "refinement" in log_file_handles and log_file_handles["refinement"]:
            log_file_handles["refinement"].close()
            log_file_handles["refinement"] = None
        return {"status": "completed", "return_code": poll}


@app.post("/api/training/refine/cancel")
async def cancel_refinement():
    """Cancel a running refinement."""
    proc = running_processes.get("refinement")
    if not proc or proc.poll() is not None:
        raise HTTPException(status_code=404, detail="No refinement is running")

    proc.terminate()
    running_processes["refinement"] = None
    return {"status": "cancelled"}


@app.get("/api/training/refine/logs")
async def get_refinement_logs(tail: Optional[int] = 1000):
    """Get the refinement log file contents. tail=0 returns all lines, tail=N returns last N lines."""
    log_file_path = PYTHON_DIR / "refinement_output.log"
    tail_lines = tail if tail and tail > 0 else None
    result = read_log_file_with_tail(log_file_path, tail_lines)

    return {
        "log_file": str(log_file_path),
        "content": result["content"],
        "metadata": {
            "total_lines": result["total_lines"],
            "showing_lines": result["showing_lines"],
            "truncated": result["truncated"]
        }
    }


# ================== New Training Endpoints ==================

@app.get("/api/training/configs")
async def get_training_configs():
    """Get default training configuration values."""
    # Return default values from NewTrainingRequest model
    defaults = NewTrainingRequest()
    return {
        "timesteps": defaults.timesteps,
        "learning_rate": defaults.learning_rate,
        "scenario_level": defaults.scenario_level,
        "n_steps": defaults.n_steps,
        "batch_size": defaults.batch_size,
        "n_epochs": defaults.n_epochs,
        "gamma": defaults.gamma,
        "gae_lambda": defaults.gae_lambda,
        "clip_range": defaults.clip_range,
        "ent_coef": defaults.ent_coef,
        "vf_coef": defaults.vf_coef,
        "max_grad_norm": defaults.max_grad_norm,
        "checkpoint_frequency": defaults.checkpoint_frequency,
        "max_steps_per_episode": defaults.max_steps_per_episode,
        "num_parallel_envs": defaults.num_parallel_envs
    }


@app.post("/api/training/new")
async def start_new_training(request: NewTrainingRequest):
    """Start a new training session from scratch."""
    global running_processes

    logger.info(f"New Training: Request received with timesteps={request.timesteps}, lr={request.learning_rate}")

    # Check if training is already running
    if running_processes["training"] and running_processes["training"].poll() is None:
        logger.warning("New Training: Already running, rejecting new request")
        raise HTTPException(status_code=409, detail="A training session is already running")

    # Build command
    python_exe = PYTHON_DIR / "venv" / "Scripts" / "python.exe"
    train_script = PYTHON_DIR / "train.py"

    logger.info(f"New Training: Python executable: {python_exe} (exists: {python_exe.exists()})")
    logger.info(f"New Training: Train script: {train_script} (exists: {train_script.exists()})")
    logger.info(f"New Training: Working directory: {PYTHON_DIR}")

    # Build command with all parameters
    cmd = [
        str(python_exe),
        "-u",  # Unbuffered output for real-time progress tracking
        str(train_script),
        "--timesteps", str(request.timesteps),
        "--lr", str(request.learning_rate),
        "--scenario-level", str(request.scenario_level),
        "--num-envs", str(request.num_parallel_envs),
        "--max-steps", str(request.max_steps_per_episode),
        "--checkpoint-freq", str(request.checkpoint_frequency)
    ]

    # Add PPO hyperparameters (train.py will need to support these via config or CLI)
    # For now, we'll pass the core parameters that train.py already supports
    # Additional PPO params would need config file support in train.py

    logger.info(f"New Training: Starting with command: {' '.join(cmd)}")

    # Start process with output capture
    try:
        # Create a log file for stdout/stderr
        log_file_path = PYTHON_DIR / "training_output.log"
        log_file = open(log_file_path, "w", buffering=1)

        running_processes["training"] = subprocess.Popen(
            cmd,
            cwd=str(PYTHON_DIR),
            stdout=log_file,
            stderr=subprocess.STDOUT,
            text=True
        )
        # Track log file handle for cleanup
        log_file_handles["training"] = log_file

        logger.info(f"New Training: Process started with PID {running_processes['training'].pid}")
        logger.info(f"New Training: Output being logged to {log_file_path}")

        # Store run parameters for progress tracking
        run_params["training"] = {"timesteps": request.timesteps}

        return {
            "status": "started",
            "pid": running_processes["training"].pid,
            "timesteps": request.timesteps,
            "learning_rate": request.learning_rate,
            "scenario_level": request.scenario_level,
            "log_file": str(log_file_path)
        }
    except Exception as e:
        logger.error(f"New Training: Failed to start process: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/training/new/status")
async def get_new_training_status():
    """Get the status of a running new training session."""
    proc = running_processes.get("training")
    if not proc:
        return {"status": "idle"}

    poll = proc.poll()
    if poll is None:
        # Parse progress from training logs
        progress = None
        if "timesteps" in run_params["training"]:
            log_path = PYTHON_DIR / "training_output.log"
            progress = parse_training_progress(
                str(log_path),
                run_params["training"]["timesteps"]
            )

        response = {"status": "running", "pid": proc.pid}
        if progress:
            response["progress"] = progress
        return response
    else:
        # Process has completed - clear it so next status check returns "idle"
        running_processes["training"] = None
        # Close log file handle
        if "training" in log_file_handles and log_file_handles["training"]:
            log_file_handles["training"].close()
            log_file_handles["training"] = None
        if poll == 0:
            return {"status": "completed", "return_code": poll}
        else:
            return {"status": "failed", "return_code": poll}


@app.post("/api/training/new/cancel")
async def cancel_new_training():
    """Cancel a running new training session."""
    proc = running_processes.get("training")
    if not proc or proc.poll() is not None:
        raise HTTPException(status_code=404, detail="No training session is running")

    proc.terminate()
    running_processes["training"] = None
    return {"status": "cancelled"}


@app.get("/api/training/new/logs")
async def get_new_training_logs(tail: Optional[int] = 1000):
    """Get the new training log file contents. tail=0 returns all lines, tail=N returns last N lines."""
    proc = running_processes.get("training")
    if not proc:
        raise HTTPException(status_code=404, detail="No training session is running")

    log_file_path = PYTHON_DIR / "training_output.log"

    # Return empty logs if file doesn't exist yet (training just started)
    if not log_file_path.exists():
        return {
            "logs": "",
            "metadata": {
                "total_lines": 0,
                "showing_lines": 0,
                "truncated": False
            }
        }

    tail_lines = tail if tail and tail > 0 else None
    result = read_log_file_with_tail(log_file_path, tail_lines)

    return {
        "logs": result["content"],
        "metadata": {
            "total_lines": result["total_lines"],
            "showing_lines": result["showing_lines"],
            "truncated": result["truncated"]
        }
    }


# ================== Batch Experiments Endpoints ==================

@app.post("/api/experiments/batch")
async def start_batch_experiments(request: BatchExperimentsRequest):
    """Start batch experiments using Bayesian Optimization."""
    global running_processes

    logger.info(f"Batch Experiments: Request received with experiments={request.experiments}, train_steps={request.train_steps}, test_episodes={request.test_episodes}")

    # Check if batch experiments are already running
    if running_processes["batch_experiments"] and running_processes["batch_experiments"].poll() is None:
        logger.warning("Batch Experiments: Already running, rejecting new request")
        raise HTTPException(status_code=409, detail="Batch experiments are already running")

    # Build command
    python_exe = PYTHON_DIR / "venv" / "Scripts" / "python.exe"
    batch_script = PYTHON_DIR / "run_batch_optimization.py"

    logger.info(f"Batch Experiments: Python executable: {python_exe} (exists: {python_exe.exists()})")
    logger.info(f"Batch Experiments: Batch script: {batch_script} (exists: {batch_script.exists()})")
    logger.info(f"Batch Experiments: Working directory: {PYTHON_DIR}")

    # Build command with parameters
    cmd = [
        str(python_exe),
        "-u",  # Unbuffered output for real-time progress tracking
        str(batch_script),
        "--experiments", str(request.experiments),
        "--train-steps", str(request.train_steps),
        "--test-episodes", str(request.test_episodes)
    ]

    logger.info(f"Batch Experiments: Starting with command: {' '.join(cmd)}")

    # Start process with output capture
    try:
        # Create a log file for stdout/stderr
        log_file_path = PYTHON_DIR / "batch_experiments_output.log"
        log_file = open(log_file_path, "w", buffering=1)

        running_processes["batch_experiments"] = subprocess.Popen(
            cmd,
            cwd=str(PYTHON_DIR),
            stdout=log_file,
            stderr=subprocess.STDOUT,
            text=True
        )
        # Track log file handle for cleanup
        log_file_handles["batch_experiments"] = log_file

        logger.info(f"Batch Experiments: Process started with PID {running_processes['batch_experiments'].pid}")
        logger.info(f"Batch Experiments: Output being logged to {log_file_path}")

        # Store run parameters for progress tracking
        run_params["batch"] = {"experiments": request.experiments}

        return {
            "status": "started",
            "pid": running_processes["batch_experiments"].pid,
            "experiments": request.experiments,
            "train_steps": request.train_steps,
            "test_episodes": request.test_episodes,
            "log_file": str(log_file_path)
        }
    except Exception as e:
        logger.error(f"Batch Experiments: Failed to start process: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/experiments/batch/status")
async def get_batch_experiments_status():
    """Get the status of running batch experiments."""
    proc = running_processes.get("batch_experiments")
    if not proc:
        return {"status": "idle"}

    poll = proc.poll()
    if poll is None:
        # Parse progress from batch logs
        progress = None
        if "experiments" in run_params["batch"]:
            log_path = PYTHON_DIR / "batch_experiments_output.log"
            progress = parse_batch_progress(
                str(log_path),
                run_params["batch"]["experiments"]
            )

        response = {"status": "running", "pid": proc.pid}
        if progress:
            response["progress"] = progress
        return response
    else:
        # Process has completed - clear it so next status check returns "idle"
        running_processes["batch_experiments"] = None
        # Close log file handle
        if "batch_experiments" in log_file_handles and log_file_handles["batch_experiments"]:
            log_file_handles["batch_experiments"].close()
            log_file_handles["batch_experiments"] = None
        if poll == 0:
            return {"status": "completed", "return_code": poll}
        else:
            return {"status": "failed", "return_code": poll}


@app.post("/api/experiments/batch/cancel")
async def cancel_batch_experiments():
    """Cancel running batch experiments."""
    proc = running_processes.get("batch_experiments")
    if not proc or proc.poll() is not None:
        raise HTTPException(status_code=404, detail="No batch experiments are running")

    proc.terminate()
    running_processes["batch_experiments"] = None
    return {"status": "cancelled"}


@app.get("/api/experiments/batch/logs")
async def get_batch_experiments_logs(tail: Optional[int] = 1000):
    """Get the batch experiments log file contents. tail=0 returns all lines, tail=N returns last N lines."""
    log_file_path = PYTHON_DIR / "batch_experiments_output.log"
    tail_lines = tail if tail and tail > 0 else None
    result = read_log_file_with_tail(log_file_path, tail_lines)

    return {
        "logs": result["content"],
        "metadata": {
            "total_lines": result["total_lines"],
            "showing_lines": result["showing_lines"],
            "truncated": result["truncated"]
        }
    }


# ================== Batch Experiment Sets Endpoints ==================

@app.post("/api/experiment-sets/batch")
async def start_batch_experiment_sets(request: BatchExperimentSetsRequest):
    """Start batch experiment sets using multi-seed statistical validation."""
    global running_processes

    logger.info(f"Batch Experiment Sets: Request received with num_sets={request.num_sets}, train_steps={request.train_steps}, test_episodes={request.test_episodes}")

    # Check if batch experiment sets are already running
    if running_processes["batch_experiment_sets"] and running_processes["batch_experiment_sets"].poll() is None:
        logger.warning("Batch Experiment Sets: Already running, rejecting new request")
        raise HTTPException(status_code=409, detail="Batch experiment sets are already running")

    # Build command
    python_exe = PYTHON_DIR / "venv" / "Scripts" / "python.exe"
    batch_sets_script = PYTHON_DIR / "run_batch_experiment_sets.py"

    logger.info(f"Batch Experiment Sets: Python executable: {python_exe} (exists: {python_exe.exists()})")
    logger.info(f"Batch Experiment Sets: Batch sets script: {batch_sets_script} (exists: {batch_sets_script.exists()})")
    logger.info(f"Batch Experiment Sets: Working directory: {PYTHON_DIR}")

    # Parse seeds to get count
    seeds_list = [int(s.strip()) for s in request.seeds.split(",")]
    seeds_count = len(seeds_list)

    # Build command with parameters
    cmd = [
        str(python_exe),
        "-u",  # Unbuffered output for real-time progress tracking
        str(batch_sets_script),
        "--num-sets", str(request.num_sets),
        "--train-steps", str(request.train_steps),
        "--test-episodes", str(request.test_episodes),
        "--seeds", request.seeds,
        "--name-prefix", request.name_prefix,
        "--scenario-level", str(request.scenario_level)
    ]

    # Add resume flag if requested
    if request.resume:
        cmd.append("--resume")

    logger.info(f"Batch Experiment Sets: Starting with command: {' '.join(cmd)}")

    # Start process with output capture
    try:
        # Create a log file for stdout/stderr
        log_file_path = PYTHON_DIR / "batch_experiment_sets_output.log"
        log_file = open(log_file_path, "w", buffering=1)

        running_processes["batch_experiment_sets"] = subprocess.Popen(
            cmd,
            cwd=str(PYTHON_DIR),
            stdout=log_file,
            stderr=subprocess.STDOUT,
            text=True
        )
        # Track log file handle for cleanup
        log_file_handles["batch_experiment_sets"] = log_file

        logger.info(f"Batch Experiment Sets: Process started with PID {running_processes['batch_experiment_sets'].pid}")
        logger.info(f"Batch Experiment Sets: Output being logged to {log_file_path}")

        # Store run parameters for progress tracking
        run_params["batch_experiment_sets"] = {
            "num_sets": request.num_sets,
            "seeds_count": seeds_count
        }

        return {
            "status": "started",
            "pid": running_processes["batch_experiment_sets"].pid,
            "num_sets": request.num_sets,
            "seeds_count": seeds_count,
            "train_steps": request.train_steps,
            "test_episodes": request.test_episodes,
            "scenario_level": request.scenario_level,
            "log_file": str(log_file_path)
        }
    except Exception as e:
        logger.error(f"Batch Experiment Sets: Failed to start process: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/experiment-sets/batch/status")
async def get_batch_experiment_sets_status():
    """Get the status of running batch experiment sets."""
    proc = running_processes.get("batch_experiment_sets")
    if not proc:
        return {"status": "idle"}

    poll = proc.poll()
    if poll is None:
        # Parse nested progress from batch experiment sets logs
        progress = None
        if "num_sets" in run_params["batch_experiment_sets"] and "seeds_count" in run_params["batch_experiment_sets"]:
            log_path = PYTHON_DIR / "batch_experiment_sets_output.log"
            progress = parse_batch_experiment_sets_progress(
                str(log_path),
                run_params["batch_experiment_sets"]["num_sets"],
                run_params["batch_experiment_sets"]["seeds_count"]
            )

        response = {"status": "running", "pid": proc.pid}
        if progress:
            response["progress"] = progress
        return response
    else:
        # Process has completed - clear it so next status check returns "idle"
        running_processes["batch_experiment_sets"] = None
        # Close log file handle
        if "batch_experiment_sets" in log_file_handles and log_file_handles["batch_experiment_sets"]:
            log_file_handles["batch_experiment_sets"].close()
            log_file_handles["batch_experiment_sets"] = None
        if poll == 0:
            return {"status": "completed", "return_code": poll}
        else:
            return {"status": "failed", "return_code": poll}


@app.post("/api/experiment-sets/batch/cancel")
async def cancel_batch_experiment_sets():
    """Cancel running batch experiment sets."""
    proc = running_processes.get("batch_experiment_sets")
    if not proc or proc.poll() is not None:
        raise HTTPException(status_code=404, detail="No batch experiment sets are running")

    proc.terminate()
    running_processes["batch_experiment_sets"] = None
    return {"status": "cancelled"}


@app.get("/api/experiment-sets/batch/logs")
async def get_batch_experiment_sets_logs(tail: Optional[int] = 1000):
    """Get the batch experiment sets log file contents. tail=0 returns all lines, tail=N returns last N lines."""
    log_file_path = PYTHON_DIR / "batch_experiment_sets_output.log"
    tail_lines = tail if tail and tail > 0 else None
    result = read_log_file_with_tail(log_file_path, tail_lines)

    return {
        "logs": result["content"],
        "metadata": {
            "total_lines": result["total_lines"],
            "showing_lines": result["showing_lines"],
            "truncated": result["truncated"]
        }
    }


# ================== Refinement Sets Batch Execution Endpoints ==================

@app.post("/api/refinement-sets/batch")
async def start_batch_refinement_sets(request: RefinementSetBatchRequest):
    """Start new or resume refinement set using multi-seed statistical validation."""
    global running_processes

    logger.info(f"Refinement Sets: Request received - parent_id={request.parent_experiment_id}, resume_id={request.resume_set_id}, train_steps={request.train_steps}")

    # Explicit XOR validation
    if request.parent_experiment_id is None and request.resume_set_id is None:
        raise HTTPException(
            status_code=422,
            detail="Must provide either parent_experiment_id (for new refinement set) OR resume_set_id (to resume existing set)"
        )
    if request.parent_experiment_id is not None and request.resume_set_id is not None:
        raise HTTPException(
            status_code=422,
            detail="Cannot provide both parent_experiment_id and resume_set_id. Choose one."
        )

    # Check if refinement sets are already running
    if running_processes["refinement_sets"] and running_processes["refinement_sets"].poll() is None:
        logger.warning("Refinement Sets: Already running, rejecting new request")
        raise HTTPException(status_code=409, detail="Refinement sets are already running")

    # Validate parent experiment exists (if new refinement set)
    if request.parent_experiment_id is not None:
        exp = get_experiment_by_id(str(request.parent_experiment_id))
        if not exp:
            logger.error(f"Refinement Sets: Parent experiment {request.parent_experiment_id} not found")
            raise HTTPException(status_code=404, detail=f"Experiment {request.parent_experiment_id} not found")

    # Validate refinement set exists (if resuming)
    if request.resume_set_id is not None:
        refinement_set = get_refinement_set_by_id(request.resume_set_id)
        if not refinement_set:
            logger.error(f"Refinement Sets: Refinement set {request.resume_set_id} not found")
            raise HTTPException(status_code=404, detail=f"Refinement set {request.resume_set_id} not found")

    # Build command
    python_exe = PYTHON_DIR / "venv" / "Scripts" / "python.exe"
    refinement_sets_script = PYTHON_DIR / "run_refinement_set.py"

    logger.info(f"Refinement Sets: Python executable: {python_exe} (exists: {python_exe.exists()})")
    logger.info(f"Refinement Sets: Refinement sets script: {refinement_sets_script} (exists: {refinement_sets_script.exists()})")
    logger.info(f"Refinement Sets: Working directory: {PYTHON_DIR}")

    # Parse seeds to get count
    seeds_list = [int(s.strip()) for s in request.seeds.split(",")]
    seeds_count = len(seeds_list)

    # Build command with parameters
    cmd = [
        str(python_exe),
        "-u",  # Unbuffered output for real-time progress tracking
        str(refinement_sets_script),
        "--train-steps", str(request.train_steps),
        "--test-episodes", str(request.test_episodes),
        "--seeds", request.seeds
    ]

    # Add either --experiment or --resume-set flag
    if request.parent_experiment_id is not None:
        cmd.extend(["--experiment", str(request.parent_experiment_id)])
    else:
        cmd.extend(["--resume-set", str(request.resume_set_id)])

    # Add optional PPO parameter flags using shared utility
    add_ppo_flags_to_command(
        cmd,
        learning_rate=request.learning_rate,
        batch_size=request.batch_size,
        n_epochs=request.n_epochs,
        clip_range=request.clip_range
    )

    # Add scenario_level if provided
    if request.scenario_level is not None:
        cmd.extend(["--scenario-level", str(request.scenario_level)])

    logger.info(f"Refinement Sets: Starting with command: {' '.join(cmd)}")

    # Start process with output capture
    try:
        # Create a log file for stdout/stderr
        log_file_path = PYTHON_DIR / "refinement_sets_output.log"
        log_file = open(log_file_path, "w", buffering=1)
        log_file_handles["refinement_sets"] = log_file  # Track handle

        running_processes["refinement_sets"] = subprocess.Popen(
            cmd,
            cwd=str(PYTHON_DIR),
            stdout=log_file,
            stderr=subprocess.STDOUT,
            text=True
        )

        logger.info(f"Refinement Sets: Process started with PID {running_processes['refinement_sets'].pid}")
        logger.info(f"Refinement Sets: Output being logged to {log_file_path}")

        # Store run parameters for progress tracking
        run_params["refinement_sets"] = {
            "parent_experiment_id": request.parent_experiment_id,
            "resume_set_id": request.resume_set_id,
            "seeds_count": seeds_count
        }

        return {
            "status": "started",
            "pid": running_processes["refinement_sets"].pid,
            "parent_experiment_id": request.parent_experiment_id,
            "resume_set_id": request.resume_set_id,
            "seeds_count": seeds_count,
            "train_steps": request.train_steps,
            "test_episodes": request.test_episodes,
            "scenario_level": request.scenario_level,
            "log_file": str(log_file_path)
        }
    except Exception as e:
        logger.error(f"Refinement Sets: Failed to start process: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/refinement-sets/batch/status")
async def get_batch_refinement_sets_status():
    """Get the status of running refinement sets."""
    proc = running_processes.get("refinement_sets")
    if not proc:
        return {"status": "idle"}

    poll = proc.poll()
    if poll is None:
        # Parse progress from refinement sets logs
        progress = None
        if "seeds_count" in run_params["refinement_sets"]:
            log_path = PYTHON_DIR / "refinement_sets_output.log"
            progress = parse_refinement_set_progress(
                str(log_path),
                run_params["refinement_sets"]["seeds_count"]
            )

        response = {"status": "running", "pid": proc.pid}
        if progress:
            response["progress"] = progress
        return response
    else:
        # Process has completed - cleanup resources
        cleanup_process_resources("refinement_sets")
        running_processes["refinement_sets"] = None
        if poll == 0:
            return {"status": "completed", "return_code": poll}
        else:
            return {"status": "failed", "return_code": poll}


@app.post("/api/refinement-sets/batch/cancel")
async def cancel_batch_refinement_sets():
    """Cancel running refinement sets."""
    proc = running_processes.get("refinement_sets")
    if not proc or proc.poll() is not None:
        raise HTTPException(status_code=404, detail="No refinement sets are running")

    proc.terminate()
    cleanup_process_resources("refinement_sets")  # Close log file
    running_processes["refinement_sets"] = None
    return {"status": "cancelled"}


@app.get("/api/refinement-sets/batch/logs")
async def get_batch_refinement_sets_logs(tail: Optional[int] = 1000):
    """Get the refinement sets log file contents. tail=0 returns all lines, tail=N returns last N lines."""
    log_file_path = PYTHON_DIR / "refinement_sets_output.log"
    tail_lines = tail if tail and tail > 0 else None
    result = read_log_file_with_tail(log_file_path, tail_lines)

    return {
        "logs": result["content"],
        "metadata": {
            "total_lines": result["total_lines"],
            "showing_lines": result["showing_lines"],
            "truncated": result["truncated"]
        }
    }


# ================== Top Refinement Sets Endpoints ==================

@app.post("/api/top-refinement-sets/start")
async def start_top_refinement_sets(request: TopRefinementSetsRequest):
    """Start refinement sets for top experiments from various sources."""
    global running_processes

    logger.info(f"Top Refinement Sets: Request received - top_n={request.top_n}, source={request.source}, train_steps={request.train_steps}")

    # Check if top refinement sets are already running
    if running_processes["top_refinement_sets"] and running_processes["top_refinement_sets"].poll() is None:
        logger.warning("Top Refinement Sets: Already running, rejecting new request")
        raise HTTPException(status_code=409, detail="Top refinement sets are already running")

    # Build command
    python_exe = PYTHON_DIR / "venv" / "Scripts" / "python.exe"
    script = PYTHON_DIR / "run_top_refinement_sets.py"

    logger.info(f"Top Refinement Sets: Python executable: {python_exe} (exists: {python_exe.exists()})")
    logger.info(f"Top Refinement Sets: Script: {script} (exists: {script.exists()})")
    logger.info(f"Top Refinement Sets: Working directory: {PYTHON_DIR}")

    # Parse seeds to get count
    seeds_list = [int(s.strip()) for s in request.seeds.split(",")]
    seeds_count = len(seeds_list)

    # Build command with parameters
    cmd = [
        str(python_exe),
        "-u",  # Unbuffered output for real-time progress tracking
        str(script),
        "--yes",  # Auto-confirm, no interactive prompt
        "--top", str(request.top_n),
        "--train-steps", str(request.train_steps),
        "--test-episodes", str(request.test_episodes),
        "--source", request.source,
        "--sort-by", request.sort_by,
        "--seeds", request.seeds
    ]

    # Add resume flag if requested
    if request.resume:
        cmd.append("--resume")

    # Add optional PPO parameter flags using shared utility
    add_ppo_flags_to_command(
        cmd,
        learning_rate=request.learning_rate,
        batch_size=request.batch_size,
        n_epochs=request.n_epochs,
        clip_range=request.clip_range
    )

    # Add scenario_level if provided
    if request.scenario_level is not None:
        cmd.extend(["--scenario-level", str(request.scenario_level)])

    logger.info(f"Top Refinement Sets: Starting with command: {' '.join(cmd)}")

    # Start process with output capture
    try:
        # Create a log file for stdout/stderr
        log_file_path = PYTHON_DIR / "top_refinement_sets_output.log"
        log_file = open(log_file_path, "w", buffering=1)
        log_file_handles["top_refinement_sets"] = log_file  # Track handle

        running_processes["top_refinement_sets"] = subprocess.Popen(
            cmd,
            cwd=str(PYTHON_DIR),
            stdout=log_file,
            stderr=subprocess.STDOUT,
            text=True
        )

        logger.info(f"Top Refinement Sets: Process started with PID {running_processes['top_refinement_sets'].pid}")
        logger.info(f"Top Refinement Sets: Output being logged to {log_file_path}")

        # Store run parameters for progress tracking
        run_params["top_refinement_sets"] = {
            "top_n": request.top_n,
            "seeds_count": seeds_count,
            "source": request.source
        }

        return {
            "status": "started",
            "pid": running_processes["top_refinement_sets"].pid,
            "top_n": request.top_n,
            "source": request.source,
            "seeds_count": seeds_count,
            "train_steps": request.train_steps,
            "test_episodes": request.test_episodes,
            "scenario_level": request.scenario_level,
            "log_file": str(log_file_path)
        }
    except Exception as e:
        logger.error(f"Top Refinement Sets: Failed to start process: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/top-refinement-sets/status")
async def get_top_refinement_sets_status():
    """Get the status of running top refinement sets."""
    proc = running_processes.get("top_refinement_sets")
    if not proc:
        return {"status": "idle"}

    poll = proc.poll()
    if poll is None:
        # Parse progress from top refinement sets logs
        progress = None
        if "top_n" in run_params["top_refinement_sets"] and "seeds_count" in run_params["top_refinement_sets"]:
            log_path = PYTHON_DIR / "top_refinement_sets_output.log"
            progress = parse_top_refinement_sets_progress(
                str(log_path),
                run_params["top_refinement_sets"]["top_n"],
                run_params["top_refinement_sets"]["seeds_count"]
            )

        response = {"status": "running", "pid": proc.pid}
        if progress:
            response["progress"] = progress
        return response
    else:
        # Process has completed - cleanup resources
        cleanup_process_resources("top_refinement_sets")
        running_processes["top_refinement_sets"] = None
        if poll == 0:
            return {"status": "completed", "return_code": poll}
        else:
            return {"status": "failed", "return_code": poll}


@app.post("/api/top-refinement-sets/cancel")
async def cancel_top_refinement_sets():
    """Cancel running top refinement sets."""
    proc = running_processes.get("top_refinement_sets")
    if not proc or proc.poll() is not None:
        raise HTTPException(status_code=404, detail="No top refinement sets are running")

    proc.terminate()
    cleanup_process_resources("top_refinement_sets")  # Close log file
    running_processes["top_refinement_sets"] = None
    return {"status": "cancelled"}


@app.get("/api/top-refinement-sets/logs")
async def get_top_refinement_sets_logs(tail: Optional[int] = 1000):
    """Get the top refinement sets log file contents. tail=0 returns all lines, tail=N returns last N lines."""
    log_file_path = PYTHON_DIR / "top_refinement_sets_output.log"

    # Return empty logs if file doesn't exist yet (process hasn't started or just started)
    if not log_file_path.exists():
        return {
            "logs": "",
            "metadata": {
                "total_lines": 0,
                "showing_lines": 0,
                "truncated": False
            }
        }

    tail_lines = tail if tail and tail > 0 else None
    result = read_log_file_with_tail(log_file_path, tail_lines)

    return {
        "logs": result["content"],
        "metadata": {
            "total_lines": result["total_lines"],
            "showing_lines": result["showing_lines"],
            "truncated": result["truncated"]
        }
    }


# ================== ONNX Export Endpoints ==================

# Storage for export results
export_result = {"status": "idle", "output": "", "return_code": None, "output_path": None}


@app.post("/api/onnx/export")
async def export_onnx(request: OnnxExportRequest):
    """Export model to ONNX format (synchronous for debugging)."""
    global export_result

    logger.info(f"ONNX Export: Starting export for experiment {request.experiment_id}")

    exp = get_experiment_by_id(request.experiment_id)
    if not exp:
        logger.error(f"ONNX Export: Experiment {request.experiment_id} not found")
        raise HTTPException(status_code=404, detail="Experiment not found")

    model_path = exp.get("model_path")
    if not model_path:
        logger.error(f"ONNX Export: Experiment {request.experiment_id} has no model path")
        raise HTTPException(status_code=400, detail="Experiment has no model path")

    # Output path next to the model
    model_dir = Path(model_path).parent
    output_path = model_dir / "model.onnx"

    logger.info(f"ONNX Export: Model path: {model_path}")
    logger.info(f"ONNX Export: Output path: {output_path}")

    cmd = [
        str(PYTHON_DIR / "venv" / "Scripts" / "python.exe"),
        str(PYTHON_DIR / "export_onnx.py"),
        model_path,
        "--output", str(output_path)
    ]

    logger.info(f"ONNX Export: Command: {' '.join(cmd)}")
    logger.info(f"ONNX Export: Working directory: {PYTHON_DIR}")

    try:
        # Run synchronously to capture output
        logger.info("ONNX Export: Running export script...")
        result = subprocess.run(
            cmd,
            cwd=str(PYTHON_DIR),
            capture_output=True,
            text=True,
            timeout=120  # 2 minute timeout
        )

        logger.info(f"ONNX Export: Script completed with return code {result.returncode}")
        logger.info(f"ONNX Export: STDOUT: {result.stdout[:500]}")  # First 500 chars
        if result.stderr:
            logger.warning(f"ONNX Export: STDERR: {result.stderr[:500]}")

        export_result = {
            "status": "completed",
            "output": result.stdout + result.stderr,
            "return_code": result.returncode,
            "output_path": str(output_path)
        }

        if result.returncode == 0:
            # Check if file actually exists
            if output_path.exists():
                file_size = output_path.stat().st_size
                logger.info(f"ONNX Export: SUCCESS - File created at {output_path} ({file_size} bytes)")
            else:
                logger.error(f"ONNX Export: Script reported success but file not found at {output_path}")
            return {"status": "success", "output_path": str(output_path), "output": result.stdout}
        else:
            logger.error(f"ONNX Export: FAILED with return code {result.returncode}")
            return {"status": "failed", "output_path": str(output_path), "output": result.stdout + result.stderr, "return_code": result.returncode}
    except subprocess.TimeoutExpired:
        logger.error("ONNX Export: Export timed out after 120 seconds")
        export_result = {"status": "timeout", "output": "Export timed out after 120 seconds", "return_code": -1, "output_path": str(output_path)}
        raise HTTPException(status_code=500, detail="Export timed out")
    except Exception as e:
        logger.error(f"ONNX Export: Exception occurred: {str(e)}")
        export_result = {"status": "error", "output": str(e), "return_code": -1, "output_path": str(output_path)}
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/onnx/deploy")
async def deploy_onnx(request: OnnxDeployRequest):
    """Deploy the ONNX model from the selected experiment to the game folder."""
    logger.info(f"ONNX Deploy: Starting deployment for experiment {request.experiment_id}")

    # Get the experiment to find its model path
    exp = get_experiment_by_id(request.experiment_id)
    if not exp:
        logger.error(f"ONNX Deploy: Experiment {request.experiment_id} not found")
        raise HTTPException(status_code=404, detail="Experiment not found")

    model_path = exp.get("model_path")
    if not model_path:
        logger.error(f"ONNX Deploy: Experiment {request.experiment_id} has no model path")
        raise HTTPException(status_code=400, detail="Experiment has no model path")

    # Look for the ONNX file next to the model (resolve relative to PYTHON_DIR)
    model_full_path = PYTHON_DIR / model_path
    model_dir = model_full_path.parent
    source = model_dir / "model.onnx"

    logger.info(f"ONNX Deploy: Experiment model path: {model_path}")
    logger.info(f"ONNX Deploy: Full model path: {model_full_path}")
    logger.info(f"ONNX Deploy: Looking for ONNX file at: {source}")

    if not source.exists():
        logger.error(f"ONNX Deploy: ONNX file not found at {source}")
        logger.info(f"ONNX Deploy: You need to export this experiment to ONNX first")
        raise HTTPException(
            status_code=404,
            detail=f"No ONNX model found for this experiment. Please export it first."
        )

    target = DEPLOY_TARGET
    logger.info(f"ONNX Deploy: Target path: {target}")

    # Check if target already exists and log its current state
    import datetime
    target_existed_before = target.exists()
    if target_existed_before:
        old_mtime = target.stat().st_mtime
        old_size = target.stat().st_size
        old_time_str = datetime.datetime.fromtimestamp(old_mtime).strftime('%Y-%m-%d %H:%M:%S')
        logger.info(f"ONNX Deploy: Target file already exists - Size: {old_size} bytes, Modified: {old_time_str}")
    else:
        logger.info(f"ONNX Deploy: Target file does not exist yet")

    try:
        target.parent.mkdir(parents=True, exist_ok=True)
        logger.info(f"ONNX Deploy: Copying {source} -> {target}")

        # Get source file info before copy
        source_size = source.stat().st_size
        source_mtime = source.stat().st_mtime
        source_time_str = datetime.datetime.fromtimestamp(source_mtime).strftime('%Y-%m-%d %H:%M:%S')
        logger.info(f"ONNX Deploy: Source file - Size: {source_size} bytes, Modified: {source_time_str}")

        # Perform the copy
        shutil.copy2(source, target)

        # Verify the copy
        if target.exists():
            target_size = target.stat().st_size
            target_mtime = target.stat().st_mtime
            target_time_str = datetime.datetime.fromtimestamp(target_mtime).strftime('%Y-%m-%d %H:%M:%S')

            logger.info(f"ONNX Deploy: SUCCESS - Copied {source_size} bytes")
            logger.info(f"ONNX Deploy: Target file - Size: {target_size} bytes, Modified: {target_time_str}")

            # Check if modification time was updated
            if target_existed_before:
                if target_mtime > old_mtime:
                    time_diff = target_mtime - old_mtime
                    logger.info(f"ONNX Deploy: ✓ File modification time UPDATED (changed by {time_diff:.1f} seconds)")
                else:
                    logger.warning(f"ONNX Deploy: ⚠ File modification time NOT UPDATED! Old: {old_time_str}, New: {target_time_str}")

            # Verify size matches
            if source_size != target_size:
                logger.warning(f"ONNX Deploy: ⚠ Size mismatch! Source: {source_size}, Target: {target_size}")
            else:
                logger.info(f"ONNX Deploy: ✓ File size matches source")

            # Verify modification time matches source (within 1 second due to filesystem precision)
            if abs(target_mtime - source_mtime) < 1.0:
                logger.info(f"ONNX Deploy: ✓ File timestamp matches source")
            else:
                logger.warning(f"ONNX Deploy: ⚠ Timestamp differs from source by {abs(target_mtime - source_mtime):.1f} seconds")
        else:
            logger.error(f"ONNX Deploy: ✗ Copy completed but target file not found at {target}")

        return {"status": "deployed", "source": str(source), "target": str(target)}
    except Exception as e:
        logger.error(f"ONNX Deploy: Exception during deployment: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/onnx/status")
async def get_onnx_status():
    """Get the status of the last ONNX export."""
    return export_result


@app.post("/api/onnx/export-sync")
async def export_onnx_sync(request: OnnxExportRequest):
    """Export model to ONNX format synchronously (new endpoint for testing)."""
    exp = get_experiment_by_id(request.experiment_id)
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found")

    model_path = exp.get("model_path")
    if not model_path:
        raise HTTPException(status_code=400, detail="Experiment has no model path")

    # Output path next to the model
    model_dir = Path(model_path).parent
    output_path = model_dir / "model.onnx"

    cmd = [
        str(PYTHON_DIR / "venv" / "Scripts" / "python.exe"),
        str(PYTHON_DIR / "export_onnx.py"),
        model_path,
        "--output", str(output_path)
    ]

    try:
        # Run synchronously to capture output
        result = subprocess.run(
            cmd,
            cwd=str(PYTHON_DIR),
            capture_output=True,
            text=True,
            timeout=120  # 2 minute timeout
        )

        if result.returncode == 0:
            return {"status": "success", "output_path": str(output_path), "output": result.stdout, "cmd": " ".join(cmd)}
        else:
            return {"status": "failed", "output_path": str(output_path), "output": result.stdout + result.stderr, "return_code": result.returncode, "cmd": " ".join(cmd)}
    except subprocess.TimeoutExpired:
        raise HTTPException(status_code=500, detail="Export timed out after 120 seconds")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ================== TensorBoard Endpoints ==================

@app.post("/api/tensorboard/launch")
async def launch_tensorboard():
    """Start TensorBoard."""
    global running_processes

    if running_processes["tensorboard"] and running_processes["tensorboard"].poll() is None:
        return {"status": "already_running", "url": "http://localhost:6006"}

    cmd = [
        str(PYTHON_DIR / "venv" / "Scripts" / "tensorboard.exe"),
        "--logdir", str(PYTHON_DIR / "logs")
    ]

    try:
        running_processes["tensorboard"] = subprocess.Popen(
            cmd,
            cwd=str(PYTHON_DIR),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT
        )
        return {"status": "started", "url": "http://localhost:6006"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/tensorboard/stop")
async def stop_tensorboard():
    """Stop TensorBoard."""
    proc = running_processes.get("tensorboard")
    if not proc or proc.poll() is not None:
        raise HTTPException(status_code=404, detail="TensorBoard is not running")

    proc.terminate()
    running_processes["tensorboard"] = None
    return {"status": "stopped"}


@app.get("/api/tensorboard/status")
async def get_tensorboard_status():
    """Check if TensorBoard is running."""
    proc = running_processes.get("tensorboard")
    if not proc or proc.poll() is not None:
        return {"status": "stopped"}
    return {"status": "running", "url": "http://localhost:6006"}


# ================== Image Endpoints ==================

@app.get("/api/images")
async def list_images():
    """List available debug images."""
    if not DEBUG_IMAGES_DIR.exists():
        return []

    images = []
    for img in DEBUG_IMAGES_DIR.glob("debug_episode*.png"):
        images.append({
            "filename": img.name,
            "url": f"/api/images/{img.name}"
        })

    # Sort by episode number
    images.sort(key=lambda x: int(x["filename"].replace("debug_episode", "").replace(".png", "")))
    return images


@app.get("/api/images/{filename}")
async def get_image(filename: str):
    """Serve a debug image."""
    filepath = DEBUG_IMAGES_DIR / filename
    if not filepath.exists():
        raise HTTPException(status_code=404, detail="Image not found")

    return FileResponse(filepath, media_type="image/png")


# ================== Explorer Endpoints ==================

@app.post("/api/explorer/open")
async def open_in_explorer(request: ExplorerOpenRequest):
    """Open file or folder in system file explorer."""
    import platform
    import sys

    path_obj = Path(request.path)
    logger.info(f"Explorer: Request to open {path_obj} (select_file={request.select_file})")

    # Handle relative paths by resolving them relative to PYTHON_DIR
    if not path_obj.is_absolute():
        path_obj = PYTHON_DIR / path_obj
        logger.info(f"Explorer: Resolved relative path to {path_obj}")

    # If path doesn't exist, try parent directory
    if not path_obj.exists():
        logger.warning(f"Explorer: Path does not exist: {path_obj}")
        if path_obj.parent.exists():
            logger.info(f"Explorer: Falling back to parent directory: {path_obj.parent}")
            path_obj = path_obj.parent
            request.select_file = False  # Can't select file if it doesn't exist
        else:
            logger.error(f"Explorer: Parent directory also does not exist: {path_obj.parent}")
            raise HTTPException(status_code=404, detail=f"Path not found: {request.path}")

    try:
        system = platform.system()

        if system == "Windows":
            if request.select_file and path_obj.is_file():
                # Open explorer and select the file
                cmd = ["explorer", "/select,", str(path_obj)]
            else:
                # Open explorer at the folder
                cmd = ["explorer", str(path_obj)]

            logger.info(f"Explorer: Running command: {' '.join(cmd)}")
            subprocess.Popen(cmd)

        elif system == "Darwin":  # macOS
            if request.select_file and path_obj.is_file():
                cmd = ["open", "-R", str(path_obj)]
            else:
                cmd = ["open", str(path_obj)]

            logger.info(f"Explorer: Running command: {' '.join(cmd)}")
            subprocess.Popen(cmd)

        elif system == "Linux":
            # xdg-open doesn't have a "select file" option
            if path_obj.is_file():
                path_obj = path_obj.parent

            cmd = ["xdg-open", str(path_obj)]
            logger.info(f"Explorer: Running command: {' '.join(cmd)}")
            subprocess.Popen(cmd)

        else:
            logger.error(f"Explorer: Unsupported platform: {system}")
            raise HTTPException(status_code=500, detail=f"Unsupported platform: {system}")

        return {"status": "success", "path": str(path_obj)}

    except Exception as e:
        logger.error(f"Explorer: Failed to open: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


# ================== Health Check ==================

@app.get("/api/health")
async def health_check():
    """Health check endpoint."""
    return {"status": "ok", "version": "2.0.0"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)


