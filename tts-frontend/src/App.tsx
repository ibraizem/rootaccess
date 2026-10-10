import { useState, useCallback, useRef, useEffect } from 'react'
import { Sparkles, Volume2, AlertCircle, Play, Pause, Trash2, Download, Mic, List, Film, ChevronDown, ChevronUp, Settings2, Wand2, Loader2, Send } from 'lucide-react'
import TextInput from './components/TextInput'
import VoiceSettings, { type SpeakerState } from './components/VoiceSettings'
import AudioPlayer from './components/AudioPlayer'
import Waveform from './components/Waveform'
import History from './components/History'
import SpeakerLibrary from './components/SpeakerLibrary'
import { generateTts, fetchHistory, getAudioFileUrl, generateScript, extractSpeaker, type TtsGenerateResponse } from './services/tts-api'

interface Take {
  id: string
  text: string
  audioUrl: string
  duration: number
  timestamp: number
  rating: number
  filename: string
}

const TONE_PRESETS: Record<string, string> = {
  'Narratif': 'Hkayat nass f Casablanca',
  'Émotionnel': 'Hob w firaq',
  'Énergique': 'Motivation w t9awid',
  'Sérieux': 'Business w karame',
  'Humoristique': 'Moulat comedie',
}

type Tab = 'script' | 'takes' | 'pipeline'

export default function App() {
  const [text, setText] = useState('')
  const [speakerFile, setSpeakerFile] = useState<File | null>(null)
  const [speakerState, setSpeakerState] = useState<SpeakerState>('idle')
  const [speakerId, setSpeakerId] = useState<string | null>(null)
  const [speakerCodesCount, setSpeakerCodesCount] = useState<number>(0)
  const [speakerLibraryRefresh, setSpeakerLibraryRefresh] = useState(0)
  const [temperature, setTemperature] = useState(0.65)
  const [repetitionPenalty, setRepetitionPenalty] = useState(1.1)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [activeTab, setActiveTab] = useState<Tab>('script')
  const [takes, setTakes] = useState<Take[]>([])
  const [directorOpen, setDirectorOpen] = useState(false)
  const [speed, setSpeed] = useState(1.0)
  const [pitch, setPitch] = useState(0)
  const [seed, setSeed] = useState(-1)
  const [pipelineLines, setPipelineLines] = useState<string[]>([''])
  const [pipelineOutputs, setPipelineOutputs] = useState<Record<number, string>>({})
  const [currentPlayingTake, setCurrentPlayingTake] = useState<string | null>(null)
  const audioRef = useRef<HTMLAudioElement>(null)

  // Script generation
  const [scriptSubject, setScriptSubject] = useState('')
  const [generatingScript, setGeneratingScript] = useState(false)
  const [scriptError, setScriptError] = useState<string | null>(null)

  useEffect(() => {
    fetchHistory()
      .then((entries) => {
        const mapped = entries.map((e) => ({
          id: e.id,
          text: e.text,
          date: new Date(e.timestamp).getTime(),
          url: getAudioFileUrl(e.id),
          duration: e.duration_secs,
        }))
        setHistory(mapped)
      })
      .catch(() => {})
  }, [])

  const handleExtract = useCallback(async () => {
    if (!speakerFile) return
    setSpeakerState('extracting')
    setSpeakerId(null)
    setSpeakerCodesCount(0)
    try {
      const result = await extractSpeaker(speakerFile)
      setSpeakerId(result.speaker_id)
      setSpeakerCodesCount(result.codes_count)
      setSpeakerState('ready')
      setSpeakerLibraryRefresh((k) => k + 1)
    } catch (err) {
      setSpeakerState('error')
    }
  }, [speakerFile])

  const handleGenerateScript = useCallback(async () => {
    if (!scriptSubject.trim()) return
    setGeneratingScript(true)
    setScriptError(null)
    try {
      const script = await generateScript(scriptSubject.trim())
      setText(script)
    } catch (err) {
      setScriptError(err instanceof Error ? err.message : 'Erreur SLM')
    } finally {
      setGeneratingScript(false)
    }
  }, [scriptSubject])

  const handleGenerate = useCallback(async () => {
    if (!text.trim()) return
    setLoading(true)
    setError(null)

    try {
      const result = await generateTts(text.trim(), speakerId, { temperature, repetitionPenalty })
      const audioUrlFinal = getAudioFileUrl(result.id)
      setAudioUrl(audioUrlFinal)

      const item: HistoryItem = {
        id: result.id,
        text: result.text,
        date: Date.now(),
        url: audioUrlFinal,
        duration: result.duration_secs,
      }
      setHistory((prev) => [item, ...prev].slice(0, 20))

      setTakes((prev) => [
        {
          id: result.id,
          text: result.text,
          audioUrl: audioUrlFinal,
          duration: result.duration_secs,
          timestamp: Date.now(),
          rating: 0,
          filename: result.filename,
        },
        ...prev,
      ])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setLoading(false)
    }
  }, [text, speakerFile, temperature, repetitionPenalty])

  const clearHistory = () => {
    history.forEach((item) => URL.revokeObjectURL(item.url))
    setHistory([])
  }

  const playFromHistory = (url: string) => {
    setAudioUrl(url)
  }

  const setRating = (takeId: string, rating: number) => {
    setTakes((prev) => prev.map((t) => (t.id === takeId ? { ...t, rating } : t)))
  }

  const addPipelineLine = () => setPipelineLines((prev) => [...prev, ''])
  const updatePipelineLine = (i: number, val: string) => {
    setPipelineLines((prev) => prev.map((l, idx) => (idx === i ? val : l)))
  }
  const removePipelineLine = (i: number) => setPipelineLines((prev) => prev.filter((_, idx) => idx !== i))

  const runPipeline = async () => {
    const texts = pipelineLines.filter((l) => l.trim())
    for (let i = 0; i < texts.length; i++) {
      setPipelineOutputs((prev) => ({ ...prev, [i]: '⏳' }))
      try {
        const result = await generateTts(texts[i], speakerId, { temperature, repetitionPenalty })
        const url = getAudioFileUrl(result.id)
        setPipelineOutputs((prev) => ({ ...prev, [i]: url }))
        setTakes((prev) => [
          { id: result.id, text: texts[i], audioUrl: url, duration: result.duration_secs, timestamp: Date.now(), rating: 0, filename: result.filename },
          ...prev,
        ])
      } catch {
        setPipelineOutputs((prev) => ({ ...prev, [i]: '❌' }))
      }
    }
  }

  return (
    <div className="min-h-screen bg-[#f8f9fa]">
      <audio ref={audioRef} onEnded={() => setCurrentPlayingTake(null)} />
      <div className="max-w-6xl mx-auto px-4 py-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-green-100 border border-green-200">
              <Volume2 size={20} className="text-green-700" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-gray-900">
                SWITCHER · Voice Director
              </h1>
              <p className="text-xs text-gray-500">Production vocale Darija — SLM + TTS</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDirectorOpen(!directorOpen)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs text-gray-600 hover:bg-gray-50 transition shadow-sm"
            >
              <Settings2 size={13} />
              Direction
              {directorOpen ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
            </button>
          </div>
        </div>

        {/* Director Panel */}
        {directorOpen && (
          <div className="mb-3 p-3 rounded-xl bg-white border border-gray-200 shadow-sm">
            <div className="grid grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] text-gray-500 uppercase tracking-wide font-medium">Vitesse</label>
                <input type="range" min="0.5" max="2.0" step="0.1" value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="w-full accent-green-600 h-1" />
                <span className="text-xs text-gray-600">{speed.toFixed(1)}×</span>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] text-gray-500 uppercase tracking-wide font-medium">Pitch</label>
                <input type="range" min="-12" max="12" step="1" value={pitch}
                  onChange={(e) => setPitch(Number(e.target.value))}
                  className="w-full accent-green-600 h-1" />
                <span className="text-xs text-gray-600">{pitch > 0 ? '+' : ''}{pitch}st</span>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] text-gray-500 uppercase tracking-wide font-medium">Temperature</label>
                <input type="range" min="0.1" max="1.0" step="0.05" value={temperature}
                  onChange={(e) => setTemperature(Number(e.target.value))}
                  className="w-full accent-green-600 h-1" />
                <span className="text-xs text-gray-600">{temperature.toFixed(2)}</span>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] text-gray-500 uppercase tracking-wide font-medium">Repetition</label>
                <input type="range" min="1.0" max="2.0" step="0.05" value={repetitionPenalty}
                  onChange={(e) => setRepetitionPenalty(Number(e.target.value))}
                  className="w-full accent-green-600 h-1" />
                <span className="text-xs text-gray-600">{repetitionPenalty.toFixed(2)}</span>
              </div>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-0.5 mb-3 bg-gray-100 rounded-xl p-0.5">
          {([
            ['script', 'Script', Wand2],
            ['takes', 'Takes', List],
            ['pipeline', 'Pipeline', Film],
          ] as const).map(([tab, label, Icon]) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition ${
                activeTab === tab
                  ? 'bg-white text-gray-900 shadow-sm border border-gray-200'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <Icon size={13} />
              {label}
              {tab === 'takes' && takes.length > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded-full bg-green-100 text-green-700 text-[10px] font-bold">
                  {takes.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
          {/* Left column */}
          <div className="lg:col-span-4 space-y-3">
            {activeTab === 'script' && (
              <>
                {/* Script Generator - SLM Connected */}
                <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                      <Wand2 size={13} className="text-green-600" />
                      Script Generator (SLM)
                    </span>
                    <span className="text-[10px] text-gray-400">01</span>
                  </div>

                  <div className="flex gap-2 mb-3">
                    <input
                      value={scriptSubject}
                      onChange={(e) => setScriptSubject(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleGenerateScript()}
                      placeholder="Ex: Hkayet gars kigelleb f souq..."
                      className="flex-1 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-500"
                    />
                    <button
                      onClick={handleGenerateScript}
                      disabled={generatingScript || !scriptSubject.trim()}
                      className="px-4 py-2 rounded-lg bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white text-sm font-semibold transition flex items-center gap-1.5"
                    >
                      {generatingScript ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Send size={14} />
                      )}
                      Générer
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {Object.entries(TONE_PRESETS).map(([tone, preset]) => (
                      <button
                        key={tone}
                        onClick={() => { setScriptSubject(preset) }}
                        className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-gray-100 text-gray-600 border border-gray-200 hover:bg-green-50 hover:text-green-700 hover:border-green-200 transition"
                      >
                        {tone}
                      </button>
                    ))}
                  </div>

                  {scriptError && (
                    <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg p-2 mb-3">
                      <AlertCircle size={14} className="text-red-500 shrink-0 mt-0.5" />
                      <p className="text-xs text-red-600">{scriptError}</p>
                    </div>
                  )}

                  {generatingScript && (
                    <div className="flex items-center gap-2 py-3 text-gray-500">
                      <Loader2 size={14} className="animate-spin" />
                      <span className="text-xs">Le SLM génère le script en Darija...</span>
                    </div>
                  )}
                </div>

                {/* Editor */}
                <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-gray-700">Éditeur</span>
                    <div className="flex items-center gap-3 text-[10px] text-gray-400">
                      <span>{text.split(/\s+/).filter(Boolean).length} mots</span>
                      <span>{text.length} caractères</span>
                    </div>
                  </div>
                  <TextInput value={text} onChange={setText} />
                </div>

                {/* Voice Cloning */}
                <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
                  <VoiceSettings
                    speakerFile={speakerFile}
                    onSpeakerChange={(f) => { setSpeakerFile(f); setSpeakerState('idle'); setSpeakerId(null); setSpeakerCodesCount(0) }}
                    speakerState={speakerState}
                    onSpeakerStateChange={setSpeakerState}
                    onExtract={handleExtract}
                    speakerCodesCount={speakerCodesCount}
                  />
                </div>

                {/* Generate Button */}
                <button
                  onClick={handleGenerate}
                  disabled={loading || !text.trim() || speakerState === 'extracting'}
                  className="w-full py-3 rounded-xl bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white font-bold transition-all flex items-center justify-center gap-2 text-sm shadow-sm"
                >
                  {loading ? (
                    <span className="animate-pulse flex items-center gap-2">
                      <Loader2 size={16} className="animate-spin" />
                      Génération audio...
                    </span>
                  ) : (
                    <>
                      <Sparkles size={16} />
                      {speakerId ? 'Générer la voix' : 'Générer la voix (voix par défaut)'}
                    </>
                  )}
                </button>

                {error && (
                  <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl p-3">
                    <AlertCircle size={16} className="text-red-500 shrink-0 mt-0.5" />
                    <p className="text-xs text-red-600">{error}</p>
                  </div>
                )}

                {/* Player */}
                <AudioPlayer audioUrl={audioUrl} loading={loading} />
                {audioUrl && <Waveform audioUrl={audioUrl} playing={!loading} />}
              </>
            )}

            {activeTab === 'takes' && (
              <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                    <List size={13} className="text-green-600" />
                    Takes
                  </span>
                  <span className="text-[10px] text-gray-400">03</span>
                </div>
                {takes.length === 0 ? (
                  <div className="text-center py-10 text-gray-400">
                    <Mic size={28} className="mx-auto mb-2 opacity-40" />
                    <p className="text-xs">Génère un audio pour commencer</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {takes.map((take, idx) => (
                      <div key={take.id} className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 border border-gray-100 group hover:bg-green-50/50 transition">
                        <button
                          onClick={() => {
                            setAudioUrl(take.audioUrl)
                            setCurrentPlayingTake(take.id)
                          }}
                          className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center hover:bg-green-200 transition shrink-0"
                        >
                          {currentPlayingTake === take.id ? (
                            <Pause size={14} className="text-green-700" />
                          ) : (
                            <Play size={14} className="text-green-700 ml-0.5" />
                          )}
                        </button>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-gray-800 truncate">{take.text}</p>
                          <p className="text-[10px] text-gray-500">
                            {take.duration.toFixed(1)}s · #{takes.length - idx}
                          </p>
                        </div>
                        <div className="flex gap-0.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              onClick={() => setRating(take.id, star)}
                              className={`text-sm ${star <= take.rating ? 'text-amber-500' : 'text-gray-300 hover:text-amber-300'}`}
                            >
                              ★
                            </button>
                          ))}
                        </div>
                        <a href={take.audioUrl} download={take.filename}
                          className="opacity-0 group-hover:opacity-100 transition p-1">
                          <Download size={13} className="text-gray-400 hover:text-gray-700" />
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'pipeline' && (
              <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                    <Film size={13} className="text-green-600" />
                    Pipeline Batch
                  </span>
                  <span className="text-[10px] text-gray-400">04</span>
                </div>
                <p className="text-[11px] text-gray-500 mb-3">
                  Une ligne par génération. Génération séquentielle automatique.
                </p>
                <div className="space-y-2 mb-3">
                  {pipelineLines.map((line, i) => (
                    <div key={i} className="flex gap-2 items-center">
                      <span className="text-[10px] text-gray-400 w-4 text-right font-mono">{i + 1}</span>
                      <input
                        value={line}
                        onChange={(e) => updatePipelineLine(i, e.target.value)}
                        placeholder="Texte à générer..."
                        className="flex-1 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-500"
                      />
                      {pipelineOutputs[i] && (
                        pipelineOutputs[i] === '⏳' ? (
                          <Loader2 size={14} className="text-amber-500 animate-spin shrink-0" />
                        ) : pipelineOutputs[i] === '❌' ? (
                          <AlertCircle size={14} className="text-red-500 shrink-0" />
                        ) : (
                          <button onClick={() => setAudioUrl(pipelineOutputs[i])}
                            className="text-green-600 hover:text-green-700 shrink-0">
                            <Play size={14} />
                          </button>
                        )
                      )}
                      <button onClick={() => removePipelineLine(i)}
                        className="text-gray-300 hover:text-red-400 shrink-0">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button onClick={addPipelineLine}
                    className="px-3 py-2 rounded-lg bg-gray-100 border border-gray-200 text-[11px] text-gray-600 hover:bg-gray-200 transition font-medium">
                    + Ligne
                  </button>
                  <button
                    onClick={runPipeline}
                    disabled={pipelineLines.filter((l) => l.trim()).length === 0}
                    className="flex-1 py-2 rounded-xl bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white font-bold transition-all flex items-center justify-center gap-1.5 text-xs"
                  >
                    <Film size={14} />
                    Lancer ({pipelineLines.filter((l) => l.trim()).length} lignes)
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right column — history */}
          <div className="space-y-3">
            <SpeakerLibrary
              selectedSpeakerId={speakerId}
              onSelect={(id) => {
                setSpeakerId(id)
                if (id) setSpeakerState('ready')
                else setSpeakerState('idle')
              }}
              refreshKey={speakerLibraryRefresh}
            />
            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
              <History items={history} onPlay={playFromHistory} onClear={clearHistory} />
            </div>
          </div>
        </div>

        <p className="text-center text-[10px] text-gray-400 mt-4">
          SWITCHER Voice Director · oul-c · DarijaTTS · WavTokenizer
        </p>
      </div>
    </div>
  )
}

interface HistoryItem {
  id: string
  text: string
  date: number
  url: string
  duration: number
}
