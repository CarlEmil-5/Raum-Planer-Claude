import { useEffect, useRef, useState } from 'react'
import { control, deviceState, useDeviceVersion } from '../../app/devices'
import { useEnergyToday } from '../../app/energy'
import { Icon } from '../../app/icons'
import { playClick } from '../../app/sound'
import { formatKwh, formatWatts, housePower } from '../../core/energy'
import type { Home } from '../../core/model'
import { parseVoiceCommand } from '../../core/voice'

/** Energie: Leistung jetzt und Verbrauch heute, je Raum als kleine Balken */
export function EnergyBar({ home }: { home: Home }) {
  useDeviceVersion()
  const today = useEnergyToday(home.id)
  const { total, rooms } = housePower(home, deviceState)
  const max = Math.max(1, ...rooms.map((r) => r.watts))
  return (
    <section className="hub-block energy">
      <h3>
        <Icon name="bolt" size={18} /> Energie
        <span className="energy-now">
          {formatWatts(total)} <small>jetzt · {formatKwh(today)} heute</small>
        </span>
      </h3>
      <ul className="energy-rooms">
        {rooms
          .filter((r) => r.roomId)
          .sort((a, b) => b.watts - a.watts)
          .map((r) => (
            <li key={r.roomId}>
              <span>{r.name}</span>
              <i style={{ width: `${(r.watts / max) * 100}%` }} />
              <b>{formatWatts(r.watts)}</b>
            </li>
          ))}
      </ul>
      <p className="hint">Geschätzt aus typischen Werten (Demo). Bei Heizkörpern ist es die abgegebene Wärme. Echte Geräte mit Strommessung liefern später ihren Messwert.</p>
    </section>
  )
}

interface Recognition {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}
type RecognitionCtor = new () => Recognition

/** Spracherkennung des Browsers (Safari und Chrome: webkitSpeechRecognition), sonst undefined */
const recognitionCtor = (): RecognitionCtor | undefined => {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

/** Sprachsteuerung: Mikrofon antippen und sprechen, oder den Befehl tippen */
export function VoiceControl({ home }: { home: Home }) {
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const [reply, setReply] = useState<{ text: string; ok: boolean } | null>(null)
  const rec = useRef<Recognition | null>(null)
  const [supported] = useState(() => !!recognitionCtor())
  useEffect(() => () => rec.current?.stop(), [])

  const run = (said: string) => {
    const r = parseVoiceCommand(said, home)
    for (const s of r.steps) control(s.item, s.action)
    if (r.understood) playClick('soft')
    setReply({ text: r.reply, ok: r.understood })
  }

  const listen = () => {
    const Ctor = recognitionCtor()
    if (!Ctor) return
    if (listening) {
      rec.current?.stop()
      return
    }
    const r = new Ctor()
    r.lang = 'de-DE'
    r.interimResults = false
    r.maxAlternatives = 1
    r.onresult = (e) => {
      const said = e.results[0]?.[0]?.transcript ?? ''
      setText(said)
      run(said)
    }
    r.onerror = (e) => setReply({ text: e.error === 'not-allowed' ? 'Mikrofon nicht erlaubt. In den Browser-Einstellungen freigeben.' : 'Ich konnte nichts verstehen.', ok: false })
    r.onend = () => setListening(false)
    rec.current = r
    setReply(null)
    setListening(true)
    r.start()
  }

  return (
    <div className="voice">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim()) run(text)
        }}
      >
        {supported && (
          <button type="button" className={`mic${listening ? ' on' : ''}`} onClick={listen} aria-pressed={listening} aria-label={listening ? 'Zuhören beenden' : 'Sprachbefehl sprechen'}>
            <Icon name="mic" size={20} />
          </button>
        )}
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={listening ? 'Ich höre zu …' : 'z. B. „Licht im Wohnzimmer an“ oder „Bad auf 23 Grad“'} aria-label="Sprachbefehl" enterKeyHint="go" />
        <button type="submit" className="small">
          Los
        </button>
      </form>
      {reply && (
        <p className={`voice-reply${reply.ok ? ' ok' : ''}`} role="status">
          {reply.text}
        </p>
      )}
    </div>
  )
}
