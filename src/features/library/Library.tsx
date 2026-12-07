import { useMemo, useState } from 'react'
import { CATALOG, CATEGORIES, furnitureParts, type CatalogItem, type Category } from '../../core/catalog'
import { useStore } from '../../app/store'
import { Icon } from '../../app/icons'

/** Kleines Draufsicht-Symbol aus denselben Teilen wie Plan und 3D */
function Thumb({ item }: { item: CatalogItem }) {
  const { w, d } = item.size
  const parts = furnitureParts(item.shape, item.size).sort((a, b) => a.y + a.h - (b.y + b.h))
  const m = Math.max(w, d) * 0.12
  return (
    <svg viewBox={`${-w / 2 - m} ${-d / 2 - m} ${w + 2 * m} ${d + 2 * m}`} className="thumb" aria-hidden="true">
      {parts.map((p, i) =>
        p.kind === 'box' ? (
          <rect key={i} className={p.tone} x={p.x - p.w / 2} y={p.z - p.d / 2} width={p.w} height={p.d} vectorEffect="non-scaling-stroke" />
        ) : (
          <ellipse key={i} className={p.tone} cx={p.x} cy={p.z} rx={p.w / 2} ry={p.d / 2} vectorEffect="non-scaling-stroke" />
        ),
      )}
    </svg>
  )
}

const cm = (m: number) => Math.round(m * 100)

export function Library() {
  const placeItem = useStore((s) => s.placeItem)
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState<Category | 'Alle'>('Alle')
  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    return CATALOG.filter((i) => (cat === 'Alle' || i.category === cat) && (!q || i.name.toLowerCase().includes(q)))
  }, [query, cat])

  return (
    <div className="library">
      <h2>Möbel</h2>
      <label className="search">
        <Icon name="search" size={18} />
        <input type="search" placeholder="Suchen, z. B. Bett" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Möbel suchen" />
      </label>
      <div className="chips" role="tablist" aria-label="Kategorien">
        {(['Alle', ...CATEGORIES] as const).map((c) => (
          <button key={c} type="button" role="tab" aria-selected={cat === c} className={cat === c ? 'chip on' : 'chip'} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      <ul className="items">
        {items.map((i) => (
          <li key={i.id}>
            <button type="button" onClick={() => placeItem(i)} title={`${i.name} einfügen`}>
              <Thumb item={i} />
              <span className="name">{i.name}</span>
              <span className="dims">
                {cm(i.size.w)} × {cm(i.size.d)} × {cm(i.size.h)} cm
              </span>
            </button>
          </li>
        ))}
        {!items.length && <li className="none">Nichts gefunden. Unter „Sonstiges“ gibt es einen freien Quader mit eigenen Maßen.</li>}
      </ul>
      <p className="hint">Tippen fügt das Möbel in der Mitte des gewählten Raums ein. Danach ziehen, drehen und Maße anpassen.</p>
    </div>
  )
}
