import { appendTruco, drillScore, drillTurns, rememberStrike, replayTruco, savePracticeRecord, trucoOdds, trucoSession } from './arcade'
import type { Action } from './truco/match'
import { gameplayOf } from './gameplay'
import { careerShot } from './careerShot'
import type { StrikeDetail } from './shotDifficulty'
import type { Session } from './arcadeModel'
import { currentOpponent, ownScore, recentForm, userMatch } from './competition'
import { eventChoice, eventFor } from './dateEvents'
import { GameError, settleRound } from './game'
import { USER, type Fixture, type Game, type Journey, type Moment, type Prep, type Result, type ShotResult } from './model'
import { clamp, fitnessOf, lineup, matchRates, playFixture, poisson, randomFor, roll, strengths, table, type Random } from './simulation'

const states = ['PRE_MATCH', 'EVENT', 'CHALLENGE', 'MATCH', 'KEY_MOMENT', 'POST_MATCH', 'COMPLETED'] as const
export const stages = states
export const MATCH_KEEPER_ATTEMPTS = 3
type Stage = Journey['state']

function inState<S extends Stage>(game: Game, state: S): Extract<Journey, { state: S }> {
  if (game.journey?.state !== state) throw new GameError('Esta acción no corresponde al momento de la fecha.')
  return game.journey as Extract<Journey, { state: S }>
}

export function matchPreview(game: Game) {
  const fixture = game.schedule[game.round]?.find(match => match.home === USER || match.away === USER)
  const rival = currentOpponent(game)
  if (!fixture || !rival) return undefined
  const rows = table(game)
  const user = rows.findIndex(row => row.id === USER)
  const position = rows.findIndex(row => row.id === rival.id)
  const last = game.schedule.length - game.round
  const gap = Math.min(Math.abs(rows[1].points - rows[user].points), Math.abs(rows.at(-2)!.points - rows[user].points))
  const importance = last <= 3 && gap <= 3 * last ? 'Decisivo' : last <= 5 || game.round === 2 || Math.abs(position - user) <= 2 && game.round >= 6 ? 'Alta' : 'Regular'
  return {
    fixture, rival, position: position + 1, importance, form: recentForm(game, rival.id),
    strengths: strengths(game), injuries: game.players.filter(player => player.injury).length,
    fitness: Math.round(lineup(game).reduce((sum, slot) => sum + fitnessOf(slot.player), 0) / 11),
    previous: [...game.history].reverse().flatMap(season => (season.meetings ?? []).filter(meeting => meeting.rival === rival.name)
      .map(meeting => ({ ...meeting, season: season.season }))).slice(0, 3),
  }
}

export function choosePreparation(game: Game): Prep {
  const preview = matchPreview(game)!
  const { rival, strengths: club, importance, form } = preview
  let choices: Prep['id'][]
  let aspect: Prep['aspect']
  let reason: string
  if ((rival.attack ?? rival.rating) >= club.defense + 4) {
    choices = ['memory', 'keeper', 'sequence']
    aspect = 'defense'
    reason = 'El rival tiene un ataque fuerte. Trabajá la coordinación defensiva.'
  } else if (rival.style === 'Defensivo' || (rival.defense ?? rival.rating) > club.attack + 2) {
    choices = ['vision', 'precision', 'memory']
    aspect = 'attack'
    reason = 'El rival cierra los espacios. Practicá cómo generar una llegada.'
  } else if (preview.fitness < 78 || form.slice(-2).join('') === 'GG') {
    choices = ['sequence', 'memory', 'vision']
    aspect = 'squad'
    reason = 'La concentración y la coordinación pueden pesar en esta fecha.'
  } else {
    choices = ['vision', 'precision', 'sequence', 'memory']
    aspect = 'attack'
    reason = 'Prepará transiciones rápidas para aprovechar los espacios.'
  }
  const preferred = choices.filter(id => id !== game.lastPrep && id !== game.lastMoment)
  const id = preferred[(game.round + game.season + (importance === 'Alta' ? 1 : 0)) % preferred.length]
  const previous = (game.arcade?.recent ?? []).filter(entry => entry.id === id).slice(-3)
  const trend = previous.length >= 2 ? previous.reduce((sum, result) => sum + result.score, 0) / previous.length : 65
  const difficulty = clamp(1 + Math.floor(game.tier / 2) + Number(importance === 'Decisivo') +
    Number(rival.rating >= 77) + (trend > 85 ? 1 : trend < 45 ? -1 : 0), 1, 5)
  const config = gameplayOf(game)
  if (config.mode === 'truco') return { id: 'truco', aspect, difficulty, trucoTarget: config.careerPoints,
    reason: reason + ' Una partida en el vestuario define el impulso de la preparación.' }
  return { id, aspect, reason, difficulty }
}

export function prepareDate(game: Game): Game {
  inState(game, 'PRE_MATCH')
  const event = eventFor(game)
  const config = gameplayOf(game)
  return { ...game, journey: event ? { state: 'EVENT', event, ...(config.mode === 'truco' ? { trucoTarget: config.careerPoints } : {}) } : { state: 'CHALLENGE', prep: choosePreparation(game) } }
}

export function answerDateEvent(game: Game, accept: boolean, mode?: 'auto' | 'played', injected?: Random): Game {
  const { event, trucoTarget, session } = inState(game, 'EVENT')
  const nextInput = { ...game }
  if (trucoTarget && accept) {
    const won = session && replayTruco(session).winner
    if (won == null && mode !== 'auto') throw new GameError('Terminá el truco o elegí la resolución automática.')
    accept = won == null ? randomFor(nextInput, injected)() < trucoOdds(game, session) : won === 0
    if (event === 'fans' && game.funds < 120) accept = false
  }
  const next = eventChoice(nextInput, event, accept)
  next.journey = { state: 'CHALLENGE', prep: choosePreparation(next) }
  return next
}

export function practiceLimit(game: Game) {
  return game.journey?.state === 'KEY_MOMENT' && !game.journey.moment.trucoTarget ? MATCH_KEEPER_ATTEMPTS :
    game.journey?.state === 'CHALLENGE' ? drillTurns(game.journey.prep.id) : 0
}

export function openDateDrill(game: Game, now: number): Game {
  const stage = game.journey
  if (stage?.state !== 'CHALLENGE' && !(stage?.state === 'EVENT' && stage.trucoTarget) &&
    !(stage?.state === 'KEY_MOMENT' && (stage.moment.kind === 'keeper' || stage.moment.trucoTarget))) {
    throw new GameError('No hay un desafío disponible.')
  }
  if (stage.session) return game
  const next = { ...game }
  const target = stage.state === 'CHALLENGE' ? stage.prep.trucoTarget : stage.state === 'EVENT' ? stage.trucoTarget : stage.moment.trucoTarget
  const difficulty = stage.state === 'CHALLENGE' ? stage.prep.difficulty : stage.state === 'KEY_MOMENT' ? stage.moment.difficulty : 2
  const seed = Math.floor(randomFor(next)() * 0x100000000)
  const session: Session = target ? trucoSession(seed, now, target, difficulty, game) : {
    id: stage.state === 'CHALLENGE' ? stage.prep.id : 'keeper', difficulty, seed, started: now, target: 6,
    personality: 'Calculador', actions: [], rounds: [],
  }
  next.journey = { ...stage, session }
  return next
}

export function dateTrucoAction(game: Game, expected: Session, action: Action): Game {
  const stage = game.journey
  if (!(stage?.state === 'CHALLENGE' || stage?.state === 'KEY_MOMENT' || stage?.state === 'EVENT') || !stage.session) return game
  return { ...game, journey: { ...stage, session: appendTruco(stage.session, expected, action) } }
}

export function dateDrillAttempt(game: Game, expected: Session, score: number, reaction: number): Game {
  const stage = game.journey
  if (stage?.state !== 'CHALLENGE' && stage?.state !== 'KEY_MOMENT') return game
  const session = stage.session
  if (!session || session.id === 'truco' || session.started !== expected.started || session.seed !== expected.seed ||
    session.rounds.length !== expected.rounds.length || session.rounds.length >= practiceLimit(game)) return game
  const rounds = [...session.rounds, { score: Math.round(clamp(score)), reaction: Math.round(clamp(reaction, 0, 5000)) }]
  return { ...game, journey: { ...stage, session: { ...session, rounds } } }
}

function saveDrillScore(next: Game, session: Session, now: number, score: number) {
  const result = { score, outcome: score >= 65 ? 'success' : 'miss', duration: Math.round(clamp(now - session.started, 0, 86_400_000)) } as const
  const saved = savePracticeRecord(next, session.id, result)
  return { ...saved, arcade: { ...saved.arcade!, recent: [...saved.arcade!.recent, { id: session.id, score }].slice(-12) } }
}

export function finishPreparation(game: Game, mode: 'auto' | 'played', now = 0, injected?: Random): Game {
  const { prep, session } = inState(game, 'CHALLENGE')
  let next = { ...game }
  let score: number
  const winner = session?.id === 'truco' ? replayTruco(session).winner : null
  if (session && winner !== null) {
    score = winner === 0 ? 94 : 28
    next = saveDrillScore(next, session, now, score)
  } else if (session && session.id !== 'truco' && session.rounds.length === practiceLimit(game)) {
    score = drillScore(session.rounds)
    next = saveDrillScore(next, session, now, score)
  } else if (prep.trucoTarget && mode === 'auto') {
    score = randomFor(next, injected)() < trucoOdds(game, session) ? 70 : 27
  } else {
    if (mode === 'played') throw new GameError('Todavía quedan jugadas de preparación.')
    const { attack, defense } = strengths(game)
    const relevant = prep.aspect === 'attack' ? attack : prep.aspect === 'defense' ? defense : (attack + defense) / 2
    const rng = randomFor(next, injected)
    score = Math.round(clamp(45 + (relevant - 48) * .43 + (game.morale - 60) * .20 +
      (matchPreview(game)!.fitness - 90) * .36 - prep.difficulty * 3 + (rng() - .5) * 32, 12, 85))
  }
  next.lastPrep = prep.id
  next.journey = { state: 'MATCH', prep, score }
  return next
}

function prepEffects(prep: Prep, score: number) {
  const effect = score * .036
  return { attack: prep.aspect === 'defense' ? 0 : effect, defense: prep.aspect === 'attack' ? 0 : effect }
}

function shotKind(game: Game, ownRate: number, rivalRate: number): Moment['kind'] {
  if (game.round === 0 && !game.lastMoment) return 'penalty'
  const defended = rivalRate > ownRate + .15 || game.style === 'Defensivo'
  const choices: Moment['kind'][] = defended ? ['keeper', 'freeKick', 'penalty'] :
    game.style === 'Posesión' ? ['freeKick', 'penalty', 'keeper'] : ['penalty', 'freeKick', 'keeper']
  return choices.find(kind => kind !== game.lastMoment && kind !== game.lastPrep)!
}

function playSegment(fixture: Fixture, { home, away }: { home: number; away: number }, rng: Random, portion = 1): Result {
  return { ...fixture, homeGoals: poisson(rng, home * portion), awayGoals: poisson(rng, away * portion) }
}

function creditGoals(game: Game, result: Result, rng: Random) {
  const starters = lineup(game).map(slot => slot.player)
  const weight = { ARQ: 0, DEF: 1, MED: 4, DEL: 10 }
  const pool = starters.flatMap(player => Array.from({ length: weight[player.position] + Number(player.rating >= 66 && player.position !== 'ARQ') }, () => player))
  const helpers = starters.flatMap(player => Array.from({ length: player.position === 'MED' ? 3 : player.position !== 'ARQ' ? 1 : 0 }, () => player))
  return Array.from({ length: ownScore(result).gf }, () => {
    const scorer = pool[roll(rng, 0, pool.length - 1)]
    const available = helpers.filter(player => player.id !== scorer.id)
    const assist = available.length && rng() < .72 ? available[roll(rng, 0, available.length - 1)] : undefined
    return { id: scorer.id, name: scorer.name, assist: assist ? { id: assist.id, name: assist.name } : undefined }
  })
}

function postMatch(game: Game, prep: Prep, score: number, own: Result, others: Result[], rng: Random,
  occasion?: Extract<Journey, { state: 'POST_MATCH' }>['occasion']) {
  const indexed = new Map([...others, { ...own, credits: creditGoals(game, own, rng) }].map(result => [result.home, result]))
  game.journey = { state: 'POST_MATCH', prep, score, results: game.schedule[game.round].map(fixture => indexed.get(fixture.home)!), occasion }
  return game
}

export function simulateDate(game: Game, injected?: Random): Game {
  const { prep, score } = inState(game, 'MATCH')
  const next = { ...game }
  const rng = randomFor(next, injected)
  const round = next.schedule[next.round]
  const own = userMatch(round)
  const atHome = own.home === USER
  const rates = matchRates(next, own, prepEffects(prep, score))
  const others = round.filter(fixture => fixture !== own).map(fixture => playFixture(next, fixture, rng))
  const preview = matchPreview(next)!
  if (next.arcade) {
    const { transfer: _transfer, facility: _facility, boost: _boost, active, ...arcade } = next.arcade
    next.arcade = { ...arcade, active: active?.offer ? undefined : active }
  }
  const special = next.round === 0 || rng() < (preview.importance === 'Decisivo' ? .62 : .44)
  if (!special) return postMatch(next, prep, score, playSegment(own, rates, rng), others, rng)
  const ownRate = atHome ? rates.home : rates.away
  const rivalRate = atHome ? rates.away : rates.home
  const kind = shotKind(next, ownRate, rivalRate)
  const difficulty = clamp(prep.difficulty + Number(preview.rival.rating >= 85), 1, 5)
  const rateAdjustment = (ownRate - rivalRate) * .064 + (preview.fitness - 85) * .004 + (next.morale - 60) * .002
  const chance = kind === 'penalty' ? clamp(.68 + rateAdjustment, .43, .88) :
    kind === 'freeKick' ? clamp(.34 + rateAdjustment, .16, .58) : clamp(.53 + rateAdjustment, .24, .82)
  const minute = preview.importance === 'Decisivo' ? roll(rng, 77, 90) : roll(rng, 55, 86)
  // Reserve the expectation for this chance from open play before drawing any goals for this match.
  const shooterHome = kind === 'keeper' ? !atHome : atHome
  rates[shooterHome ? 'home' : 'away'] = Math.max(.18, rates[shooterHome ? 'home' : 'away'] - (kind === 'keeper' ? 1 - chance : chance))
  const partial = playSegment(own, rates, rng, minute / 90)
  const config = gameplayOf(game)
  const setup = config.mode !== 'truco' && kind !== 'keeper' ?
    careerShot(game, kind, partial, minute, (next.seed ^ 0xc8ab3871) >>> 0, preview.importance === 'Decisivo') : undefined
  next.journey = {
    state: 'KEY_MOMENT', prep, score, others, rateHome: rates.home, rateAway: rates.away, partial,
    moment: { kind, atHome, difficulty, minute, chance, setup, trucoTarget: config.mode === 'truco' ? config.careerPoints : undefined },
  }
  next.lastMoment = kind
  return next
}

export function lockMomentShot(game: Game, shot: ShotResult, strike?: StrikeDetail): Game {
  const stage = inState(game, 'KEY_MOMENT')
  if (stage.moment.kind === 'keeper' || stage.moment.trucoTarget || stage.moment.shot || strike && strike.outcome !== shot) throw new GameError('El remate ya quedó resuelto.')
  return { ...game, journey: { ...stage, moment: { ...stage.moment, shot, strike } } }
}

export function resolveMoment(game: Game, mode: 'auto' | 'played', now = 0, injected?: Random): Game {
  const { prep, score, partial, others, moment, rateHome, rateAway, session } = inState(game, 'KEY_MOMENT')
  let next = { ...game }
  const fraction = (90 - moment.minute) / 90
  const rng = randomFor(next, injected)
  let won: boolean
  if (moment.trucoTarget) {
    const winner = session ? replayTruco(session).winner : null
    if (winner === null && mode !== 'auto') throw new GameError('Terminá el truco para resolver la ocasión.')
    won = winner === null ? rng() < trucoOdds(game, session, moment.chance) : winner === 0
  } else if (moment.kind === 'keeper' && session && session.rounds.length === MATCH_KEEPER_ATTEMPTS) {
    const points = drillScore(session.rounds)
    won = points >= 55
    // Advance this same state after updating the record so RNG draws remain in its final object.
    const saved = saveDrillScore(next, session, now, points)
    next.arcade = saved.arcade
  } else if (moment.shot) {
    won = moment.shot === 'goal'
    if (moment.strike && moment.kind !== 'keeper') next.arcade = rememberStrike(next, moment.kind, moment.strike)
  }
  else {
    if (mode === 'played') throw new GameError('La ocasión todavía no se resolvió.')
    won = rng() < moment.chance
  }
  const homeScores = moment.kind === 'keeper' ? !won && !moment.atHome : won && moment.atHome
  const awayScores = moment.kind === 'keeper' ? !won && moment.atHome : won && !moment.atHome
  const tail = playSegment(partial, { home: rateHome, away: rateAway }, rng, fraction)
  const final = { ...partial, homeGoals: partial.homeGoals + Number(homeScores) + tail.homeGoals,
    awayGoals: partial.awayGoals + Number(awayScores) + tail.awayGoals }
  return postMatch(next, prep, score, final, others, rng, moment.kind === 'keeper' ? won ? 'save' : 'conceded' : won ? 'goal' : 'miss')
}

export function finalizeDate(game: Game, injected?: Random): Game {
  const { results, score, occasion } = inState(game, 'POST_MATCH')
  const next = structuredClone(game)
  settleRound(next, results, randomFor(next, injected))
  next.journey = { state: 'COMPLETED', score, occasion }
  return next
}

export function nextDate(game: Game): Game {
  inState(game, 'COMPLETED')
  if (game.round >= game.schedule.length) throw new GameError('La temporada ya terminó.')
  return { ...game, journey: { state: 'PRE_MATCH' } }
}

export function fastDate(game: Game, injected?: Random, now = 0): Game {
  if (!game.journey) throw new GameError('Esta partida usa el calendario anterior.')
  if (game.journey.state === 'COMPLETED') throw new GameError('Abrí la próxima fecha antes de avanzar.')
  let next = game
  while (next.journey?.state !== 'COMPLETED') {
    switch (next.journey?.state) {
      case 'PRE_MATCH': next = prepareDate(next); break
      case 'EVENT': next = answerDateEvent(next, next.journey.event === 'fans' ? next.funds >= 120 : true, 'auto', injected); break
      case 'CHALLENGE': next = finishPreparation(next, 'auto', now, injected); break
      case 'MATCH': next = simulateDate(next, injected); break
      case 'KEY_MOMENT': next = resolveMoment(next, 'auto', now, injected); break
      case 'POST_MATCH': next = finalizeDate(next, injected); break
      default: throw new GameError('La fecha perdió su estado.')
    }
  }
  return next
}
