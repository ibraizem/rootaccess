import { useRef, useEffect, useState } from 'react'
import { Play, Pause, Download, Loader2 } from 'lucide-react'

interface AudioPlayerProps {
  audioUrl: string | null
  loading: boolean
}

export default function AudioPlayer({ audioUrl, loading }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    if (audioUrl) {
      setPlaying(false)
      setProgress(0)
    }
  }, [audioUrl])

  const togglePlay = () => {
    if (!audioRef.current) return
    if (playing) {
      audioRef.current.pause()
      setPlaying(false)
    } else {
      audioRef.current.play()
      setPlaying(true)
    }
  }

  const handleDownload = () => {
    if (!audioUrl) return
    const a = document.createElement('a')
    a.href = audioUrl
    a.download = `darija-tts-${Date.now()}.wav`
    a.click()
  }

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60)
    const sec = Math.floor(s % 60)
    return `${m}:${sec.toString().padStart(2, '0')}`
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-6 text-gray-500 bg-white border border-gray-200 rounded-xl shadow-sm">
        <Loader2 size={18} className="animate-spin" />
        <span className="text-xs font-medium">Génération en cours...</span>
      </div>
    )
  }

  if (!audioUrl) {
    return (
      <div className="text-center py-6 text-gray-400 bg-white border border-gray-200 rounded-xl shadow-sm">
        <Play size={20} className="mx-auto mb-1.5 opacity-30" />
        <p className="text-xs">Génère un audio pour voir le lecteur</p>
      </div>
    )
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-3 shadow-sm">
      <audio
        ref={audioRef}
        src={audioUrl}
        onTimeUpdate={() => {
          if (audioRef.current) {
            setProgress(audioRef.current.currentTime)
          }
        }}
        onLoadedMetadata={() => {
          if (audioRef.current) setDuration(audioRef.current.duration)
        }}
        onEnded={() => setPlaying(false)}
      />

      <div className="flex items-center gap-3">
        <button
          onClick={togglePlay}
          className="w-9 h-9 rounded-full bg-green-600 hover:bg-green-700 flex items-center justify-center transition shrink-0"
        >
          {playing ? <Pause size={16} className="text-white" /> : <Play size={16} className="text-white ml-0.5" />}
        </button>

        <div className="flex-1">
          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-green-500 rounded-full transition-all duration-200"
              style={{ width: duration > 0 ? `${(progress / duration) * 100}%` : '0%' }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-gray-400 mt-0.5">
            <span>{formatTime(progress)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        <button
          onClick={handleDownload}
          className="p-1.5 rounded-md hover:bg-gray-100 transition shrink-0"
          title="Télécharger"
        >
          <Download size={14} className="text-gray-400" />
        </button>
      </div>
    </div>
  )
}
