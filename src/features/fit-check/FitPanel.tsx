import { checkFitCached, type FitIssue } from '../../core/fit'
import type { Floor } from '../../core/model'
import { useStore } from '../../app/store'

const LABEL: Record<FitIssue['kind'], string> = {
  door: 'Tür',
  overlap: 'Überschneidung',
  wall: 'Wand',
  reach: 'Laufweg',
  front: 'Platz',
}

/**
 * Passt-Prüfung als Liste. Ohne Filter für die ganze Etage, mit `furnitureId` oder `openingId`
 * nur für das gewählte Element. Antippen wählt das betroffene Möbel aus.
 */
export function FitPanel({ floor, furnitureId, openingId }: { floor: Floor; furnitureId?: string; openingId?: string }) {
  const select = useStore((s) => s.select)
  const all = checkFitCached(floor)
  const scoped = Boolean(furnitureId || openingId)
  const issues = all.filter((i) => (!furnitureId || i.furnitureIds.includes(furnitureId)) && (!openingId || i.openingId === openingId))
  if (scoped && !issues.length) return null
  if (!floor.furniture.length && !scoped) return null
  const errors = issues.filter((i) => i.severity === 'error').length

  return (
    <section className="fit" aria-label="Passt-Prüfung">
      <h3>
        Passt-Prüfung
        <span className={issues.length ? (errors ? 'badge error' : 'badge warn') : 'badge ok'}>{issues.length ? issues.length : '✓'}</span>
      </h3>
      {!issues.length ? (
        <p className="hint">Alles passt: keine Überschneidungen, Türen gehen auf, überall genug Platz.</p>
      ) : (
        <ul>
          {issues.map((i) => (
            <li key={i.key}>
              <button
                type="button"
                className={`fit-item ${i.severity}`}
                disabled={scoped}
                onClick={() => {
                  const target = i.furnitureIds.find((id) => id !== furnitureId) ?? i.furnitureIds[0]
                  if (target) select({ kind: 'furniture', id: target })
                  else if (i.openingId) select({ kind: 'opening', id: i.openingId })
                }}
              >
                <span className="tag">{LABEL[i.kind]}</span>
                <span>{i.message}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!scoped && <p className="hint small">Richtwerte: 70 cm vor Schränken, 50 cm neben dem Bett, 60 cm breite Wege, Türen müssen ganz aufgehen.</p>}
    </section>
  )
}
