/**
 * Kurzes Klickgeräusch beim Schalten, ganz ohne Audiodatei: ein heller Knack und ein kleiner, tiefer Nachklang
 * wie bei einem echten Wippschalter. Der Klang entsteht erst bei der ersten Berührung (Vorgabe der Browser).
 */

let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  try {
    ctx ??= new Ctor()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

/** variant: 'on' klingt etwas heller als 'off', 'soft' ist leiser (Sammelschaltung) */
export function playClick(variant: 'on' | 'off' | 'soft' = 'on'): void {
  const ac = audio()
  if (!ac) return
  try {
    const t = ac.currentTime
    if (!noise) {
      noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.03), ac.sampleRate)
      const d = noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * 0.003))
    }
    const vol = variant === 'soft' ? 0.35 : 0.7
    // Heller Knack der Kontaktfeder
    const src = ac.createBufferSource()
    src.buffer = noise
    const band = ac.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = variant === 'off' ? 2600 : 3400
    band.Q.value = 1.2
    const g1 = ac.createGain()
    g1.gain.value = vol
    src.connect(band).connect(g1).connect(ac.destination)
    src.start(t)
    // Tiefer Nachklang der Wippe
    const osc = ac.createOscillator()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(variant === 'off' ? 150 : 190, t)
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.04)
    const g2 = ac.createGain()
    g2.gain.setValueAtTime(vol * 0.5, t)
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.05)
    osc.connect(g2).connect(ac.destination)
    osc.start(t)
    osc.stop(t + 0.06)
  } catch {
    /* Ton ist nur Beiwerk */
  }
}
