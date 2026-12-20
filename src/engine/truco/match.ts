import { DECK, envido, power, seeded, shuffled, type Card } from './cards'

export type Side = 0 | 1
export type { TrucoTarget as Target } from '../gameplay'
import type { TrucoTarget as Target } from '../gameplay'
export type Raise = 'truco' | 'retruco' | 'valeCuatro'
export type Envido = 'envido' | 'realEnvido' | 'faltaEnvido'
export type Call = Raise | Envido | 'quiero' | 'noQuiero' | 'mazo'
export type Action = Call | 'next' | { card: Card }
export type Played = { side: Side; card: Card }
export type Trick = { lead: Side; plays: [Played, Played]; winner: Side | null }
type Bid = { from: Side; calls: Envido[] }
type TrucoBid = { from: Side; value: 2 | 3 | 4 }
export type Award = { side: Side; points: number; reason: 'envido' | 'mano'; envido?: [number, number] }

export type Match = {
  seed: number; target: Target; number: number; mano: Side; turn: Side; score: [number, number]
  hands: [Card[], Card[]]; table: Played[]; tricks: Trick[]; award: Award[]
  truco: TrucoBid | null; env: Bid | null; envidoClosed: boolean
  stake: number; raiseBy: Side | null; ended: boolean; winner: Side | null
  speech: { side: Side; call: Call } | null
}

export const other = (side: Side): Side => side === 0 ? 1 : 0
const raises = ['truco', 'retruco', 'valeCuatro'] as const
const envCalls = ['envido', 'realEnvido', 'faltaEnvido'] as const
const bidValue = { envido: 2, realEnvido: 3, faltaEnvido: 0 }

function deal(seed: number, target: Target, number: number, score: [number, number], mano: Side): Match {
  const deck = shuffled(DECK, seeded((seed + Math.imul(number + 1, 0x9e3779b9)) >>> 0))
  const hands: [Card[], Card[]] = [[], []]
  for (let i = 0; i < 6; i++) hands[(mano + i) % 2 as Side].push(deck[i])
  return {
    seed, target, number, mano, turn: mano, score, hands, table: [], tricks: [], award: [],
    truco: null, env: null, envidoClosed: false, stake: 1, raiseBy: null,
    ended: false, winner: null, speech: null,
  }
}
export const createMatch = (seed: number, target: Target, mano: Side = 0) => deal(seed, target, 0, [0, 0], mano)
export const visiblePlays = (match: Pick<Match, 'tricks' | 'table'>) => [...match.tricks.flatMap(trick => trick.plays), ...match.table]

export function handWinner(tricks: readonly (Side | null)[], mano: Side): Side | null {
  if (tricks.length < 2) return null
  const [first, second, third] = tricks
  if (first === null && second !== null) return second
  if (first !== null && (second === first || second === null)) return first
  if (tricks.length < 3) return null
  return third ?? first ?? mano
}

export function faltaPoints(target: Target, score: [number, number], winner: Side): number {
  const leading = Math.max(...score)
  const half = Math.floor(target / 2)
  return target <= 15 || leading >= half ? target - leading : half - score[winner]
}

export function actor(match: Match): Side | null {
  if (match.ended || match.winner !== null) return null
  if (match.env) return other(match.env.from)
  if (match.truco) return other(match.truco.from)
  return match.turn
}

export function legalActions(match: Match, side: Side): Action[] {
  if (actor(match) !== side) return []
  if (match.env) {
    const { calls } = match.env
    const last = calls.at(-1)
    const options: Action[] = ['quiero', 'noQuiero']
    if (last === 'envido') {
      if (calls.length === 1) options.push('envido')
      options.push('realEnvido')
    }
    if (last !== 'faltaEnvido') options.push('faltaEnvido')
    return options
  }
  const inEnvidoWindow = !match.envidoClosed && match.tricks.length === 0 &&
    !match.table.some(play => play.side === side) && match.stake === 1
  const options: Action[] = match.truco ? ['quiero', 'noQuiero'] : ['mazo']
  if (inEnvidoWindow && (!match.truco || match.truco.value === 2)) options.push(...envCalls)
  const stake = match.truco?.value ?? match.stake
  if (stake < 4 && (match.truco || match.raiseBy === null || match.raiseBy === side)) options.push(raises[stake - 1])
  if (!match.truco) {
    const played = visiblePlays(match)
    options.push(...match.hands[side].filter(card => !played.some(play => play.card === card)).map(card => ({ card })))
  }
  return options
}

function addPoints(match: Match, award: Award) {
  match.award.push(award)
  match.score[award.side] = Math.min(match.target, match.score[award.side] + award.points)
  if (match.score[award.side] === match.target) {
    match.winner = award.side
    match.ended = true
  }
}

function finishHand(match: Match, side: Side, points: number) {
  addPoints(match, { side, points, reason: 'mano' })
  match.ended = true
}

function answerEnvido(match: Match, accept: boolean, side: Side) {
  const { calls, from } = match.env!
  const points: [number, number] = [envido(match.hands[0]), envido(match.hands[1])]
  const winner = accept ? points[0] === points[1] ? match.mano : points[0] > points[1] ? 0 : 1 : from
  const base = calls.slice(0, accept ? calls.length : -1).reduce((sum, call) => sum + bidValue[call], 0)
  const wager = accept && calls.at(-1) === 'faltaEnvido' ? faltaPoints(match.target, match.score, winner) : Math.max(1, base)
  addPoints(match, { side: winner, reason: 'envido', points: wager, ...(accept ? { envido: points } : {}) })
  match.env = null
  match.envidoClosed = true
  match.speech = { side, call: accept ? 'quiero' : 'noQuiero' }
}

export function play(match: Match, side: Side, action: Action): Match {
  if (action === 'next' && match.ended && match.winner === null) {
    return deal(match.seed, match.target, match.number + 1, [...match.score], other(match.mano))
  }
  if (!legalActions(match, side).some(legal => typeof legal === 'string' ? legal === action :
    typeof action === 'object' && legal.card === action.card)) throw new Error('Esa jugada no está disponible.')
  const next = structuredClone(match)
  if (typeof action === 'object') {
    next.speech = null
    next.table.push({ side, card: action.card })
    next.turn = other(side)
    if (next.table.length < 2) return next
    const [first, second] = next.table
    const difference = power(first.card) - power(second.card)
    const winner = difference === 0 ? null : difference > 0 ? first.side : second.side
    next.tricks.push({ lead: first.side, plays: [first, second], winner })
    next.table = []
    next.turn = winner ?? first.side
    const won = handWinner(next.tricks.map(trick => trick.winner), next.mano)
    if (won !== null) finishHand(next, won, next.stake)
    return next
  }
  next.speech = { side, call: action as Call }
  if (envCalls.includes(action as Envido)) {
    next.env = { from: side, calls: [...next.env?.calls ?? [], action as Envido] }
  } else if (raises.includes(action as Raise)) {
    const value = (raises.indexOf(action as Raise) + 2) as TrucoBid['value']
    if (next.truco) next.stake = next.truco.value
    next.truco = { from: side, value }
  } else if (action === 'mazo') {
    finishHand(next, other(side), next.stake)
  } else if (next.env) {
    answerEnvido(next, action === 'quiero', side)
  } else if (next.truco) {
    if (action === 'noQuiero') finishHand(next, other(side), next.stake)
    else {
      next.stake = next.truco.value
      next.raiseBy = side
    }
    next.truco = null
  }
  return next
}
