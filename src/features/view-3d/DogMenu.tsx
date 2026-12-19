import { commandDog, DOG_POSE_LABEL, useDogPose, type DogCommand } from './dogStore'

const COMMANDS: { cmd: DogCommand; label: string; emoji: string; hint: string }[] = [
  { cmd: 'sit', label: 'Sitz', emoji: '🐕', hint: 'Setzt sich hin' },
  { cmd: 'lie', label: 'Platz', emoji: '💤', hint: 'Legt sich hin' },
  { cmd: 'stand', label: 'Steh auf', emoji: '🦴', hint: 'Steht auf' },
  { cmd: 'spin', label: 'Drehung', emoji: '🌀', hint: 'Dreht sich einmal im Kreis' },
  { cmd: 'paw', label: 'Pfote', emoji: '🐾', hint: 'Gibt Pfote' },
  { cmd: 'pet', label: 'Streicheln', emoji: '❤️', hint: 'Streicheln, er freut sich' },
]

/** Hundemenü im Rundgang: Befehle als große Knöpfe (gut zu treffen auf iPhone und iPad) */
export function DogMenu({ id, onClose }: { id: string; onClose: () => void }) {
  const pose = useDogPose(id)
  return (
    <div className="dog-menu" role="dialog" aria-label="Hundemenü">
      <div className="dog-menu-head">
        <strong>Hund</strong>
        <span className="hint">{DOG_POSE_LABEL[pose]}</span>
        <button type="button" className="dog-menu-close" onClick={onClose} aria-label="Hundemenü schließen">
          ✕
        </button>
      </div>
      <div className="dog-menu-grid">
        {COMMANDS.map((c) => (
          <button
            key={c.cmd}
            type="button"
            className={c.cmd === pose ? 'active' : undefined}
            aria-pressed={c.cmd === pose ? true : undefined}
            title={c.hint}
            onClick={() => commandDog(id, c.cmd)}
          >
            <span aria-hidden="true">{c.emoji}</span>
            {c.label}
          </button>
        ))}
      </div>
    </div>
  )
}
