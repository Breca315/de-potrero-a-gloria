import type { Chance } from '../engine/model'
import { seeded } from '../engine/truco/cards'
import type { ShotSetup, StrikeDetail } from '../engine/shotDifficulty'

export type ShotKind = Chance['kind']
export type ShotOutcome = StrikeDetail['outcome']
export type Zone = { x: number; y: number }
export const ZONES: Zone[] = Array.from({ length: 6 }, (_, index) => ({ x: index % 3, y: Math.floor(index / 3) }))
export const zoneLabel = ({ x, y }: Zone) => ['Izquierda', 'Centro', 'Derecha'][x] + (y === 0 ? ' arriba' : ' abajo')
const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value))

export type Attempt = {
  setup: ShotSetup; center: number; left: number; right: number; initial: number; direction: 1 | -1;
  speed: number; insideSpeed: number; keeperOffset: number; tempo: number; drift: number; height: number; reaction: number;
}

export function makeAttempt(setup: ShotSetup, index: number, previous?: number): Attempt {
  let mixed = setup.seed ^ Math.imul(index + 1, 0x9e3779b9)
  mixed = Math.imul(mixed ^ (mixed >>> 16), 0x85ebca6b)
  mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35)
  const rng = seeded((mixed ^ (mixed >>> 16)) >>> 0)
  const margin = setup.green / 2 + setup.yellow + .014
  let center = margin + rng() * (1 - 2 * margin)
  if (previous !== undefined && Math.abs(center - previous) < .055) {
    center = previous > .5 ? margin + rng() * (.44 - margin) : .56 + rng() * (.44 - margin)
  }
  const left = center - setup.green / 2
  const right = center + setup.green / 2
  const startLeft = left - setup.yellow - .007
  const startRight = right + setup.yellow + .007
  const start = rng() * (startLeft + 1 - startRight)
  const initial = start <= startLeft ? start : startRight + start - startLeft
  const speed = clamp(setup.speed * (1 + (rng() * 2 - 1) * setup.variance), .00055, .00215)
  return {
    setup, center, left, right, initial, direction: rng() < .5 ? 1 : -1, speed, insideSpeed: Math.min(speed, setup.green / 75),
    keeperOffset: rng() * 6, tempo: 350 + rng() * 290, drift: rng() * 2 - 1, height: rng() * 2 - 1, reaction: rng(),
  }
}

export function meterValue(attempt: Attempt, elapsed: number) {
  const { left, right, speed, insideSpeed, initial, direction } = attempt
  const before = left / speed
  const greenTime = (right - left) / insideSpeed
  const length = before + greenTime + (1 - right) / speed
  const origin = initial <= left ? initial / speed : before + greenTime + (initial - right) / speed
  const travel = ((origin + elapsed * direction) % (2 * length) + 2 * length) % (2 * length)
  const position = travel > length ? 2 * length - travel : travel
  return clamp(position < before ? position * speed : position <= before + greenTime ?
    left + (position - before) * insideSpeed : right + (position - before - greenTime) * speed)
}

export function keeperPosition(attempt: Attempt, elapsed: number) {
  const motion = Math.sin(attempt.keeperOffset + elapsed / attempt.tempo)
  return .5 + motion * (.23 + .13 * attempt.setup.keeper)
}

export function evaluateShot(kind: ShotKind, zone: Zone, position: number, keeper: number, attempt: Attempt, curve = 0): StrikeDetail {
  const { setup, center } = attempt
  const half = setup.green / 2
  const distance = Math.abs(position - center)
  const quality: StrikeDetail['quality'] = distance <= half * setup.perfect ? 'perfect' : distance <= half ? 'good' :
    distance <= half + setup.yellow ? 'loose' : 'miss'
  const accuracy = quality === 'perfect' ? .99 : quality === 'good' ? .81 : quality === 'loose' ? .57 : .22
  const error = (1 - accuracy) * (.30 - setup.technical * .13)
  let x = [.14, .5, .86][zone.x] + attempt.drift * error + curve * .14
  let y = (zone.y === 0 ? .14 : .73) + attempt.height * error - (position - center) * .30
  const bend = curve * .27
  const dive = clamp(keeper + (x - keeper) * (setup.keeper * .31 + attempt.reaction * .25))
  const result = (outcome: ShotOutcome, contact?: StrikeDetail['contact']): StrikeDetail =>
    ({ outcome, quality, x: clamp(x, -.30, 1.30), y: clamp(y, -.25, 1.15), bend, keeperX: outcome === 'save' ? x : dive, contact, position })
  const wallLine = x - bend * .72
  if (kind === 'freeKick' && Math.abs(wallLine - .50) < .115 && (zone.y === 1 || accuracy < .6)) {
    x = clamp(wallLine, .36, .64)
    y = .64
    return result('wall')
  }
  if (quality === 'miss') {
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) {
      if (position > center) y = -.15
      else x = zone.x === 2 || zone.x === 1 && attempt.drift > 0 ? 1.16 : -.16
    }
    return result('wide')
  }
  if (y >= -.028 && y <= .021 && x >= 0 && x <= 1) { y = 0; return result('woodwork', 'bar') }
  if (y > 0 && y < 1 && (Math.abs(x) <= .025 || Math.abs(1 - x) <= .025)) {
    x = x < .5 ? 0 : 1
    return result('woodwork', 'post')
  }
  if (x < 0 || x > 1 || y < 0 || y > 1) return result('wide')
  const reach = .105 + setup.keeper * .155 + (1 - accuracy) * .11 - (zone.y === 0 ? .045 : 0) - setup.technical * .036
  return result(Math.abs(x - dive) <= reach ? 'save' : 'goal')
}

export type Duel = { player: boolean[]; rival: boolean[] }
export function duelWinner({ player, rival }: Duel, regulation = 5): 'player' | 'rival' | null {
  if (player.length !== rival.length || player.length < regulation) return null
  const score = (shots: boolean[]) => shots.filter(Boolean).length
  const delta = score(player) - score(rival)
  return delta > 0 ? 'player' : delta < 0 ? 'rival' : null
}

export const rivalKick = (attempt: Attempt) => attempt.reaction < .50 + attempt.setup.keeper * .33
