/**
 * Shared validation logic for PPO hyperparameters
 */
export function validatePPOParameters({
  learningRate,
  batchSize,
  nEpochs,
  clipRange
}) {
  const errors = []

  if (learningRate && (parseFloat(learningRate) < 1e-6 || parseFloat(learningRate) > 1e-2)) {
    errors.push("Learning rate must be between 1e-6 and 1e-2")
  }

  if (batchSize && (parseInt(batchSize) < 16 || parseInt(batchSize) > 512)) {
    errors.push("Batch size must be between 16 and 512")
  }

  if (batchSize && 2048 % parseInt(batchSize) !== 0) {
    errors.push("Batch size must divide 2048 evenly (16, 32, 64, 128, 256, 512, 1024, 2048)")
  }

  if (nEpochs && (parseInt(nEpochs) < 1 || parseInt(nEpochs) > 50)) {
    errors.push("Number of epochs must be between 1 and 50")
  }

  if (clipRange && (parseFloat(clipRange) < 0.01 || parseFloat(clipRange) > 0.4)) {
    errors.push("Clip range must be between 0.01 and 0.4")
  }

  return errors
}

/**
 * Add PPO parameters to request body with type conversion
 */
export function addPPOParametersToBody(body, { learningRate, batchSize, nEpochs, clipRange }) {
  // Only include overrides if provided (not empty string)
  if (learningRate !== undefined && learningRate !== '') {
    body.learning_rate = parseFloat(learningRate)
  }
  if (batchSize !== undefined && batchSize !== '') {
    body.batch_size = parseInt(batchSize)
  }
  if (nEpochs !== undefined && nEpochs !== '') {
    body.n_epochs = parseInt(nEpochs)
  }
  if (clipRange !== undefined && clipRange !== '') {
    body.clip_range = parseFloat(clipRange)
  }
  return body
}
