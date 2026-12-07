import * as THREE from 'three'

/**
 * Raumbeschriftungen als normale DOM-Knöpfe über der 3D-Szene. Die Szene rechnet pro Bild
 * nur die Bildschirmposition aus und schiebt die Knöpfe dorthin. Bewusst ohne drei/Html:
 * dessen eigene React-Wurzeln werfen mit React 19 beim Aushängen Fehler.
 */
export class LabelLayer {
  private els = new Map<string, HTMLElement>()
  private items: { id: string; pos: THREE.Vector3 }[] = []
  private v = new THREE.Vector3()

  /** Ref-Callback für den Knopf eines Raums */
  bind(id: string) {
    return (el: HTMLElement | null) => {
      if (el) this.els.set(id, el)
      else this.els.delete(id)
    }
  }

  setItems(items: { id: string; x: number; y: number; z: number }[]) {
    this.items = items.map((i) => ({
      id: i.id,
      pos: new THREE.Vector3(i.x, i.y, i.z),
    }))
  }

  place(camera: THREE.Camera, width: number, height: number) {
    for (const it of this.items) {
      const el = this.els.get(it.id)
      if (!el) continue
      const p = this.v.copy(it.pos).project(camera)
      const visible = p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1
      el.style.visibility = visible ? 'visible' : 'hidden'
      if (visible) el.style.transform = `translate(${((p.x + 1) / 2) * width}px, ${((1 - p.y) / 2) * height}px) translate(-50%, -50%)`
    }
  }
}
