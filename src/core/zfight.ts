import type { Part } from './catalog'

/**
 * Findet Flächen zweier Teile, die exakt in derselben Ebene liegen, in dieselbe Richtung zeigen und sich überlappen.
 * Solche Flächen „kämpfen“ in 3D um die Tiefe (Z-Fighting): beim Bewegen der Kamera flackert mal die eine,
 * mal die andere Farbe durch. Geprüft werden Quader (Zylinder und Kugeln haben keine ebenen Seiten, die das treffen).
 */
export interface Clash {
  a: number
  b: number
  /** Achse und Seite der Fläche, z. B. '+z' = Vorderseite */
  face: string
}

const EPS = 1e-6

function range(p: Part) {
  return { x: [p.x - p.w / 2, p.x + p.w / 2], y: [p.y, p.y + p.h], z: [p.z - p.d / 2, p.z + p.d / 2] } as const
}

const overlap = (a: readonly number[], b: readonly number[]) => Math.min(a[1], b[1]) - Math.max(a[0], b[0])

export function coplanarClashes(parts: readonly Part[]): Clash[] {
  const out: Clash[] = []
  const axes = ['x', 'y', 'z'] as const
  for (let i = 0; i < parts.length; i++) {
    if (parts[i].kind !== 'box') continue
    const A = range(parts[i])
    for (let j = i + 1; j < parts.length; j++) {
      if (parts[j].kind !== 'box') continue
      const B = range(parts[j])
      for (const ax of axes) {
        const [u, v] = axes.filter((o) => o !== ax)
        // Überlappen die beiden Flächen in der Ebene mit echter Fläche?
        if (overlap(A[u], B[u]) <= EPS || overlap(A[v], B[v]) <= EPS) continue
        for (const side of [0, 1] as const) {
          if (Math.abs(A[ax][side] - B[ax][side]) < EPS) out.push({ a: i, b: j, face: `${side ? '+' : '-'}${ax}` })
        }
      }
    }
  }
  return out
}
