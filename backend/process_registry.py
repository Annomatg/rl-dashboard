"""
Process Registry
================

Centralized registry for all process slots and their configurations.
This eliminates the need to manually maintain dictionaries in multiple locations.

Every time you add a new process type, update PROCESS_SLOTS here and optionally
add default run_params in DEFAULT_RUN_PARAMS. All reset code will automatically
pick up the changes.
"""


class ProcessRegistry:
    """Centralized registry for all process slots and their configurations."""

    # Define all process types in one place
    PROCESS_SLOTS = [
        "test",
        "export",
        "tensorboard",
        "refinement",
        "training",
        "batch_experiments",
        "batch_experiment_sets",
        "refinement_sets",
        "top_refinement_sets"
    ]

    # Default run parameters for each process type
    # Used for progress tracking and process management
    DEFAULT_RUN_PARAMS = {
        "test": {"episodes": 100},
        "refinement": {"timesteps": 1000000},
        "training": {"timesteps": 200000},
        "batch": {"experiments": 10},
        "batch_experiment_sets": {"num_sets": 10, "seeds_count": 8},
        "refinement_sets": {
            "parent_experiment_id": None,
            "resume_set_id": None,
            "seeds_count": 8
        },
        "top_refinement_sets": {
            "top_n": 5,
            "seeds_count": 8,
            "source": "experiments"
        }
    }

    @classmethod
    def create_running_processes_dict(cls) -> dict:
        """
        Create a fresh running_processes dictionary with all slots.

        Returns:
            dict: Dictionary mapping process names to None (no process running)
        """
        return {slot: None for slot in cls.PROCESS_SLOTS}

    @classmethod
    def create_log_file_handles_dict(cls) -> dict:
        """
        Create a fresh log_file_handles dictionary with all slots.

        Returns:
            dict: Dictionary mapping process names to None (no log file open)
        """
        return {slot: None for slot in cls.PROCESS_SLOTS}

    @classmethod
    def create_run_params_dict(cls) -> dict:
        """
        Create a fresh run_params dictionary with default values.

        Returns:
            dict: Dictionary mapping parameter names to their default values
        """
        return cls.DEFAULT_RUN_PARAMS.copy()

    @classmethod
    def reset_all_processes(
        cls,
        running_processes: dict,
        log_file_handles: dict
    ) -> None:
        """
        Reset all process slots to None, closing any open file handles.

        This is the safe way to reset process state between tests or on shutdown.
        It ensures that log file handles are properly closed before resetting.

        Args:
            running_processes: The running_processes dictionary to reset
            log_file_handles: The log_file_handles dictionary to reset
        """
        # Close any open log file handles
        for key in log_file_handles:
            if log_file_handles[key]:
                try:
                    log_file_handles[key].close()
                except Exception:
                    pass  # Ignore errors during cleanup

        # Reset dictionaries to fresh state
        running_processes.clear()
        running_processes.update(cls.create_running_processes_dict())

        log_file_handles.clear()
        log_file_handles.update(cls.create_log_file_handles_dict())
