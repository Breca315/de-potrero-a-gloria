import { appendTruco, rememberStrike, replayTruco, trucoOdds, trucoSession } from './arcade'
import type { Session } from './arcadeModel'
import { careerShot } from './careerShot'
import { gameplayOf } from './gameplay'
import type { StrikeDetail } from './shotDifficulty'
import type { Action } from './truco/match'
import { FACILITIES, FAMILY, GIVEN, POSITIONS, STAFF, TIERS } from '../data/league'
import { profileSchema, USER, type Facility, type Game, type Player, type Position, type Profile, type ShotResult } from './model'
import { clamp, fitnessOf, lineup, playFixture, randomFor, roll, table, type Random } from './simulation'

import { buildLeague, currentMeetings, formatSize, goalPlace, hasModernSeason, zone } from './competition'

export class GameError extends Error {}

function player(id: string, position: Position, age: number, rating: number, potential: number, rng: Random): Player {
  return {
    id, position, age, rating, potential, morale: 65,
    name: GIVEN[roll(rng, 0, GIVEN.length - 1)] + ' ' + FAMILY[roll(rng, 0, FAMILY.length - 1)],
    value: Math.max(220, (rating - 24) * 65 + (potential - rating) * 45 - (age - 21) * 25),
  }
}

function prepareLeague(game: Game, rng: Random, legacy = false) {
  buildLeague(game, rng, legacy)
  refreshMarket(game, rng)
}

function refreshMarket(game: Game, rng: Random) {
  game.approached = []
  game.market = Array.from({ length: 8 }, (_, index) => {
    const rating = roll(rng, 54, 68) + game.tier * 4
    return player(
      'mercado-' + game.season + '-' + game.round + '-' + index,
      POSITIONS[index % POSITIONS.length], roll(rng, 17, 32), rating, Math.min(99, rating + roll(rng, 3, 13)), rng,
    )
  })
}

export function createGame(profile: Profile, seed = Math.floor(Math.random() * 0x100000000), injected?: Random, format: 8 | 20 = 20): Game {
  const game: Game = {
    version: format === 8 ? 1 : 2, seed: seed >>> 0, profile: profileSchema.parse(profile),
    season: 1, tier: 0, round: 0, funds: 9500, morale: 65, board: 65, fans: 45, prestige: 10,
    objective: format === 8 ? 'Top 4' : 'Top 8', staff: 'Barrio', shape: '4-4-2', style: 'Equilibrado',
    facilities: { estadio: 1, cantera: 1, entrenamiento: 1 },
    players: [], preferred: [], market: [], approached: [], opponents: [],
    schedule: [], results: [], pending: null, event: null, history: [],
    ledger: [{ label: 'Presupuesto fundacional', amount: 9500, season: 1 }],
  }
  const rng = randomFor(game, injected)
  const positions: Position[] = ['ARQ', ...Array<Position>(5).fill('DEF'), ...Array<Position>(5).fill('MED'), ...Array<Position>(3).fill('DEL'), 'ARQ']
  game.players = positions.map((position, index) => {
    const rating = roll(rng, 47, 62)
    return player('fundador-' + index, position, roll(rng, 17, 32), rating, rating + roll(rng, 5, 18), rng)
  })
  prepareLeague(game, rng, format === 8)
  return game
}

export function transaction(game: Game, label: string, amount: number) {
  if (game.funds + amount < 0) throw new GameError('No te alcanza el presupuesto para esta operación.')
  game.funds += amount
  game.ledger.push({ label, amount, season: game.season })
}

function beforeMatch(game: Game) {
  if (game.pending || game.journey?.state === 'KEY_MOMENT' || game.journey?.state === 'POST_MATCH') throw new GameError('Primero cerrá el partido en curso.')
}

type Settings = Partial<Pick<Game, 'shape' | 'style' | 'objective' | 'preferred'>>

export function setTactics(game: Game, settings: Settings): Game {
  beforeMatch(game)
  if (settings.objective && game.round !== 0) throw new GameError('El objetivo se elige antes de la primera fecha.')
  if (settings.preferred?.some(id => !game.players.some(p => p.id === id))) throw new GameError('Hay jugadores que no forman parte del plantel.')
  const goal = settings.objective
  if (game.journey && (goal === 'Top 6' || goal === 'Ser campeón' && game.tier < TIERS.length - 1 ||
    goal === 'Ascender' && game.tier === TIERS.length - 1)) throw new GameError('Ese objetivo no corresponde a esta categoría.')
  return { ...game, ...settings }
}

export function changeStaff(game: Game, staff: Game['staff']) {
  beforeMatch(game)
  if (game.staff === staff) return game
  const next = structuredClone(game)
  transaction(next, 'Cuerpo técnico · ' + staff, -STAFF[staff].cost)
  next.staff = staff
  return next
}

export const facilityCost = (game: Game, facility: Facility) =>
  Math.ceil(FACILITIES[facility].base * game.facilities[facility] * (game.arcade?.facility === facility ? .9 : 1))
export function upgrade(game: Game, facility: Facility) {
  beforeMatch(game)
  if (game.facilities[facility] >= 5) throw new GameError('Llegaste al nivel máximo.')
  const next = structuredClone(game)
  transaction(next, 'Mejora · ' + FACILITIES[facility].name, -facilityCost(game, facility))
  next.facilities[facility]++
  if (next.arcade?.facility === facility) delete next.arcade.facility
  return next
}

export const OFFERS = { 80: 0.40, 90: 0.73, 100: 1 } as const
export const salePrice = (player: Player) => Math.floor(player.value * 0.76)
export const offerPrice = (player: Player, percent: number) => Math.ceil(player.value * percent / 100)
export const transferPrice = (game: Game, player: Player, offer: keyof typeof OFFERS | 'loan') =>
  offerPrice(player, offer === 'loan' ? 30 : offer === 100 && game.arcade?.transfer === player.id ? 85 : offer)
export function sign(game: Game, id: string, offer: keyof typeof OFFERS | 'loan', injected?: Random) {
  beforeMatch(game)
  const target = game.market.find(p => p.id === id)
  if (!target) throw new GameError('El jugador ya no está disponible.')
  if (game.players.length >= 30) throw new GameError('El plantel admite hasta 30 jugadores.')
  if (offer !== 'loan' && offer !== 100 && game.approached.includes(id)) throw new GameError('Ya negociaste con este club. Podés pagar el precio completo o pedir un préstamo.')
  const price = transferPrice(game, target, offer)
  if (price > game.funds) throw new GameError('No te alcanza el presupuesto para esta operación.')
  const next = structuredClone(game)
  const accepted = offer === 'loan' || randomFor(next, injected)() < OFFERS[offer]
  if (!accepted) {
    next.approached.push(id)
    return { game: next, message: 'Rechazaron la oferta. El dinero sigue en tu presupuesto.' }
  }
  transaction(next, (offer === 'loan' ? 'Préstamo · ' : 'Fichaje · ') + target.name, -price)
  next.players.push({ ...target, loan: offer === 'loan' ? game.season : undefined })
  next.market = next.market.filter(p => p.id !== id)
  if (next.arcade?.transfer === id) delete next.arcade.transfer
  next.approached = next.approached.filter(playerId => playerId !== id)
  return { game: next, message: target.name + ' se sumó al plantel.' }
}

export function canSell(game: Game, target: Player) {
  const others = game.players.filter(p => p.id !== target.id && !p.loan)
  const available = game.players.filter(p => p.id !== target.id && !p.injury)
  return !target.loan && others.length >= 11 && others.some(p => p.position === 'ARQ') && available.length >= 11
}

export function sell(game: Game, id: string) {
  beforeMatch(game)
  const target = game.players.find(p => p.id === id)
  if (!target || !canSell(game, target)) throw new GameError('Conservá 11 jugadores propios y al menos un arquero.')
  const next = structuredClone(game)
  transaction(next, 'Venta · ' + target.name, salePrice(target))
  next.players = next.players.filter(p => p.id !== id)
  next.preferred = next.preferred.filter(playerId => playerId !== id)
  return next
}

export function decideEvent(game: Game, accept: boolean, mode?: 'auto' | 'played') {
  if (!game.event) throw new GameError('No hay decisiones pendientes.')
  const next = structuredClone(game)
  if (game.legacyEventTarget && accept) {
    const winner = game.legacyTruco ? replayTruco(game.legacyTruco).winner : null
    if (winner === null && mode !== 'auto') throw new GameError('Terminá el truco o elegí la resolución automática.')
    accept = winner === null ? randomFor(next)() < trucoOdds(game, game.legacyTruco) : winner === 0
    if (game.event === 'barrio' && next.funds < 400) accept = false
  }
  if (game.event === 'barrio' && accept) {
    transaction(next, 'Entrenamiento abierto', -400)
    next.fans = clamp(next.fans + 10)
    next.morale = clamp(next.morale + 5)
  }
  if (game.event === 'vestuario' && accept) {
    next.players = next.players.map(p => ({ ...p, morale: clamp(p.morale + 8) }))
    next.board = clamp(next.board - 3)
  }
  if (game.event === 'vestuario' && !accept) next.board = clamp(next.board + 4)
  next.event = null
  delete next.legacyEventTarget
  delete next.legacyTruco
  return next
}

const matchOf = (results: Game['results'][number]) => results.find(fixture => fixture.home === USER || fixture.away === USER)!
export const roundPayroll = (game: Game) => game.players.reduce((sum, p) =>
  sum + 8 + Math.floor(p.rating / 8) + (p.loan ? 1 : 3), 0) + (game.staff === 'Barrio' ? 0 : 35)

export function settleRound(game: Game, results: Game['results'][number], rng: Random) {
  const fixtures = game.schedule[game.round]
  if (!fixtures || results.length !== fixtures.length || !results.every((result, index) =>
    result.home === fixtures[index].home && result.away === fixtures[index].away) ||
    game.journey && game.journey.state !== 'POST_MATCH') throw new GameError('Esta fecha no se puede cerrar.')
  const match = matchOf(results)
  const home = match.home === USER
  const difference = home ? match.homeGoals - match.awayGoals : match.awayGoals - match.homeGoals
  const modern = hasModernSeason(game)
  const swing = difference > 0 ? modern ? 3 : 5 : difference === 0 ? 1 : modern ? -3 : -4
  const starters = new Set(modern ? lineup(game).map(slot => slot.player.id) : game.preferred)
  game.round++
  game.results.push(results)
  game.pending = null
  delete game.legacyTruco
  game.morale = clamp(game.morale + swing)
  game.board = clamp(game.board + (difference > 0 ? modern ? 2 : 4 : difference === 0 ? 0 : modern ? -2 : -3))
  game.fans = clamp(game.fans + (difference > 0 ? modern ? 2 : 4 : difference === 0 ? 1 : modern ? -1 : -2))
  game.players = game.players.map(p => {
    const next = { ...p, morale: clamp(p.morale + swing + Number(starters.has(p.id))) }
    if (modern) {
      const strain = starters.has(p.id) ? 8 + (game.style === 'Presión' ? 4 : 0) - Math.min(3, game.facilities.entrenamiento - 1) : -18
      next.fitness = clamp(fitnessOf(p) - strain, 35, 100)
      if (p.injury === 1) delete next.injury
      else if (p.injury) next.injury = p.injury - 1
    }
    return next
  })
  const income = modern ?
    (home ? 405 + game.facilities.estadio * 65 + Math.floor(game.fans * 1.1) : 385) + game.tier * 58 :
    (home ? 620 + game.facilities.estadio * 310 + game.fans * 5 : 480) + game.tier * 200
  transaction(game, home ? 'Recaudación · fecha ' + game.round : 'Aporte de liga · fecha ' + game.round, income)
  if (modern) {
    const wages = roundPayroll(game)
    const paid = Math.min(wages, game.funds)
    transaction(game, paid < wages ? 'Sueldos parciales · fecha ' + game.round : 'Sueldos · fecha ' + game.round, -paid)
    if (paid < wages) {
      game.board = clamp(game.board - 3)
      game.morale = clamp(game.morale - 3)
    }
    const position = table(game).findIndex(row => row.id === USER) + 1
    game.positions = [...game.positions ?? [], position]
  }
  if (game.round % (modern ? 4 : 2) === 0) refreshMarket(game, rng)
  game.event = modern ? null : game.round === 2 ? 'barrio' : game.round === 5 ? 'vestuario' : null
  const settings = gameplayOf(game)
  if (game.event && settings.mode === 'truco') game.legacyEventTarget = settings.careerPoints
  return game
}

export function playRound(game: Game, injected?: Random) {
  beforeMatch(game)
  if (game.journey) throw new GameError('Abrí la previa para preparar esta fecha.')
  if (game.round === game.schedule.length) throw new GameError('Cerrá la temporada para seguir jugando.')
  if (game.event) throw new GameError('Resolvé primero la decisión del club.')
  const next = structuredClone(game)
  const rng = randomFor(next, injected)
  const results = next.schedule[next.round].map(fixture => playFixture(next, fixture, rng))
  if (next.arcade) {
    delete next.arcade.boost
    delete next.arcade.transfer
    delete next.arcade.facility
    if (next.arcade.active?.offer) delete next.arcade.active
  }
  const match = matchOf(results)
  if (next.round === 0 || rng() < 0.5) {
    const rival = next.opponents.find(team => team.id === (match.home === USER ? match.away : match.home))!
    const kind = next.round === 0 || rng() < 0.65 ? 'penalty' : 'freeKick'
    const minute = roll(rng, 67, 88)
    const settings = gameplayOf(game)
    next.pending = {
      kind, minute, game: results, atHome: match.home === USER, difficulty: clamp(Math.round((rival.rating - 39) / 10), 1, 5),
      ...(settings.mode === 'truco' ? { trucoTarget: settings.careerPoints } :
        { setup: careerShot(game, kind, match, minute, (next.seed ^ 0x63e2a511) >>> 0) }),
    }
    return next
  }
  return settleRound(next, results, rng)
}

export function startLegacyTruco(game: Game, now: number): Game {
  const target = game.pending?.trucoTarget ?? game.legacyEventTarget
  if (!target) throw new GameError('Esta jugada no se resuelve con truco.')
  if (game.legacyTruco) return game
  const next = { ...game }
  const seed = Math.floor(randomFor(next)() * 0x100000000)
  return { ...next, legacyTruco: trucoSession(seed, now, target, game.pending?.difficulty ?? 2, game) }
}

export function legacyTrucoAction(game: Game, session: Session, action: Action): Game {
  return game.legacyTruco ? { ...game, legacyTruco: appendTruco(game.legacyTruco, session, action) } : game
}

export function saveChanceShot(game: Game, shot: ShotResult, strike?: StrikeDetail): Game {
  if (!game.pending) throw new GameError('Esta jugada ya se resolvió.')
  if (game.pending.shot || game.pending.trucoTarget || strike && strike.outcome !== shot) throw new GameError('El resultado de este tiro ya está guardado.')
  return { ...game, pending: { ...game.pending, shot, strike } }
}

export function resolveChance(game: Game, goal: boolean | 'auto', injected?: Random) {
  if (!game.pending) throw new GameError('Esta jugada ya se resolvió.')
  const next = structuredClone(game)
  const chance = next.pending!
  const rng = randomFor(next, injected)
  const winner = next.legacyTruco ? replayTruco(next.legacyTruco).winner : null
  if (chance.trucoTarget && winner === null && goal !== 'auto') throw new GameError('Terminá la partida de truco.')
  const probability = (chance.kind === 'penalty' ? .81 : .42) - chance.difficulty * .055
  const scored = chance.trucoTarget ? winner === null ? rng() < trucoOdds(game, next.legacyTruco, probability) : winner === 0 :
    chance.shot ? chance.shot === 'goal' : goal === 'auto' ? rng() < probability : goal
  if (chance.strike) next.arcade = rememberStrike(next, chance.kind, chance.strike)
  if (scored) {
    const match = matchOf(chance.game)
    if (chance.atHome) match.homeGoals++
    else match.awayGoals++
  }
  return settleRound(next, chance.game, rng)
}

export function closeSeason(game: Game, injected?: Random) {
  if (game.round !== game.schedule.length || game.pending || game.journey && game.journey.state !== 'COMPLETED') throw new GameError('Todavía quedan fechas por jugar.')
  const next = structuredClone(game)
  const rng = randomFor(next, injected)
  const rows = table(next)
  const place = rows.findIndex(row => row.id === USER) + 1
  const size = formatSize(game)
  const { promoted, relegated } = zone(game.tier, place, size)
  const reached = place <= goalPlace(game)
  const modern = hasModernSeason(game)
  const reward = modern ?
    1950 + (size + 1 - place) * (112 + 28 * next.tier) + (reached ? 950 + Math.max(0, 9 - goalPlace(game)) * 75 : 0) :
    2200 + (9 - place) * (330 + 120 * next.tier) + (reached ? 1100 + (game.objective === 'Ascender' ? 1000 : game.objective === 'Top 4' ? 500 : 0) : 0)
  transaction(next, 'Premio · temporada ' + next.season, reward)
  next.history.push({
    season: next.season, tier: next.tier, place, points: rows[place - 1].points, reward, promoted, relegated, trophy: place === 1,
    size: modern ? 20 : 8, meetings: currentMeetings(next), positions: next.positions,
  })
  next.tier += Number(promoted) - Number(relegated)
  next.version = 2
  if (!modern) next.objective = game.objective === 'Ascender' ? 'Ascender' : 'Top 8'
  if (next.tier === TIERS.length - 1 && next.objective === 'Ascender') next.objective = 'Ser campeón'
  if (next.tier < TIERS.length - 1 && next.objective === 'Ser campeón') next.objective = 'Ascender'
  next.season++
  next.round = 0
  next.event = null
  next.results = []
  next.morale = clamp(60 + (next.morale - 60) * 0.6)
  next.morale = Math.round(next.morale)
  next.board = clamp(next.board + (reached ? 9 : -7))
  next.prestige = clamp(next.prestige + (promoted ? 15 : place === 1 ? 12 : relegated ? -5 : 3))
  next.players = next.players.filter(p => !p.loan || p.loan >= next.season).map(p => {
    const growth = p.age <= 25 ? roll(rng, 1, modern ? 2 : 3) + Math.floor(next.facilities.entrenamiento / 2) + Number(next.staff === 'Formador') :
      p.age >= 33 ? -roll(rng, 1, 2) : roll(rng, 0, 1)
    const rating = clamp(p.rating + growth, 35, p.potential)
    const fresh = { ...p, rating, age: Math.min(60, p.age + 1), morale: 65, fitness: 100, value: Math.max(220, p.value + growth * 100) }
    delete fresh.injury
    return fresh
  })
  if (next.players.length < 30) {
    const rating = Math.min(79, 50 + next.tier * 4 + next.facilities.cantera)
    next.players.push(player('juvenil-' + next.season, POSITIONS[(next.season - 1) % 4], 17, rating, Math.min(99, rating + 8 + next.facilities.cantera * 2), rng))
  }
  next.preferred = next.preferred.filter(id => next.players.some(p => p.id === id))
  prepareLeague(next, rng)
  return next
}
