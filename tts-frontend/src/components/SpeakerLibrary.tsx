import { useState, useEffect, useCallback } from 'react'
import { Mic, Pencil, Trash2, CheckCircle2, Loader2, Music } from 'lucide-react'
import { listSpeakers, renameSpeaker, deleteSpeaker, type SpeakerMeta } from '../services/tts-api'

interface SpeakerLibraryProps {
  selectedSpeakerId: string | null
  onSelect: (id: string | null) => void
  refreshKey: number
}

export default function SpeakerLibrary({ selectedSpeakerId, onSelect, refreshKey }: SpeakerLibraryProps) {
  const [speakers, setSpeakers] = useState<SpeakerMeta[]>([])
  const [loading, setLoading] = useState(true)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')

  const loadSpeakers = useCallback(async () => {
    setLoading(true)
    try {
      const data = await listSpeakers()
      setSpeakers(data)
    } catch {
      setSpeakers([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSpeakers()
  }, [loadSpeakers, refreshKey])

  const handleRename = async (id: string) => {
    if (!editName.trim()) return
    try {
      const updated = await renameSpeaker(id, editName.trim())
      setSpeakers((prev) => prev.map((s) => (s.id === id ? updated : s)))
      setEditingId(null)
    } catch {}
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteSpeaker(id)
      setSpeakers((prev) => prev.filter((s) => s.id !== id))
      if (selectedSpeakerId === id) onSelect(null)
    } catch {}
  }

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
    } catch {
      return iso
    }
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
          <Music size={13} className="text-green-600" />
          Voix clonées
        </span>
        <span className="text-[10px] text-gray-400">{speakers.length}</span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-6 text-gray-400">
          <Loader2 size={16} className="animate-spin" />
        </div>
      ) : speakers.length === 0 ? (
        <div className="text-center py-6 text-gray-400">
          <Mic size={20} className="mx-auto mb-1.5 opacity-30" />
          <p className="text-[11px]">Aucune voix clonée</p>
        </div>
      ) : (
        <div className="space-y-1.5">
          {speakers.map((speaker) => (
            <div
              key={speaker.id}
              onClick={() => onSelect(selectedSpeakerId === speaker.id ? null : speaker.id)}
              className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer transition border ${
                selectedSpeakerId === speaker.id
                  ? 'bg-green-50 border-green-200'
                  : 'bg-gray-50 border-gray-100 hover:bg-gray-100'
              }`}
            >
              <div className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                selectedSpeakerId === speaker.id ? 'bg-green-100' : 'bg-gray-200'
              }`}>
                {selectedSpeakerId === speaker.id ? (
                  <CheckCircle2 size={14} className="text-green-600" />
                ) : (
                  <Mic size={14} className="text-gray-500" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                {editingId === speaker.id ? (
                  <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                    <input
                      autoFocus
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleRename(speaker.id)}
                      onBlur={() => handleRename(speaker.id)}
                      className="flex-1 bg-white border border-gray-300 rounded px-2 py-0.5 text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-green-500"
                    />
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-gray-800 font-medium truncate">{speaker.name}</p>
                    <p className="text-[10px] text-gray-400">
                      {speaker.codes_count} codes · {formatDate(speaker.created_at)}
                    </p>
                  </>
                )}
              </div>

              {editingId !== speaker.id && (
                <div className="flex gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => { setEditingId(speaker.id); setEditName(speaker.name) }}
                    className="p-1 rounded hover:bg-gray-200 transition"
                  >
                    <Pencil size={11} className="text-gray-400" />
                  </button>
                  <button
                    onClick={() => handleDelete(speaker.id)}
                    className="p-1 rounded hover:bg-red-50 transition"
                  >
                    <Trash2 size={11} className="text-gray-400 hover:text-red-500" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
