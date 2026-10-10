import { Clock, Trash2, Play } from 'lucide-react'

interface HistoryItem {
  id: string
  text: string
  date: number
  url: string
  duration: number
}

interface HistoryProps {
  items: HistoryItem[]
  onPlay: (url: string) => void
  onClear: () => void
}

export default function History({ items, onPlay, onClear }: HistoryProps) {
  if (items.length === 0) {
    return (
      <div className="text-center py-8 text-gray-400">
        <Clock size={24} className="mx-auto mb-2 opacity-40" />
        <p className="text-xs">Aucun historique</p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
          <Clock size={13} />
          Historique ({items.length})
        </label>
        <button
          onClick={onClear}
          className="text-[10px] text-gray-400 hover:text-red-500 transition-colors"
        >
          Tout effacer
        </button>
      </div>

      <div className="space-y-1.5">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 hover:bg-green-50/50 transition"
          >
            <div className="flex-1 min-w-0 mr-2">
              <p className="text-xs text-gray-800 truncate" dir="rtl">
                {item.text.slice(0, 50)}{item.text.length > 50 ? '...' : ''}
              </p>
              <p className="text-[10px] text-gray-400 mt-0.5">
                {item.duration.toFixed(1)}s · {new Date(item.date).toLocaleTimeString()}
              </p>
            </div>
            <button
              onClick={() => onPlay(item.url)}
              className="p-1.5 rounded-md hover:bg-green-100 transition shrink-0"
            >
              <Play size={13} className="text-green-600" />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
