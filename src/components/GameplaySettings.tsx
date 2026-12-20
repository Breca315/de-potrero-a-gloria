import type { Gameplay, TrucoTarget } from '../engine/gameplay'

export const TRUCO_FORMATS: Record<TrucoTarget, { name: string; time: string }> = {
  3: { name: 'Exprés', time: '20–60 s' },
  6: { name: 'Rápido', time: '1–2 min' },
  9: { name: 'Intermedio', time: '2–4 min' },
  15: { name: 'Clásico corto', time: '3–7 min' },
  30: { name: 'Clásico completo', time: '6–12 min' },
}
const POINTS = [3, 6, 9, 15, 30] as const
export const trucoDuration = (target: TrucoTarget) => target + ' puntos · aprox. ' + TRUCO_FORMATS[target].time

export function TrucoPoints({ label, value, onChange }: { label: string; value: TrucoTarget; onChange: (value: TrucoTarget) => void }) {
  return <label>{label}<select aria-label={label} value={value} onChange={event => {
    const target = POINTS.find(points => String(points) === event.target.value)
    if (target) onChange(target)
  }}>
    {POINTS.map(points => <option key={points} value={points}>{points} · {TRUCO_FORMATS[points].name} ({TRUCO_FORMATS[points].time})</option>)}
  </select></label>
}

const MODES = [
  ['mixed', 'Mixto', 'Alterna truco y minijuegos deportivos según el contexto.'],
  ['truco', 'Solo truco', 'El truco define cada desafío de carrera. El partido sigue simulándose.'],
  ['sports', 'Solo deportivo', 'Usa ejercicios y remates. El truco queda disponible en práctica.'],
] as const

export function CareerSettings({ settings, onChange }: { settings: Gameplay; onChange: (settings: Gameplay) => void }) {
  return <div className="gameplay-settings">
    <label>Modo de resolución<select aria-label="Modo de resolución" value={settings.mode}
      onChange={event => {
        const mode = MODES.find(option => option[0] === event.target.value)?.[0]
        if (mode) onChange({ ...settings, mode })
      }}>{MODES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
    <p>{MODES.find(([id]) => id === settings.mode)?.[2]}</p>
    <TrucoPoints label="Puntos de truco en carrera" value={settings.careerPoints} onChange={careerPoints => onChange({ ...settings, careerPoints })} />
    <p>Para una temporada ágil, elegí 3 o 6 puntos. Los cambios se aplican al próximo desafío.</p>
  </div>
}
