/**
 * Refinement Sets List Page
 *
 * Shows all refinement sets with filtering and multi-select for comparison.
 */

import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { GitCompare } from 'lucide-react'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import EmptyState from '../components/EmptyState'
import SetFilters from '../components/SetFilters'
import SetListTable from '../components/SetListTable'
import { getRefinementSets } from '../api/client'

function RefinementSetsList() {
  const navigate = useNavigate()
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('created_desc')
  const [selectedSetIds, setSelectedSetIds] = useState([])

  const {
    data: refinementSets = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ['refinementSets'],
    queryFn: getRefinementSets,
  })

  const filteredAndSortedSets = useMemo(() => {
    let filtered = refinementSets

    // Filter by status
    if (statusFilter !== 'all') {
      filtered = filtered.filter((s) => s.status === statusFilter)
    }

    // Sort
    const sorted = [...filtered]
    switch (sortBy) {
      case 'created_desc':
        sorted.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        break
      case 'created_asc':
        sorted.sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
        break
      case 'success_desc':
        sorted.sort((a, b) => {
          const aRate = a.statistics?.median_success_rate ?? 0
          const bRate = b.statistics?.median_success_rate ?? 0
          return bRate - aRate
        })
        break
      case 'success_asc':
        sorted.sort((a, b) => {
          const aRate = a.statistics?.median_success_rate ?? 0
          const bRate = b.statistics?.median_success_rate ?? 0
          return aRate - bRate
        })
        break
      default:
        break
    }

    return sorted
  }, [refinementSets, statusFilter, sortBy])

  const handleSetClick = (setId) => {
    navigate(`/refinement-sets/${setId}`)
  }

  const handleToggleSelect = (setId, e) => {
    e.stopPropagation()
    setSelectedSetIds((prev) =>
      prev.includes(setId)
        ? prev.filter((id) => id !== setId)
        : [...prev, setId]
    )
  }

  const handleCompareSelected = () => {
    if (selectedSetIds.length >= 1) {
      const params = new URLSearchParams({ ids: selectedSetIds.join(',') })
      navigate(`/refinement-sets/compare?${params}`)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (error) {
    return (
      <EmptyState
        title="Failed to load refinement sets"
        description={error.message}
      />
    )
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">Refinement Sets</h1>
          <p className="text-text-secondary mt-1">
            {refinementSets.length} total refinement sets
          </p>
        </div>
        {selectedSetIds.length >= 1 && (
          <Button
            onClick={handleCompareSelected}
            icon={GitCompare}
          >
            Compare {selectedSetIds.length} Set{selectedSetIds.length > 1 ? 's' : ''}
          </Button>
        )}
      </div>

      {/* Filters */}
      <SetFilters
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        sortBy={sortBy}
        onSortChange={setSortBy}
        totalCount={refinementSets.length}
        filteredCount={filteredAndSortedSets.length}
      />

      {/* Refinement Sets Table */}
      <SetListTable
        sets={filteredAndSortedSets}
        type="refinement"
        selectedIds={selectedSetIds}
        onToggleSelect={handleToggleSelect}
        onToggleSelectAll={(e) => {
          if (e.target.checked) {
            setSelectedSetIds(filteredAndSortedSets.map((s) => s.set_id))
          } else {
            setSelectedSetIds([])
          }
        }}
        onSetClick={handleSetClick}
        isAllSelected={selectedSetIds.length === filteredAndSortedSets.length && filteredAndSortedSets.length > 0}
        emptyMessage="No refinement sets found"
        emptyDescription={statusFilter !== 'all'
          ? "Try changing the status filter."
          : "No refinement sets yet. Create a refinement set to refine high-performing experiments."}
      />
    </div>
  )
}

export default RefinementSetsList
