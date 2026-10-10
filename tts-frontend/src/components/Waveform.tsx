import { useEffect, useRef } from 'react'

interface WaveformProps {
  audioUrl: string | null
  playing: boolean
}

export default function Waveform({ audioUrl, playing }: WaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null)
  const animRef = useRef<number>(0)

  useEffect(() => {
    if (!audioUrl || !canvasRef.current) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const audio = new Audio(audioUrl)
    audio.crossOrigin = 'anonymous'

    const actx = new AudioContext()
    audioContextRef.current = actx

    const analyser = actx.createAnalyser()
    analyser.fftSize = 256
    analyserRef.current = analyser

    const source = actx.createMediaElementSource(audio)
    source.connect(analyser)
    analyser.connect(actx.destination)
    sourceNodeRef.current = source

    const bufLen = analyser.frequencyBinCount
    const dataArray = new Uint8Array(bufLen)

    const draw = () => {
      animRef.current = requestAnimationFrame(draw)
      analyser.getByteFrequencyData(dataArray)

      const w = canvas.width
      const h = canvas.height
      ctx.clearRect(0, 0, w, h)

      const barCount = 64
      const barWidth = w / barCount - 1
      const step = Math.floor(bufLen / barCount)

      for (let i = 0; i < barCount; i++) {
        const val = dataArray[i * step] / 255
        const barH = val * h * 0.9
        const x = i * (barWidth + 1)
        const y = (h - barH) / 2

        const grad = ctx.createLinearGradient(0, y, 0, y + barH)
        grad.addColorStop(0, 'rgba(22,163,74,0.8)')
        grad.addColorStop(1, 'rgba(22,163,74,0.3)')
        ctx.fillStyle = grad
        ctx.fillRect(x, y, barWidth, barH)
      }
    }

    draw()

    return () => {
      cancelAnimationFrame(animRef.current)
      audio.pause()
      audio.src = ''
      actx.close()
    }
  }, [audioUrl])

  return (
    <div className="rounded-xl overflow-hidden bg-white border border-gray-200 p-2 shadow-sm">
      <canvas
        ref={canvasRef}
        width={640}
        height={80}
        className="w-full h-16"
      />
    </div>
  )
}
