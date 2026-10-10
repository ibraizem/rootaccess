import { useRef, useEffect } from 'react'

interface TextInputProps {
  value: string
  onChange: (v: string) => void
}

export default function TextInput({ value, onChange }: TextInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px'
    }
  }, [value])

  return (
    <div>
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Écris ton texte en darija ici..."
        dir="rtl"
        rows={8}
        className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm leading-relaxed text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-500 transition-all resize-y min-h-[120px] max-h-[500px]"
      />
    </div>
  )
}
