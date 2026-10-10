const API_BASE = '/v1/tts'

export interface TtsGenerateResponse {
  id: string
  text: string
  filename: string
  timestamp: string
  duration_secs: number
  has_speaker: boolean
  file_size: number
  audio_url: string
}

export interface TtsHistoryEntry {
  id: string
  text: string
  filename: string
  timestamp: string
  duration_secs: number
  has_speaker: boolean
  file_size: number
}

export interface ExtractSpeakerResponse {
  speaker_id: string
  codes_count: number
  name: string
}

export interface SpeakerMeta {
  id: string
  name: string
  codes_count: number
  created_at: string
}

export interface TtsDirectionParams {
  temperature?: number
  repetitionPenalty?: number
}

export async function extractSpeaker(audioFile: File): Promise<ExtractSpeakerResponse> {
  const form = new FormData()
  form.append('speaker', audioFile)

  const res = await fetch(`${API_BASE}/extract-speaker`, {
    method: 'POST',
    body: form,
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Unknown error' }))
    throw new Error(err.error || `HTTP ${res.status}`)
  }

  return res.json()
}

export async function generateTts(
  text: string,
  speakerId?: string | null,
  direction?: TtsDirectionParams,
): Promise<TtsGenerateResponse> {
  const form = new FormData()
  form.append('text', text)
  if (speakerId) {
    form.append('speaker_id', speakerId)
  }

  const params = new URLSearchParams({
    temperature: String(direction?.temperature ?? 0.65),
    repetition_penalty: String(direction?.repetitionPenalty ?? 1.1),
  })

  const res = await fetch(`${API_BASE}?${params}`, {
    method: 'POST',
    body: form,
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Unknown error' }))
    throw new Error(err.error || `HTTP ${res.status}`)
  }

  return res.json()
}

export async function fetchHistory(): Promise<TtsHistoryEntry[]> {
  const res = await fetch(`${API_BASE}/history`)
  if (!res.ok) {
    throw new Error(`Failed to fetch history: HTTP ${res.status}`)
  }
  return res.json()
}

export function getAudioFileUrl(id: string): string {
  return `${API_BASE}/files/${id}`
}

export async function listSpeakers(): Promise<SpeakerMeta[]> {
  const res = await fetch(`${API_BASE}/speakers`)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

export async function renameSpeaker(id: string, name: string): Promise<SpeakerMeta> {
  const res = await fetch(`${API_BASE}/speakers/${id}/rename`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

export async function deleteSpeaker(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/speakers/${id}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}

const SCRIPT_SYSTEM_PROMPT = `Kountchi l scriptwriter. Ghadi ne3tik sujet, w khassek tktb liya script f Darija maghribiya. 
Le script khasso ykoun:
- F Darija naturi (kima people kihadro f Casablanca, Rabat, Fez)
- Moujiz: 3-5 ayat f kol phrase
- Bla code-switching (français ou anglais): GHIR DARIJA
- Tone: narratif w drari (ghir kima lqiçass dyal radio)
- Khass ybda b hook jazb, w ykamal b story

Matalan: "C'est l'histoire d'un gars qui, chaque matin, se levait avant le soleil pour aller vendre des msemen sur le trottoir..."

Jawb ghir b script, bla explication, bla markdown."`

export async function generateScript(subject: string): Promise<string> {
  const res = await fetch('/public/neuro-web/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: [
        { role: 'system', content: SCRIPT_SYSTEM_PROMPT },
        { role: 'user', content: subject },
      ],
      stream: false,
      max_tokens: 512,
      temperature: 0.8,
    }),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Unknown error' }))
    throw new Error(err.error || `HTTP ${res.status}`)
  }

  const data = await res.json()
  return data.answer || ''
}
