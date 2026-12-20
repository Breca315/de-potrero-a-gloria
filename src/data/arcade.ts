import type { ArcadeId } from '../engine/arcadeModel'

export const GAMES: Record<ArcadeId, { title: string; tip: string }> = {
  truco: { title: 'Truco argentino', tip: 'Leé al rival, cantá y ganá la mejor de tres bazas.' },
  memory: { title: 'Memoria táctica', tip: 'Mirás la jugada una vez y después la reconstruís en la cancha.' },
  keeper: { title: 'Reflejos de arquero', tip: 'Atajá los remates sin caer en los amagues.' },
  vision: { title: 'Visión de juego', tip: 'Encontrá el pase libre antes de que cierre la defensa.' },
  sequence: { title: 'Secuencia de entrenamiento', tip: 'Repetí las señales en orden mientras crece la cadena.' },
  precision: { title: 'Precisión bajo presión', tip: 'Soltá el pase, centro o remate dentro de la zona verde.' },
  penalty: { title: 'Tanda de penales', tip: 'Elegí el rincón y vencé al arquero.' },
  freeKick: { title: 'Tiros libres', tip: 'Usá potencia y efecto para superar la barrera.' },
}
