import { useRef } from 'react'
import { formatTemp } from '../../core/devices'

/** Drehwinkel des Reglers: von -135° (Minimum) bis +135° (Maximum), 0° zeigt nach oben */
const SWEEP = 135

const polar = (cx: number, cy: number, r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
}
const arc = (cx: number, cy: number, r: number, from: number, to: number) => {
  const a = polar(cx, cy, r, from)
  const b = polar(cx, cy, r, to)
  return `M ${a.x} ${a.y} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${b.x} ${b.y}`
}

/**
 * Drehregler für die Solltemperatur, wie das Thermostat am Heizkörper: ziehen dreht den Regler,
 * Pfeiltasten ändern in Schritten. Innen stehen Soll- und gemessene Temperatur.
 */
export function TempKnob({
  value,
  current,
  min,
  max,
  step,
  on,
  mode,
  label,
  onChange,
  size = 180,
}: {
  value: number
  current?: number
  min: number
  max: number
  step: number
  on: boolean
  mode: 'heater' | 'ac'
  label: string
  onChange: (v: number) => void
  size?: number
}) {
  const svg = useRef<SVGSVGElement>(null)
  const dragging = useRef(false)
  const c = size / 2
  const r = size / 2 - 12
  const pct = (value - min) / (max - min)
  const angle = -SWEEP + pct * 2 * SWEEP
  const snap = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step))

  const fromPointer = (clientX: number, clientY: number) => {
    const box = svg.current?.getBoundingClientRect()
    if (!box) return
    let deg = (Math.atan2(clientX - (box.left + box.width / 2), -(clientY - (box.top + box.height / 2))) * 180) / Math.PI
    // Im toten Bereich unten zum näheren Ende springen
    if (deg > SWEEP) deg = SWEEP
    if (deg < -SWEEP) deg = -SWEEP
    const v = snap(min + ((deg + SWEEP) / (2 * SWEEP)) * (max - min))
    if (v !== value) onChange(v)
  }

  const grip = polar(c, c, r - 26, angle)
  const tone = mode === 'heater' ? 'heat' : 'cool'
  return (
    <svg
      ref={svg}
      className={`temp-knob ${tone}${on ? ' on' : ''}`}
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      height={size}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={formatTemp(value)}
      onPointerDown={(e) => {
        e.preventDefault()
        dragging.current = true
        ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
        fromPointer(e.clientX, e.clientY)
      }}
      onPointerMove={(e) => dragging.current && fromPointer(e.clientX, e.clientY)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? step : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -step : 0
        if (!d) return
        e.preventDefault()
        onChange(snap(value + d))
      }}
    >
      <path className="track" d={arc(c, c, r, -SWEEP, SWEEP)} />
      {pct > 0.002 && <path className="fill" d={arc(c, c, r, -SWEEP, angle)} />}
      {/* Skala wie am Thermostatkopf */}
      {Array.from({ length: 11 }, (_, i) => {
        const deg = -SWEEP + (i / 10) * 2 * SWEEP
        const a = polar(c, c, r - 9, deg)
        const b = polar(c, c, r - (i % 5 === 0 ? 17 : 13), deg)
        return <line key={i} className="tick" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      })}
      <g className="dial" style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${c}px ${c}px` }}>
        <circle className="cap" cx={c} cy={c} r={r - 20} />
      </g>
      <circle className="grip" cx={grip.x} cy={grip.y} r={5} />
      <text className="val" x={c} y={c + (current !== undefined ? 2 : 8)} textAnchor="middle">
        {on ? formatTemp(value, false) : 'Aus'}
      </text>
      {current !== undefined && (
        <text className="cur" x={c} y={c + 24} textAnchor="middle">
          ist {formatTemp(current, false)}
        </text>
      )}
    </svg>
  )
}
