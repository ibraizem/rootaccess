import { useRef, useState } from 'react'
import { Mic, Upload, X, Loader2, CheckCircle2, AlertCircle } from 'lucide-react'

export type SpeakerState = 'idle' | 'extracting' | 'ready' | 'error'

interface VoiceSettingsProps {
  speakerFile: File | null
  onSpeakerChange: (file: File | null) => void
  speakerState: SpeakerState
  onSpeakerStateChange: (s: SpeakerState) => void
  onExtract: () => void
  speakerCodesCount: number
}

export default function VoiceSettings({ speakerFile, onSpeakerChange, speakerState, onSpeakerStateChange, onExtract, speakerCodesCount }: VoiceSettingsProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)

  const handleFile = (file: File | undefined) => {
    if (file && (file.type === 'audio/wav' || file.type === 'audio/mpeg' || file.type === 'audio/mp4' || file.name.endsWith('.wav') || file.name.endsWith('.mp3'))) {
      onSpeakerChange(file)
      onSpeakerStateChange('idle')
    }
  }

  const removeFile = () => {
    onSpeakerChange(null)
    onSpeakerStateChange('idle')
  }

  return (
    <div className="space-y-2">
      <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
        <Mic size={13} className="text-green-600" />
        Voix de référence (voice cloning)
      </label>

      {speakerFile ? (
        <div className="space-y-2">
          <div className={`flex items-center justify-between rounded-lg px-3 py-2 border ${
            speakerState === 'ready' ? 'bg-green-50 border-green-200' :
            speakerState === 'extracting' ? 'bg-amber-50 border-amber-200' :
            speakerState === 'error' ? 'bg-red-50 border-red-200' :
            'bg-gray-50 border-gray-200'
          }`}>
            <div className="flex items-center gap-2">
              <div className={`w-7 h-7 rounded-md flex items-center justify-center ${
                speakerState === 'ready' ? 'bg-green-100' :
                speakerState === 'extracting' ? 'bg-amber-100' :
                speakerState === 'error' ? 'bg-red-100' :
                'bg-gray-100'
              }`}>
                {speakerState === 'extracting' ? (
                  <Loader2 size={14} className="text-amber-600 animate-spin" />
                ) : speakerState === 'ready' ? (
                  <CheckCircle2 size={14} className="text-green-600" />
                ) : speakerState === 'error' ? (
                  <AlertCircle size={14} className="text-red-500" />
                ) : (
                  <Mic size={14} className="text-gray-500" />
                )}
              </div>
              <div>
                <p className="text-xs text-gray-800 font-medium">{speakerFile.name}</p>
                <p className="text-[10px] text-gray-500">
                  {(speakerFile.size / 1024).toFixed(1)} KB
                  {speakerState === 'ready' && ` · ${speakerCodesCount} codes extraits`}
                  {speakerState === 'error' && ' · Extraction échouée'}
                </p>
              </div>
            </div>
            <button
              onClick={removeFile}
              className="p-1 rounded-md hover:bg-gray-100 transition"
            >
              <X size={14} className="text-gray-400" />
            </button>
          </div>

          {/* Extract button */}
          {speakerState !== 'ready' && (
            <button
              onClick={onExtract}
              disabled={speakerState === 'extracting'}
              className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:bg-gray-300 text-white text-xs font-semibold transition flex items-center justify-center gap-1.5"
            >
              {speakerState === 'extracting' ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  Extraction en cours...
                </>
              ) : (
                <>
                  <Mic size={13} />
                  Extraire la référence vocale
                </>
              )}
            </button>
          )}

          {speakerState === 'ready' && (
            <div className="flex items-center gap-1.5 text-[11px] text-green-600 font-medium">
              <CheckCircle2 size={12} />
              Référence prête — tu peux lancer la génération
            </div>
          )}
        </div>
      ) : (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files[0]) }}
          onClick={() => inputRef.current?.click()}
          className={`border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors ${
            dragOver ? 'border-green-400 bg-green-50' : 'border-gray-200 hover:border-gray-300 bg-gray-50'
          }`}
        >
          <Upload size={20} className="mx-auto mb-1.5 text-gray-400" />
          <p className="text-xs text-gray-500">Dépose un WAV/MP3 (4-5s) ou clique pour parcourir</p>
          <input
            ref={inputRef}
            type="file"
            accept=".wav,.mp3"
            hidden
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </div>
      )}
    </div>
  )
}
