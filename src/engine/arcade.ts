import type { StrikeDetail } from './shotDifficulty'
import { resultSchema, emptyArcade, type ArcadeId, type ArcadeResult, type Offer, type Session } from './arcadeModel'
import { gameplayOf } from './gameplay'
import { clamp, fitnessOf, lineup } from './simulation'
import type { Game } from './model'
import { randomFor, type Random } from './simulation'
import { FACILITIES } from '../data/league'
import { actor, createMatch, play, type Action, type Match } from './truco/match'
import { PERSONALITIES } from './truco/rival'

export const DRILL_IDS = ['memory', 'keeper', 'vision', 'sequence', 'precision'] as const
export type DrillId = typeof DRILL_IDS[number]
export const isDrill = (id: ArcadeId): id is DrillId => DRILL_IDS.some(drill => drill === id)
export const drillTurns = (id: ArcadeId) => id === 'keeper' ? 6 : id === 'memory' ? 3 : id === 'precision' ? 5 : 4
export const drillScore = (rounds: Session['rounds']) => Math.round(rounds.reduce((sum, round) => sum + round.score, 0) / Math.max(1, rounds.length))

export function replayTruco(session: Session): Match {
  return session.actions.reduce((match, action) => {
    if (typeof action === 'number' && action >= 40) throw new Error('La carta no existe.')
    const side = actor(match)
    if (side === null && action !== 'next') throw new Error('La mano ya terminó.')
    if (side === 1 && action === 'next') throw new Error('La mano sigue en curso.')
    return play(match, side ?? 0, typeof action === 'number' ? { card: action } : action)
  }, createMatch(session.seed, session.target))
}

export function difficulty(game: Game, id: ArcadeId, importance = 0) {
  const last = game.arcade?.recent.filter(entry => entry.id === id).slice(-4) ?? []
  const average = last.reduce((total, entry) => total + entry.score, 0) / (last.length || 1)
  const form = last.length < 2 ? 0 : average > 82 ? 1 : average < 50 ? -1 : 0
  const match = game.schedule[game.round]?.find(fixture => fixture.home === 'club' || fixture.away === 'club')
  const strength = game.opponents.find(team => team.id === (match?.home === 'club' ? match.away : match?.home))?.rating ?? 50
  return clamp(1 + Math.floor(game.tier / 2) + importance + Number(strength >= 79) + form, 1, 5)
}

const defenseDrills = ['keeper', 'memory', 'sequence'] as const
const attackDrills = ['vision', 'precision', 'memory'] as const

function careerOffers(game: Game): Offer[] {
  if (game.pending || game.round === game.schedule.length || game.journey && !['PRE_MATCH', 'COMPLETED', 'EVENT'].includes(game.journey.state)) return []
  const { season } = game
  const round = game.journey ? [0, 3, -1, 9, 11, 14, 17].indexOf(game.round) : game.round
  const active = (id: ArcadeId, reward: Offer['reward'], title: string, text: string, subject?: string): Offer => ({
    key: [season, game.round, reward, subject].filter(value => value !== undefined).join('-'),
    difficulty: difficulty(game, id, Number(round >= 5)), id, title, text, reward, subject,
  })
  const items: Offer[] = []
  if (round === 0) {
    const featured = [...game.market].sort((a, b) => b.rating - a.rating || a.id.localeCompare(b.id))[0]
    const alreadyNegotiated = game.arcade?.used.some(key => key.startsWith(season + '-0-transfer-'))
    if (featured && !alreadyNegotiated) items.push(active('truco', 'transfer', 'El representante de ' + featured.name,
      'Si ganás, el pase queda con 15% de descuento hasta la próxima fecha. Podés negociar como siempre.', featured.id))
  }
  if ((round === 1 && season % 2 === 1) || round === 4) {
    const facility = (Object.keys(game.facilities) as (keyof Game['facilities'])[])
      .filter(key => game.facilities[key] < 5).sort((a, b) => game.facilities[a] - game.facilities[b])[0]
    const renewal = game.players.find(player => player.loan === season && !player.renewed)
    if (round === 4 && renewal) items.push(active('truco', 'renewal', 'Renovación de ' + renewal.name,
      'Si ganás, el representante extiende el préstamo por una temporada. Si perdés, conserva el vencimiento actual.', renewal.id))
    else if (round === 1 && facility) items.push(active('truco', 'facility', FACILITIES[facility].name + ' · Mano a mano',
      'El contratista ofrece 10% de descuento en la próxima mejora si ganás. Válido hasta la próxima fecha.', facility))
    else if (round === 4 && season % 2 === 0) items.push(active('truco', 'sponsor', 'El patrocinador del barrio',
      'Si ganás, el patrocinador suma 5 de hinchada para el club. Podés seguir sin jugar.'))
  }
  if (!game.journey && (round === 2 || round === 6)) {
    const choices = round === 2 ? attackDrills : defenseDrills
    const lastId = game.arcade?.recent.filter(entry => isDrill(entry.id)).at(-1)?.id
    const preferred = round === 2 && season === 1 ? 'memory' : round === 6 && season === 1 ? 'keeper' : choices[(season + game.tier) % choices.length]
    const id = preferred === lastId ? choices.find(option => option !== lastId)! : preferred
    items.push(active(id, round === 2 ? 'attack' : 'defense', round === 2 ? 'Prepará la próxima fecha' : 'Última práctica de arquero',
      round === 2 ? 'Un buen resultado suma 2 de ataque en el próximo partido.' : 'Un buen resultado suma 2 de defensa en el próximo partido.'))
  }
  if (round === 3 && season % 4 === 0) items.push(active('truco', 'squad', 'Desafío del técnico rival',
    'Si ganás, tu equipo sale con +2 de rendimiento al próximo partido.'))
  if (round === 5 && (season % 4 === 1 || season % 4 === 2)) items.push(season % 4 === 2 ?
    active('truco', 'board', 'Reunión con la directiva', 'Ganar suma 5 de apoyo de la directiva. Si perdés, el apoyo se mantiene.') :
    active('truco', 'squad', 'Una mano en el vestuario', 'Ganar suma 2 de rendimiento colectivo para el próximo partido.'))
  return items.filter(item => !game.arcade?.used.includes(item.key))
}

export function offers(game: Game): Offer[] {
  const mode = gameplayOf(game).mode
  return careerOffers(game).map(offer => {
    if (mode === 'truco') return { ...offer, id: 'truco' }
    if (mode === 'sports' && offer.id === 'truco') {
      const id = offer.reward === 'transfer' || offer.reward === 'facility' ? 'precision' :
        offer.reward === 'sponsor' || offer.reward === 'renewal' ? 'vision' : 'memory'
      return { ...offer, id, text: offer.text.replace('Si ganás', 'Si superás el ejercicio').replace('si ganás', 'si superás el ejercicio')
        .replace('Si perdés', 'Si no lo superás').replace('Ganar suma', 'Superar el ejercicio suma') }
    }
    return offer
  })
}

export function trucoSession(seed: number, started: number, target: Session['target'], difficulty: number, game: Game): Session {
  return {
    id: 'truco', seed: seed >>> 0, started, target, difficulty, actions: [], rounds: [],
    personality: PERSONALITIES[(game.season - 1 + game.round + difficulty - 1) % PERSONALITIES.length],
  }
}

export function appendTruco(session: Session, expected: Session, action: Action): Session {
  if (session.id !== 'truco' || session.started !== expected.started || session.seed !== expected.seed ||
    session.actions.length !== expected.actions.length) return session
  const match = replayTruco(session)
  play(match, actor(match) ?? 0, action)
  return { ...session, actions: [...session.actions, typeof action === 'object' ? action.card : action] }
}

export function trucoOdds(game: Game, session?: Session, base = .53) {
  const fitness = lineup(game).reduce((sum, slot) => sum + fitnessOf(slot.player), 0) / 11
  const match = session ? replayTruco(session) : undefined
  const lead = match ? (match.score[0] - match.score[1]) / match.target : 0
  return clamp(base + (game.morale - 65) * .003 + (fitness - 85) * .002 + lead * .32, .15, .87)
}

export function startSession(game: Game, id: ArcadeId, seed: number, started: number, configuration?: {
  key?: string; target?: Session['target']; personality?: Session['personality']; level?: number
}): Game {
  if (game.arcade?.active) throw new Error('Ya hay un minijuego en curso.')
  const offer = configuration?.key ? offers(game).find(item => item.key === configuration.key && item.id === id) : undefined
  if (configuration?.key && !offer) throw new Error('El desafío ya no está disponible.')
  const level = offer?.difficulty ?? clamp(configuration?.level ?? difficulty(game, id), 1, 5)
  const active: Session = {
    id, seed: seed >>> 0, started, difficulty: level, target: offer ? gameplayOf(game).careerPoints : configuration?.target ?? gameplayOf(game).practicePoints,
    personality: offer ? PERSONALITIES[(game.season - 1 + game.round + level - 1) % PERSONALITIES.length] :
      configuration?.personality ?? 'Calculador', offer, actions: [], rounds: [],
  }
  return { ...game, arcade: { ...game.arcade ?? emptyArcade(), active } }
}

export function dismissOffer(game: Game, key: string): Game {
  if (game.arcade?.active?.offer?.key === key || !offers(game).some(offer => offer.key === key)) return game
  const arcade = game.arcade ?? emptyArcade()
  return { ...game, arcade: { ...arcade, used: [...arcade.used, key].slice(-40) } }
}

export function changeSession(game: Game, session: Session, change: { action: Action } | { score: number; reaction: number }): Game {
  const active = game.arcade?.active
  if (!active || active.seed !== session.seed || active.started !== session.started ||
    active.actions.length !== session.actions.length || active.rounds.length !== session.rounds.length) return game
  if ('action' in change) {
    if (active.id !== 'truco') throw new Error('No hay una mano en curso.')
    return { ...game, arcade: { ...game.arcade!, active: appendTruco(active, session, change.action) } }
  }
  if (!isDrill(active.id) || active.rounds.length >= drillTurns(active.id)) throw new Error('La práctica ya terminó.')
  const round = { score: Math.round(clamp(change.score)), reaction: Math.round(clamp(change.reaction, 0, 5000)) }
  return { ...game, arcade: { ...game.arcade!, active: { ...active, rounds: [...active.rounds, round] } } }
}

export function finishSession(game: Game, session: Session, result: ArcadeResult, automatic?: { rng?: Random }): Game {
  const active = game.arcade?.active
  if (!active || active.started !== session.started || active.seed !== session.seed || active.id !== session.id) return game
  const validated = resultSchema.parse(result)
  const next = { ...game, arcade: { ...game.arcade!, active: undefined } }
  if (automatic) {
    if (!active.offer) throw new Error('La resolución automática es para los desafíos de carrera.')
    const match = active.id === 'truco' ? replayTruco(active) : undefined
    const won = match?.winner != null ? match.winner === 0 : randomFor(next, automatic.rng)() < trucoOdds(game, match ? active : undefined)
    validated.outcome = won ? 'success' : 'miss'
  }
  if (!automatic && validated.outcome !== 'skip') {
    if (active.id === 'truco') {
      const match = replayTruco(active)
      if (match.winner === null) throw new Error('Terminá la partida de truco para guardar el resultado.')
      validated.score = match.winner === 0 ? 100 : Math.round(match.score[0] / match.target * 75)
      validated.outcome = match.winner === 0 ? 'success' : 'miss'
    } else if (isDrill(active.id)) {
      if (active.rounds.length !== drillTurns(active.id)) throw new Error('Todavía quedan jugadas.')
      validated.score = drillScore(active.rounds)
      validated.outcome = validated.score >= 65 ? 'success' : 'miss'
    }
  }
  const arcade = game.arcade!
  if (active.offer) {
    const offer = careerOffers(game).find(item => item.key === active.offer?.key)
    next.arcade.used = [...arcade.used, active.offer.key].slice(-40)
    if (offer && validated.outcome === 'success') {
      if (offer.reward === 'transfer') next.arcade.transfer = offer.subject
      if (offer.reward === 'facility') next.arcade.facility = offer.subject
      if (offer.reward === 'board') next.board = clamp(next.board + 5)
      if (offer.reward === 'sponsor') next.fans = clamp(next.fans + 5)
      if (offer.reward === 'renewal') next.players = game.players.map(player => player.id === offer.subject ?
        { ...player, loan: game.season + 1, renewed: true } : player)
      if (offer.reward === 'attack' || offer.reward === 'defense' || offer.reward === 'squad') next.arcade.boost = offer.reward
    }
  }
  if (!automatic && validated.outcome !== 'skip') {
    const previous = arcade.records[active.id]
    if (!previous || validated.score > previous.score) next.arcade.records = { ...arcade.records, [active.id]: validated }
    next.arcade.recent = [...arcade.recent, { id: active.id, score: validated.score }].slice(-12)
  }
  return next
}

export function savePracticeRecord(game: Game, id: ArcadeId, result: ArcadeResult): Game {
  const arcade = game.arcade ?? emptyArcade()
  const record = resultSchema.parse(result)
  if (record.score <= (arcade.records[id]?.score ?? -1)) return game
  return { ...game, arcade: { ...arcade, records: { ...arcade.records, [id]: record } } }
}

export function rememberStrike(game: Game, id: 'penalty' | 'freeKick', strike: StrikeDetail) {
  const score = { perfect: 100, good: 82, loose: 48, miss: 16 }[strike.quality]
  const arcade = game.arcade ?? emptyArcade()
  return { ...arcade, recent: [...arcade.recent, { id, score }].slice(-12) }
}
