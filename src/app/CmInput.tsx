import { useState } from 'react'

/** Eingabe in cm, die erst bei Enter oder Verlassen übernommen wird. Neu gesetzt über den key, wenn sich der Wert ändert. */
export function CmInput({ label, value, onCommit, min = 1 }: { label: string; value: number; onCommit: (m: number) => void; min?: number }) {
  const cm = Math.round(value * 1000) / 10
  const [text, setText] = useState(String(cm))
  const commit = () => {
    const n = Number(text.replace(',', '.'))
    if (Number.isFinite(n) && n >= min) onCommit(n / 100)
    else setText(String(cm))
  }
  return (
    <label className="field">
      <span>{label}</span>
      <span className="unit">
        <input
          inputMode="decimal"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
        />
        cm
      </span>
    </label>
  )
}
