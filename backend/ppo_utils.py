"""Shared utilities for PPO hyperparameter handling across refinement endpoints."""
from typing import List, Optional
from pydantic import Field, validator


def validate_batch_size(v: Optional[int]) -> Optional[int]:
    """
    Validator function for batch_size parameter.
    Ensures batch_size divides n_steps (2048) evenly.

    Usage in Pydantic models:
        @validator('batch_size')
        def validate_batch_size_field(cls, v):
            return validate_batch_size(v)
    """
    if v is not None and 2048 % v != 0:
        raise ValueError(
            f'batch_size must divide n_steps (2048) evenly. '
            f'Valid values: 16, 32, 64, 128, 256, 512, 1024, 2048'
        )
    return v


def get_ppo_field_definitions():
    """
    Returns dictionary of PPO parameter field definitions for Pydantic models.

    Usage:
        class MyRequest(BaseModel):
            # ... other fields ...
            **get_ppo_field_definitions()
    """
    return {
        'learning_rate': (Optional[float], Field(default=None, ge=1e-6, le=1e-2)),
        'batch_size': (Optional[int], Field(default=None, ge=16, le=512)),
        'n_epochs': (Optional[int], Field(default=None, ge=1, le=50)),
        'clip_range': (Optional[float], Field(default=None, ge=0.01, le=0.4))
    }


def add_ppo_flags_to_command(
    cmd: List[str],
    learning_rate: Optional[float] = None,
    batch_size: Optional[int] = None,
    n_epochs: Optional[int] = None,
    clip_range: Optional[float] = None
) -> None:
    """
    Add PPO hyperparameter CLI flags to subprocess command (in-place).

    Args:
        cmd: Command list to extend (modified in-place)
        learning_rate: Optional learning rate override
        batch_size: Optional batch size override
        n_epochs: Optional n_epochs override
        clip_range: Optional clip_range override

    Example:
        cmd = ["python", "train.py"]
        add_ppo_flags_to_command(cmd, learning_rate=0.0001, batch_size=128)
        # cmd is now: ["python", "train.py", "--lr", "0.0001", "--batch-size", "128"]
    """
    if learning_rate is not None:
        cmd.extend(["--lr", str(learning_rate)])
    if batch_size is not None:
        cmd.extend(["--batch-size", str(batch_size)])
    if n_epochs is not None:
        cmd.extend(["--n-epochs", str(n_epochs)])
    if clip_range is not None:
        cmd.extend(["--clip-range", str(clip_range)])
