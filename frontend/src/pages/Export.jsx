/**
 * Export Page
 *
 * Export models to ONNX and deploy to game folder.
 */

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Download, Upload } from 'lucide-react'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import ModelPathVisualizer from '../components/ModelPathVisualizer'
import { useExperiment } from '../context/ExperimentContext'
import {
  getExperiments,
  exportOnnx,
  deployOnnx,
  getOnnxStatus,
} from '../api/client'

function Export() {
  const { selectedExperimentId, selectExperiment } = useExperiment()
  const queryClient = useQueryClient()
  const [exportOutput, setExportOutput] = useState('')

  // Fetch experiments
  const { data: experiments = [] } = useQuery({
    queryKey: ['experiments'],
    queryFn: getExperiments,
  })

  // ONNX status
  const { data: onnxStatus, refetch: refetchOnnxStatus } = useQuery({
    queryKey: ['onnxStatus'],
    queryFn: getOnnxStatus,
    refetchInterval: (data) => data?.status === 'running' ? 2000 : false,
  })

  // Export mutation
  const exportMutation = useMutation({
    mutationFn: () => exportOnnx(selectedExperimentId),
    onSuccess: (data) => {
      setExportOutput(`Export started. Output: ${data.output_path}`)
      refetchOnnxStatus()
    },
    onError: (error) => {
      setExportOutput(`Export failed: ${error.message}`)
    },
  })

  // Deploy mutation
  const deployMutation = useMutation({
    mutationFn: () => deployOnnx(selectedExperimentId),
    onSuccess: (data) => {
      setExportOutput(`Deployed to: ${data.target}`)
    },
    onError: (error) => {
      setExportOutput(`Deploy failed: ${error.message}`)
    },
  })

  const selectedExp = experiments.find(e => String(e.id) === selectedExperimentId)
  const isExporting = onnxStatus?.status === 'running'

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Export & Deploy</h1>
        <p className="text-text-secondary mt-1">
          Export models to ONNX format and deploy to game
        </p>
      </div>

      <div className="space-y-6">
        {/* ONNX Export Card */}
        <Card title="ONNX Export & Deploy">
          <div className="space-y-4">
            {/* Experiment Selection */}
            <div>
              <label className="block text-sm text-text-secondary mb-2">
                Select Experiment to Export
              </label>
              <select
                value={selectedExperimentId}
                onChange={(e) => selectExperiment(e.target.value)}
                disabled={isExporting}
                className="w-full bg-surface-light text-text-primary rounded-lg px-4 py-2 focus-ring"
              >
                <option value="">Choose an experiment...</option>
                {experiments
                  .sort((a, b) => (b.results?.success_rate || 0) - (a.results?.success_rate || 0))
                  .map((exp) => (
                    <option key={exp.id} value={exp.id}>
                      ID: {exp.id} | {((exp.results?.success_rate || 0) * 100).toFixed(1)}% | Reward: {(exp.results?.avg_reward || 0).toFixed(2)}
                    </option>
                  ))}
              </select>
            </div>

            {/* Model Path Display */}
            {selectedExp && (
              <ModelPathVisualizer
                path={selectedExp.model_path}
                variant="card"
                label="Model Path"
              />
            )}

            {/* Action Buttons */}
            <div className="flex gap-3 pt-4">
              <Button
                onClick={() => exportMutation.mutate()}
                disabled={!selectedExperimentId || isExporting}
                loading={exportMutation.isPending || isExporting}
              >
                <Download className="w-4 h-4" />
                Export ONNX
              </Button>
              <Button
                variant="success"
                onClick={() => deployMutation.mutate()}
                disabled={!selectedExperimentId || isExporting}
                loading={deployMutation.isPending}
              >
                <Upload className="w-4 h-4" />
                Deploy to Game
              </Button>
            </div>

            {/* Status */}
            {isExporting && (
              <div className="flex items-center gap-3 p-4 bg-primary/10 rounded-lg">
                <LoadingSpinner size="sm" />
                <span>Exporting ONNX model...</span>
              </div>
            )}

            {/* Output */}
            {exportOutput && (
              <div className="p-4 bg-surface-light rounded-lg">
                <p className="text-sm font-mono">{exportOutput}</p>
              </div>
            )}
          </div>
        </Card>

        {/* Deployment Info Card */}
        <Card title="Deployment Info">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-semibold mb-2">Export Location</h3>
              <p className="text-text-secondary text-sm mb-2">
                ONNX models are exported next to the original model file.
              </p>
              <div className="bg-surface-light rounded-lg px-4 py-2 font-mono text-sm">
                [model_dir]/model.onnx
              </div>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Game Deployment</h3>
              <p className="text-text-secondary text-sm mb-2">
                Deploying copies the ONNX model to the game's models folder.
              </p>
              <div className="bg-surface-light rounded-lg px-4 py-2 font-mono text-sm">
                RLTraining/models/vehicle_model.onnx
              </div>
            </div>
          </div>

          {/* Quick workflow */}
          <div className="mt-6 pt-6 border-t border-surface-light">
            <h3 className="font-semibold mb-3">Quick Workflow</h3>
            <ol className="list-decimal list-inside text-sm text-text-secondary space-y-2">
              <li>Select an experiment with good success rate</li>
              <li>Click <span className="text-text-primary">"Export ONNX"</span> to convert to ONNX format</li>
              <li>Click <span className="text-text-primary">"Deploy to Game"</span> to copy to the game folder</li>
              <li>Restart or reload the game to use the new model</li>
            </ol>
          </div>
        </Card>
      </div>
    </div>
  )
}

export default Export
