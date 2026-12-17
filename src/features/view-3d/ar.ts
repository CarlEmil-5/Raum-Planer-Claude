import * as THREE from 'three'
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js'

/** Größte Seite der Miniatur in AR, in m (passt auf einen Tisch) */
const AR_SIZE = 0.6
/** Kleinere Teile (Radius in m) bleiben weg */
const MIN_PART = 0.08

/** Kann der Browser AR Quick Look öffnen (Safari auf iPhone und iPad)? */
export function canQuickLook(): boolean {
  const a = document.createElement('a')
  return typeof a.relList?.supports === 'function' && a.relList.supports('ar')
}

const plainCache = new WeakMap<THREE.Material, THREE.MeshStandardMaterial>()

/** Einfaches Material ohne Texturen: hält die Datei klein (ein paar MB statt 25 MB), Farben bleiben */
function plain(m: THREE.Material): THREE.MeshStandardMaterial {
  const hit = plainCache.get(m)
  if (hit) return hit
  const src = m as THREE.MeshStandardMaterial
  const out = new THREE.MeshStandardMaterial({
    color: src.color ? src.color.clone() : new THREE.Color('#dddddd'),
    roughness: src.roughness ?? 0.8,
    metalness: src.metalness ?? 0,
    emissive: src.emissive ? src.emissive.clone() : undefined,
    emissiveIntensity: src.emissiveIntensity ?? 1,
    side: src.side,
  })
  plainCache.set(m, out)
  return out
}

/**
 * Kopie des Hauses für den Export: nur sichtbare Flächen mit Standardmaterial, ohne Lichter und unsichtbare Trefferflächen,
 * verkleinert auf Tischgröße und auf den Boden gestellt.
 */
export function arModel(source: THREE.Object3D): THREE.Group {
  source.updateMatrixWorld(true)
  const out = new THREE.Group()
  source.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.visible) return
    const mats = (Array.isArray(o.material) ? o.material : [o.material]) as THREE.Material[]
    if (mats.some((m) => !m.visible || (m.transparent && m.opacity < 0.05))) return
    // Winzige Teile (Schalter, Leuchtdioden, Griffe) sieht man in der Miniatur nicht; sie machen die Datei nur groß
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
    const scale = o.matrixWorld.getMaxScaleOnAxis()
    if ((o.geometry.boundingSphere?.radius ?? 1) * scale < MIN_PART) return
    const std = mats.map(plain)
    const mesh = new THREE.Mesh(o.geometry, std.length === 1 ? std[0] : std)
    mesh.matrixAutoUpdate = false
    mesh.matrix.copy(o.matrixWorld)
    out.add(mesh)
  })
  const box = new THREE.Box3().setFromObject(out)
  const size = box.getSize(new THREE.Vector3())
  const scale = AR_SIZE / Math.max(size.x, size.z, 0.01)
  const center = box.getCenter(new THREE.Vector3())
  const root = new THREE.Group()
  const inner = new THREE.Group()
  inner.add(out)
  inner.position.set(-center.x, -box.min.y, -center.z)
  root.add(inner)
  root.scale.setScalar(scale)
  return root
}

/**
 * Erstellt eine USDZ-Datei des Hauses. Auf iPhone und iPad öffnet AR Quick Look sie direkt,
 * sonst wird sie heruntergeladen. Gibt einen Hinweis für die Anzeige zurück.
 */
export async function exportAr(source: THREE.Object3D, name: string): Promise<string> {
  const model = arModel(source)
  const data = await new USDZExporter().parseAsync(model, {
    quickLookCompatible: true,
    includeAnchoringProperties: true,
    ar: { anchoring: { type: 'plane' }, planeAnchoring: { alignment: 'horizontal' } },
    maxTextureSize: 512,
  })
  const url = URL.createObjectURL(new Blob([data], { type: 'model/vnd.usdz+zip' }))
  const a = document.createElement('a')
  const file = `${name.replace(/[^\wäöüÄÖÜß -]/g, '').trim() || 'Wohnung'}.usdz`
  if (canQuickLook()) {
    a.rel = 'ar'
    // AR Quick Look verlangt ein Bild im Link
    a.appendChild(document.createElement('img'))
  } else a.download = file
  a.href = url
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return canQuickLook() ? 'AR öffnet sich. Auf eine freie Fläche richten, dann steht die Wohnung als Miniatur dort.' : `„${file}“ heruntergeladen. Auf iPhone oder iPad öffnen, um die Wohnung in AR zu sehen.`
}
