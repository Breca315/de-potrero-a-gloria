import { DECK, envido, power, shuffled, type Card } from './cards'
import { handWinner, legalActions, other, visiblePlays, type Action, type Match, type Played, type Side, type Trick } from './match'

export const PERSONALITIES = ['Conservador', 'Agresivo', 'Mentiroso', 'Calculador', 'Impredecible'] as const
export type Personality = typeof PERSONALITIES[number]
const styles = {
  Conservador: { raise: .83, accept: .53, env: .84, bluff: .01, noise: .02 },
  Agresivo: { raise: .60, accept: .36, env: .63, bluff: .11, noise: .06 },
  Mentiroso: { raise: .71, accept: .44, env: .74, bluff: .32, noise: .08 },
  Calculador: { raise: .75, accept: .46, env: .78, bluff: .03, noise: .01 },
  Impredecible: { raise: .69, accept: .43, env: .72, bluff: .16, noise: .25 },
}

export type Observation = Pick<Match, 'mano' | 'turn' | 'table' | 'tricks' | 'score' | 'target' | 'stake' | 'env' | 'truco'> & {
  side: Side; hand: readonly Card[]; actions: readonly Action[]
}

export function observe(match: Match, side: Side): Observation {
  const { mano, turn, tricks, table, score, target, stake, env, truco } = match
  return { side, hand: match.hands[side], actions: legalActions(match, side), mano, turn, tricks, table, score, target, stake, env, truco }
}

function trickOutcomes(tricks: readonly Trick[]) {
  return tricks.map(trick => trick.winner)
}

function canWin(hands: readonly [Card[], Card[]], turn: Side, table: readonly Played[], tricks: readonly (Side | null)[], mano: Side, side: Side): boolean {
  const winner = handWinner(tricks, mano)
  if (winner !== null) return winner === side
  if (!hands[turn].length) return mano === side
  const outcomes = hands[turn].map(card => simulateCard(hands, turn, { side: turn, card }, table, tricks, mano, side))
  return turn === side ? outcomes.some(Boolean) : outcomes.every(Boolean)
}

function simulateCard(hands: readonly [Card[], Card[]], turn: Side, move: Played, table: readonly Played[], tricks: readonly (Side | null)[], mano: Side, side: Side) {
  const remaining: [Card[], Card[]] = [[...hands[0]], [...hands[1]]]
  remaining[turn] = remaining[turn].filter(card => card !== move.card)
  const lead = table[0]
  if (!lead) return canWin(remaining, other(turn), [move], tricks, mano, side)
  const delta = power(move.card) - power(lead.card)
  const result = delta === 0 ? null : delta > 0 ? turn : lead.side
  return canWin(remaining, result ?? lead.side, [], [...tricks, result], mano, side)
}

export function assess(view: Observation, random: () => number, samples = 28) {
  const played = visiblePlays(view)
  const known = played.filter(play => play.side !== view.side).map(play => play.card)
  const unknown = DECK.filter(card => !view.hand.includes(card) && !known.includes(card))
  const cards = view.hand.filter(card => !played.some(play => play.card === card))
  const tricks = trickOutcomes(view.tricks)
  const cardWins = new Map(cards.map(card => [card, 0]))
  const envidoScore = envido(view.hand)
  let win = 0
  let envWin = 0
  for (let i = 0; i < samples; i++) {
    const hidden = shuffled(unknown, random).slice(0, 3 - known.length)
    const hands: [Card[], Card[]] = view.side === 0 ? [cards, hidden] : [hidden, cards]
    const opponent = envido([...known, ...hidden])
    envWin += Number(envidoScore > opponent || envidoScore === opponent && view.mano === view.side)
    if (view.turn === view.side) {
      let won = false
      for (const card of cards) {
        const wins = simulateCard(hands, view.side, { side: view.side, card }, view.table, tricks, view.mano, view.side)
        if (wins) cardWins.set(card, cardWins.get(card)! + 1)
        won ||= wins
      }
      win += Number(won)
    } else {
      win += Number(canWin(hands, view.turn, view.table, tricks, view.mano, view.side))
    }
  }
  return { win: win / samples, envWin: envWin / samples, envidoScore, cardWins }
}

export function choose(view: Observation, personality: Personality, random: () => number): Action {
  const { actions } = view
  if (!actions.length) throw new Error('El rival no tiene turno.')
  if (actions.length === 1) return actions[0]
  const { win, envWin, envidoScore, cardWins } = assess(view, random)
  const style = styles[personality]
  const jitter = (random() - .5) * style.noise
  const behind = (view.score[other(view.side)] - view.score[view.side]) / view.target
  const danger = view.score[other(view.side)] + (view.truco?.value ?? 2) >= view.target
  const guard = danger ? .12 : 0
  const bluff = random() < style.bluff && !danger
  const envidoRaise = actions.includes('faltaEnvido') && envWin > .96 && envidoScore >= 31 &&
    (behind > .32 || view.score[view.side] + 3 >= view.target)
  if (view.env) {
    if (envidoRaise) return 'faltaEnvido'
    if (actions.includes('realEnvido') && envWin + jitter > .86) return 'realEnvido'
    const risk = view.env.calls.includes('faltaEnvido') ? .19 : .07
    return envWin + jitter > style.accept + risk + guard - behind * .10 ? 'quiero' : 'noQuiero'
  }
  if (actions.includes('envido') && (envWin + jitter > style.env + guard || bluff && envidoScore >= 25)) {
    return envidoRaise ? 'faltaEnvido' : envidoScore >= 31 && envWin > .88 ? 'realEnvido' : 'envido'
  }
  const raise = actions.find(action => action === 'truco' || action === 'retruco' || action === 'valeCuatro')
  if (raise && (win + jitter > style.raise + guard - behind * .14 || bluff && win > .15 && (view.stake <= 2 || win > .42))) return raise
  if (view.truco) return win + jitter > style.accept + guard - behind * .14 ? 'quiero' : 'noQuiero'
  const cards = actions.filter((action): action is { card: Card } => typeof action === 'object')
  if (!cards.length) return actions[0]
  // Prefer saving the stronger card when two choices have comparable odds.
  const scored = cards.map(action => ({ action, score: (cardWins.get(action.card) ?? 0) - power(action.card) * .065 +
    (random() - .5) * style.noise * 6 }))
  return scored.sort((a, b) => b.score - a.score)[0].action
}
