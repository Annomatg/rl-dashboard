import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Experiments from './pages/Experiments'
import ExperimentSets from './pages/ExperimentSets'
import ExperimentSetDetail from './pages/ExperimentSetDetail'
import ExperimentSetComparison from './pages/ExperimentSetComparison'
import Refinement from './pages/Refinement'
import RefinementSets from './pages/RefinementSets'
import RefinementSetsList from './pages/RefinementSetsList'
import RefinementSetDetail from './pages/RefinementSetDetail'
import RefinementSetsComparison from './pages/RefinementSetsComparison'
import TopRefinementSets from './pages/TopRefinementSets'
import NewTraining from './pages/NewTraining'
import BatchExperiments from './pages/BatchExperiments'
import BatchExperimentSets from './pages/BatchExperimentSets'
import TestRunner from './pages/TestRunner'
import ImageGallery from './pages/ImageGallery'
import Export from './pages/Export'
import NotFound from './pages/NotFound'
import { ExperimentProvider } from './context/ExperimentContext'

function App() {
  return (
    <ExperimentProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/experiments" element={<Experiments />} />
          <Route path="/experiment-sets" element={<ExperimentSets />} />
          <Route path="/experiment-sets/:setId" element={<ExperimentSetDetail />} />
          <Route path="/experiment-sets/compare" element={<ExperimentSetComparison />} />
          <Route path="/refinement" element={<Refinement />} />
          <Route path="/refinement-sets" element={<RefinementSetsList />} />
          <Route path="/refinement-sets/:setId" element={<RefinementSetDetail />} />
          <Route path="/refinement-sets/compare" element={<RefinementSetsComparison />} />
          <Route path="/refinement-sets/create" element={<RefinementSets />} />
          <Route path="/top-refinement-sets" element={<TopRefinementSets />} />
          <Route path="/new-training" element={<NewTraining />} />
          <Route path="/batch-experiments" element={<BatchExperiments />} />
          <Route path="/batch-experiment-sets" element={<BatchExperimentSets />} />
          <Route path="/test-runner" element={<TestRunner />} />
          <Route path="/images" element={<ImageGallery />} />
          <Route path="/export" element={<Export />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Layout>
    </ExperimentProvider>
  )
}

export default App
