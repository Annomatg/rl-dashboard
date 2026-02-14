/**
 * API Client for Protocar RL Frontend
 *
 * Provides functions to interact with the FastAPI backend.
 */

import { addPPOParametersToBody } from '../utils/ppoValidation'

const API_BASE = '/api'

/**
 * Generic fetch wrapper with error handling
 */
async function fetchApi(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`

  try {
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: 'An error occurred' }))
      throw new Error(error.detail || `HTTP error ${response.status}`)
    }

    // Handle empty responses
    const text = await response.text()
    return text ? JSON.parse(text) : null
  } catch (error) {
    if (error instanceof TypeError && error.message === 'Failed to fetch') {
      throw new Error('Unable to connect to server. Please ensure the backend is running.')
    }
    throw error
  }
}

// ================== Experiments API ==================

export async function getExperiments() {
  return fetchApi('/experiments')
}

export async function getBestExperiment() {
  return fetchApi('/experiments/best')
}

export async function getExperiment(id) {
  return fetchApi(`/experiments/${id}`)
}

export async function resetExperiments(note = 'Experiments reset via web UI') {
  return fetchApi('/experiments/reset', {
    method: 'POST',
    body: JSON.stringify({ note }),
  })
}

// ================== Experiment Sets API ==================

export async function getExperimentSets() {
  return fetchApi('/experiment-sets')
}

export async function getExperimentSet(setId) {
  return fetchApi(`/experiment-sets/${setId}`)
}

export async function getExperimentSetExperiments(setId) {
  return fetchApi(`/experiment-sets/${setId}/experiments`)
}

export async function compareExperimentSets(setIds) {
  const idsParam = setIds.join(',')
  return fetchApi(`/experiment-sets/compare?ids=${idsParam}`)
}

// ================== Test API ==================

export async function runTest({ experimentId, episodes = 100, render = false, scenarioLevel = 2 }) {
  return fetchApi('/test/run', {
    method: 'POST',
    body: JSON.stringify({
      experiment_id: experimentId,
      episodes,
      render,
      scenario_level: scenarioLevel,
    }),
  })
}

export async function getTestStatus() {
  return fetchApi('/test/status')
}

export async function getTestResults() {
  return fetchApi('/test/results')
}

export async function cancelTest() {
  return fetchApi('/test/cancel', { method: 'POST' })
}

export async function getTestLogs(tail = 1000) {
  const params = new URLSearchParams({ tail: tail.toString() })
  return fetchApi(`/test/logs?${params}`)
}

// ================== ONNX Export API ==================

export async function exportOnnx(experimentId) {
  return fetchApi('/onnx/export', {
    method: 'POST',
    body: JSON.stringify({ experiment_id: experimentId }),
  })
}

export async function deployOnnx(experimentId) {
  return fetchApi('/onnx/deploy', {
    method: 'POST',
    body: JSON.stringify({ experiment_id: experimentId }),
  })
}

export async function getOnnxStatus() {
  return fetchApi('/onnx/status')
}

// ================== TensorBoard API ==================

export async function launchTensorBoard() {
  return fetchApi('/tensorboard/launch', { method: 'POST' })
}

export async function stopTensorBoard() {
  return fetchApi('/tensorboard/stop', { method: 'POST' })
}

export async function getTensorBoardStatus() {
  return fetchApi('/tensorboard/status')
}

// ================== Images API ==================

export async function getImages() {
  return fetchApi('/images')
}

export function getImageUrl(filename) {
  return `${API_BASE}/images/${filename}`
}

// ================== Training/Refinement API ==================

export async function startRefinement({
  experimentId,
  trainSteps = 20000,
  testEpisodes = 200,
  learningRate,
  batchSize,
  nEpochs,
  clipRange
}) {
  const body = {
    experiment_id: String(experimentId),
    train_steps: trainSteps,
    test_episodes: testEpisodes
  }

  // Add PPO parameters using shared utility
  addPPOParametersToBody(body, { learningRate, batchSize, nEpochs, clipRange })

  return fetchApi('/training/refine', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function getRefinementStatus() {
  return fetchApi('/training/refine/status')
}

export async function cancelRefinement() {
  return fetchApi('/training/refine/cancel', { method: 'POST' })
}

export async function getRefinementLogs(tail = 1000) {
  const params = new URLSearchParams({ tail: tail.toString() })
  return fetchApi(`/training/refine/logs?${params}`)
}

// ================== New Training API ==================

export async function getTrainingConfigs() {
  return fetchApi('/training/configs')
}

export async function startNewTraining(config) {
  return fetchApi('/training/new', {
    method: 'POST',
    body: JSON.stringify(config),
  })
}

export async function getNewTrainingStatus() {
  return fetchApi('/training/new/status')
}

export async function cancelNewTraining() {
  return fetchApi('/training/new/cancel', { method: 'POST' })
}

export async function getNewTrainingLogs(tail = 1000) {
  const params = new URLSearchParams({ tail: tail.toString() })
  return fetchApi(`/training/new/logs?${params}`)
}

// ================== Batch Experiments API ==================

export async function startBatchExperiments(config) {
  return fetchApi('/experiments/batch', { method: 'POST', body: JSON.stringify(config) })
}

export async function getBatchExperimentsStatus() {
  return fetchApi('/experiments/batch/status')
}

export async function cancelBatchExperiments() {
  return fetchApi('/experiments/batch/cancel', { method: 'POST' })
}

export async function getBatchExperimentsLogs(tail = 1000) {
  const params = new URLSearchParams({ tail: tail.toString() })
  return fetchApi(`/experiments/batch/logs?${params}`)
}

// ================== Batch Experiment Sets API ==================

export async function startBatchExperimentSets({
  num_sets,
  train_steps,
  test_episodes,
  seeds,
  name_prefix,
  resume,
  scenario_level
}) {
  return fetchApi('/experiment-sets/batch', {
    method: 'POST',
    body: JSON.stringify({
      num_sets,
      train_steps,
      test_episodes,
      seeds,
      name_prefix,
      resume,
      scenario_level
    })
  })
}

export async function getBatchExperimentSetsStatus() {
  return fetchApi('/experiment-sets/batch/status')
}

export async function cancelBatchExperimentSets() {
  return fetchApi('/experiment-sets/batch/cancel', { method: 'POST' })
}

export async function getBatchExperimentSetsLogs(tail = 1000) {
  const params = new URLSearchParams({ tail: tail.toString() })
  return fetchApi(`/experiment-sets/batch/logs?${params}`)
}

// ================== Refinement Sets API ==================

export async function getRefinementSets() {
  return fetchApi('/refinement-sets')
}

export async function getRefinementSet(setId) {
  return fetchApi(`/refinement-sets/${setId}`)
}

export async function getRefinementSetExperiments(setId) {
  return fetchApi(`/refinement-sets/${setId}/experiments`)
}

export async function compareRefinementSets(setIds) {
  const idsParam = setIds.join(',')
  return fetchApi(`/refinement-sets/compare?ids=${idsParam}`)
}

export async function startBatchRefinementSets({
  parent_experiment_id,
  resume_set_id,
  train_steps,
  test_episodes,
  seeds,
  learningRate,
  batchSize,
  nEpochs,
  clipRange,
  scenario_level
}) {
  const body = {
    parent_experiment_id,
    resume_set_id,
    train_steps,
    test_episodes,
    seeds,
    scenario_level
  }

  // Add PPO parameters using shared utility
  addPPOParametersToBody(body, { learningRate, batchSize, nEpochs, clipRange })

  return fetchApi('/refinement-sets/batch', {
    method: 'POST',
    body: JSON.stringify(body)
  })
}

export async function getBatchRefinementSetsStatus() {
  return fetchApi('/refinement-sets/batch/status')
}

export async function cancelBatchRefinementSets() {
  return fetchApi('/refinement-sets/batch/cancel', { method: 'POST' })
}

export async function getBatchRefinementSetsLogs(tail = 1000) {
  const params = new URLSearchParams({ tail: tail.toString() })
  return fetchApi(`/refinement-sets/batch/logs?${params}`)
}

// ================== Top Refinement Sets API ==================

export async function startTopRefinementSets({
  top_n,
  train_steps,
  test_episodes,
  source,
  sort_by,
  seeds,
  resume,
  learningRate,
  batchSize,
  nEpochs,
  clipRange,
  scenario_level
}) {
  const body = {
    top_n,
    train_steps,
    test_episodes,
    source,
    sort_by,
    seeds,
    resume,
    scenario_level
  }

  // Add PPO parameters using shared utility
  addPPOParametersToBody(body, { learningRate, batchSize, nEpochs, clipRange })

  return fetchApi('/top-refinement-sets/start', {
    method: 'POST',
    body: JSON.stringify(body)
  })
}

export async function getTopRefinementSetsStatus() {
  return fetchApi('/top-refinement-sets/status')
}

export async function cancelTopRefinementSets() {
  return fetchApi('/top-refinement-sets/cancel', { method: 'POST' })
}

export async function getTopRefinementSetsLogs(tail = 1000) {
  const params = new URLSearchParams({ tail: tail.toString() })
  return fetchApi(`/top-refinement-sets/logs?${params}`)
}

// ================== Explorer API ==================

export async function openInExplorer(path, selectFile = true) {
  return fetchApi('/explorer/open', {
    method: 'POST',
    body: JSON.stringify({
      path,
      select_file: selectFile,
    }),
  })
}
