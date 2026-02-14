/**
 * Image Gallery Page
 *
 * View and navigate debug episode images.
 */

import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { X, ChevronLeft, ChevronRight, ZoomIn, CheckCircle, XCircle } from 'lucide-react'
import Card from '../components/Card'
import Button from '../components/Button'
import LoadingSpinner from '../components/LoadingSpinner'
import EmptyState from '../components/EmptyState'
import { getImages, getTestResults, getImageUrl } from '../api/client'

function ImageModal({ images, currentIndex, onClose, onPrev, onNext, episodeData }) {
  const image = images[currentIndex]
  if (!image) return null

  // Get episode data for the current image
  const episodeNum = parseInt(image.filename.replace('debug_episode', '').replace('.png', ''))
  const episode = episodeData?.find(ep => ep.episode === episodeNum)

  // Keyboard navigation
  const handleKeyDown = (e) => {
    if (e.key === 'ArrowLeft') onPrev()
    else if (e.key === 'ArrowRight') onNext()
    else if (e.key === 'Escape') onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90"
      onKeyDown={handleKeyDown}
      tabIndex={0}
      autoFocus
    >
      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute top-4 right-4 p-2 hover:bg-white/10 rounded-lg z-10"
      >
        <X className="w-6 h-6" />
      </button>

      {/* Navigation buttons */}
      <button
        onClick={onPrev}
        disabled={currentIndex === 0}
        className="absolute left-4 p-3 hover:bg-white/10 rounded-full disabled:opacity-30"
      >
        <ChevronLeft className="w-8 h-8" />
      </button>
      <button
        onClick={onNext}
        disabled={currentIndex === images.length - 1}
        className="absolute right-4 p-3 hover:bg-white/10 rounded-full disabled:opacity-30"
      >
        <ChevronRight className="w-8 h-8" />
      </button>

      {/* Image and metadata */}
      <div className="max-w-6xl mx-auto px-16">
        <img
          src={getImageUrl(image.filename)}
          alt={`Debug episode ${episodeNum}`}
          className="max-h-[80vh] w-auto mx-auto"
        />

        {/* Metadata bar */}
        <div className="mt-4 flex items-center justify-center gap-6 text-sm">
          <span className="font-mono">Episode {episodeNum}</span>
          {episode && (
            <>
              <span className={episode.success ? 'text-success' : 'text-error'}>
                {episode.success ? 'Success' : 'Failure'}
              </span>
              <span>
                <span className="text-text-secondary">Reward: </span>
                <span className="font-mono">{(episode.reward || 0).toFixed(2)}</span>
              </span>
              <span>
                <span className="text-text-secondary">Steps: </span>
                <span className="font-mono">{episode.length || 0}</span>
              </span>
              <span>
                <span className="text-text-secondary">Final Distance: </span>
                <span className="font-mono">{(episode.final_distance || 0).toFixed(2)}</span>
              </span>
            </>
          )}
          <span className="text-text-secondary">
            {currentIndex + 1} / {images.length}
          </span>
        </div>
      </div>
    </div>
  )
}

function ImageGallery() {
  const [selectedIndex, setSelectedIndex] = useState(null)
  const [filter, setFilter] = useState('all')

  // Fetch images
  const {
    data: images = [],
    isLoading: imagesLoading,
    error: imagesError,
  } = useQuery({
    queryKey: ['images'],
    queryFn: getImages,
  })

  // Fetch test results for episode data
  const { data: testResults } = useQuery({
    queryKey: ['testResults'],
    queryFn: getTestResults,
  })

  // Create episode lookup
  const episodeData = testResults?.episodes || []

  // Filter images based on success/failure
  const filteredImages = useMemo(() => {
    if (filter === 'all') return images

    return images.filter((img) => {
      const episodeNum = parseInt(img.filename.replace('debug_episode', '').replace('.png', ''))
      const episode = episodeData.find(ep => ep.episode === episodeNum)
      if (!episode) return filter === 'all'
      return filter === 'success' ? episode.success : !episode.success
    })
  }, [images, filter, episodeData])

  // Get episode info for an image
  const getEpisodeInfo = (filename) => {
    const episodeNum = parseInt(filename.replace('debug_episode', '').replace('.png', ''))
    return episodeData.find(ep => ep.episode === episodeNum)
  }

  const handlePrevImage = () => {
    setSelectedIndex((i) => Math.max(0, i - 1))
  }

  const handleNextImage = () => {
    setSelectedIndex((i) => Math.min(filteredImages.length - 1, i + 1))
  }

  if (imagesLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (imagesError) {
    return (
      <EmptyState
        title="Failed to load images"
        description={imagesError.message}
      />
    )
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">Debug Image Gallery</h1>
          <p className="text-text-secondary mt-1">
            {images.length} debug images available
          </p>
        </div>
      </div>

      {images.length === 0 ? (
        <EmptyState
          title="No debug images"
          description="Run a test with 'Generate debug images' enabled to create debug images."
        />
      ) : (
        <>
          {/* Filter */}
          <Card className="mb-6">
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={filter === 'all' ? 'primary' : 'secondary'}
                onClick={() => setFilter('all')}
              >
                All ({images.length})
              </Button>
              <Button
                size="sm"
                variant={filter === 'success' ? 'success' : 'secondary'}
                onClick={() => setFilter('success')}
              >
                <CheckCircle className="w-3 h-3" />
                Success
              </Button>
              <Button
                size="sm"
                variant={filter === 'failure' ? 'danger' : 'secondary'}
                onClick={() => setFilter('failure')}
              >
                <XCircle className="w-3 h-3" />
                Failure
              </Button>
            </div>
            <p className="mt-3 text-sm text-text-secondary">
              Showing {filteredImages.length} images
            </p>
          </Card>

          {/* Image Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {filteredImages.map((img, index) => {
              const episode = getEpisodeInfo(img.filename)
              const episodeNum = parseInt(img.filename.replace('debug_episode', '').replace('.png', ''))

              return (
                <div
                  key={img.filename}
                  className="relative group cursor-pointer bg-surface rounded-lg overflow-hidden"
                  onClick={() => setSelectedIndex(index)}
                >
                  <img
                    src={getImageUrl(img.filename)}
                    alt={`Debug episode ${episodeNum}`}
                    className="w-full h-48 object-cover"
                    loading="lazy"
                  />
                  {/* Overlay */}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <ZoomIn className="w-8 h-8" />
                  </div>
                  {/* Episode info */}
                  <div className="absolute bottom-0 left-0 right-0 bg-black/70 px-3 py-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-mono">Ep {episodeNum}</span>
                      {episode && (
                        <span className={episode.success ? 'text-success' : 'text-error'}>
                          {episode.success ? (
                            <CheckCircle className="w-4 h-4" />
                          ) : (
                            <XCircle className="w-4 h-4" />
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      {/* Modal */}
      {selectedIndex !== null && (
        <ImageModal
          images={filteredImages}
          currentIndex={selectedIndex}
          onClose={() => setSelectedIndex(null)}
          onPrev={handlePrevImage}
          onNext={handleNextImage}
          episodeData={episodeData}
        />
      )}
    </div>
  )
}

export default ImageGallery
