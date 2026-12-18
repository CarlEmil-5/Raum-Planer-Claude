import type * as THREE from 'three'

/** Matte, stilisierte Oberfläche */
export function Std({ c, r = 0.8, m = 0, e, ei = 0, side, opacity, flat }: { c: string; r?: number; m?: number; e?: string; ei?: number; side?: THREE.Side; opacity?: number; flat?: boolean }) {
  return (
    <meshStandardMaterial
      color={c}
      roughness={r}
      metalness={m}
      emissive={e ?? '#000000'}
      emissiveIntensity={e ? ei : 0}
      side={side}
      transparent={opacity !== undefined}
      opacity={opacity ?? 1}
      flatShading={flat}
    />
  )
}
