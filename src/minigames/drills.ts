import { seeded, shuffled } from '../engine/truco/cards'
import { clamp } from '../engine/simulation'
import type { DrillId } from '../engine/arcade'

export type MemoryMode = 'formation' | 'passes' | 'moved' | 'play'
export const fieldCells = Array.from({ length: 12 }, (_, index) => index)
export const goalCells = Array.from({ length: 6 }, (_, index) => index)
export const cellName = (index: number, columns = 4) => 'Fila ' + (Math.floor(index / columns) + 1) + ', columna ' + (index % columns + 1)
export const goalName = (index: number) => ['Izquierda', 'Centro', 'Derecha'][index % 3] + (index < 3 ? ' arriba' : ' abajo')

export const memoryGuides = {
  formation: 'Mirá dónde se ubican los jugadores. Después tocá esas mismas posiciones.',
  passes: 'Seguí la pelota. Después repetí los pases en el mismo orden.',
  moved: 'Mirá los números. Uno cambia de lugar. Después tocá su número.',
  play: 'Memorizá el recorrido de la jugada preparada y repetilo paso a paso.',
}

const patterns = {
  formation: [1, 6, 8, 11, 4, 3],
  passes: [9, 5, 6, 2, 1, 7],
  moved: [0, 5, 8, 11, 7, 2],
  play: [10, 6, 5, 1, 2, 7],
}

function transform(index: number, flipX: boolean, flipY: boolean) {
  const x = index % 4
  const y = Math.floor(index / 4)
  return (flipY ? 2 - y : y) * 4 + (flipX ? 3 - x : x)
}

export function setupDrill(id: DrillId, seed: number, round: number, level: number) {
  const random = seeded(seed + Math.imul(round + 1, 196613))
  const mode = (['formation', 'passes', 'moved', 'play'] as const)[(seed + round) % 4]
  const change = Math.floor(random() * 3)
  const flipX = random() < .5
  const flipY = random() < .5
  const spots = patterns[mode].slice(0, mode === 'moved' ? 3 : Math.min(6, 3 + Math.floor((level + round - 1) / 2)))
    .map(index => transform(index, flipX, flipY))
  const moved = spots.map((cell, index) => index === change ? fieldCells.find(candidate => !spots.includes(candidate))! : cell)
  const keeperTarget = Math.floor(random() * goalCells.length)
  const feint = (keeperTarget + 1 + Math.floor(random() * 5)) % 6
  const signal = 650 + Math.floor(random() * 495) - Math.floor(level * 25) + (round % 3 === 1 ? 180 : 0)
  const count = 3 + Math.min(5, round + Math.floor(level / 2))
  const chain = Array.from({ length: count }, () => fieldCells[Math.floor(random() * fieldCells.length)])
  const flight = level * 105 + round * 65
  const goal = .31 + random() * .43
  const width = Math.max(.05, .15 - level * .013 - round * .009)
  const lanes = shuffled([0, 1, 2], random)
  const freeLane = lanes[0]
  const option = (lane: number) => lane * 4 + 3
  const teammates = [0, 1, 2].map(option)
  const defenders = [lanes[1] * 4 + 2, lanes[2] * 4 + 2, freeLane * 4]
  const show = id === 'keeper' ? signal : id === 'sequence' ? count * 630 : id === 'memory' ?
    mode === 'passes' || mode === 'play' ? spots.length * 650 : mode === 'moved' ? 3000 : 2250 + spots.length * 180 : 0
  const limit = id === 'keeper' ? Math.max(450, 1080 - level * 76 - round * 24) : id === 'vision' ? 3800 - level * 320 :
    id === 'precision' ? 2600 + flight : id === 'sequence' ? Math.min(5600, 2600 + count * 470) : 4300 + spots.length * 230
  return {
    mode, spots, moved, change, keeperTarget, feint, show, limit, chain, goal, width,
    reverse: random() < .5, velocity: 990 - level * 75 - round * 32, teammates, defenders, freeLane,
  }
}

export function memoryScore(input: readonly number[], expected: readonly number[], unordered = false) {
  if (!expected.length) return 0
  const count = input.filter((cell, index) => unordered ? expected.includes(cell) && input.indexOf(cell) === index : expected[index] === cell).length
  return Math.round(100 * count / expected.length)
}

export function keeperScore(hit: boolean, ms: number, window: number) {
  if (!hit || ms < 0 || ms > window) return 0
  return Math.round(100 - clamp(ms / window, 0, 1) * 34)
}

export function precisionMeter(elapsed: number, velocity: number, reverse: boolean) {
  const wave = 1 - Math.abs((elapsed % (velocity * 2)) / velocity - 1)
  return reverse ? 1 - wave : wave
}

export function precisionScore(position: number, target: number, width: number) {
  const distance = Math.abs(position - target)
  return distance <= width ? Math.round(100 - 23 * distance / width) : Math.round(Math.max(0, 57 - distance * 140))
}
