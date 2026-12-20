import type { Chance } from '../engine/model'
import { clamp } from '../engine/simulation'

export type ShotKind = Chance['kind']
export type Zone = { x: number; y: number }
export type ShotOutcome = 'goal' | 'save' | 'wide' | 'wall'
export const ZONES: Zone[] = Array.from({ length: 6 }, (_, index) => ({ x: index % 3, y: Math.floor(index / 3) }))
export const zoneLabel = ({ x, y }: Zone) => ['Izquierda', 'Centro', 'Derecha'][x] + (y === 0 ? ' arriba' : ' abajo')
export const meterValue = (elapsed: number) => 1 - Math.abs(elapsed % 2100 - 1050) / 1050
export const keeperLane = (elapsed: number, difficulty: number, attempt: number) => {
  const step = Math.floor(elapsed / (740 - difficulty * 69))
  return [1, 2, 1, 0][(step + attempt) % 4]
}

export function evaluateShot(kind: ShotKind, zone: Zone, power: number, keeper: number, difficulty: number, curve = 0): ShotOutcome {
  const target = kind === 'penalty' ? 0.73 : 0.83
  const precision = 1 - Math.abs(power - target) * 2.9
  if (precision < 0.39 + difficulty * 0.025) return 'wide'
  if (kind === 'freeKick') {
    const path = zone.x + curve
    if (path < -0.5 || path > 2.5) return 'wide'
    if (Math.abs(path - 1) < 0.55 && (zone.y === 1 || power < 0.76)) return 'wall'
  }
  const placement = zone.x === 1 ? 0.05 : zone.y === 0 ? 0.29 : 0.21
  const movement = keeper === zone.x ? -0.33 : 0.23
  return precision * 0.6 + placement + movement > 0.50 + difficulty * 0.037 ? 'goal' : 'save'
}

export type Duel = { player: boolean[]; rival: boolean[] }
export function duelWinner({ player, rival }: Duel, regulation = 5): 'player' | 'rival' | null {
  if (player.length !== rival.length || player.length < regulation) return null
  const score = (shots: boolean[]) => shots.filter(Boolean).length
  const delta = score(player) - score(rival)
  return delta > 0 ? 'player' : delta < 0 ? 'rival' : null
}

export function rivalKick(attempt: number, difficulty: number) {
  const rhythm = [true, false, true, true, false, true, true, false, true, false, true]
  return rhythm[(attempt + difficulty - 1) % rhythm.length] || (difficulty >= 4 && attempt % 3 === 1)
}

export function showPrecision(power: number) {
  return Math.round(clamp(power, 0, 1) * 100)
}
