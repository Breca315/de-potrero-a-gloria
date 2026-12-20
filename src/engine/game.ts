import { FACILITIES, FAMILY, GIVEN, LEAGUE_CLUBS, OBJECTIVES, POSITIONS, STAFF, TIERS } from '../data/league'
import { profileSchema, USER, type Facility, type Game, type Player, type Position, type Profile, type ShotResult } from './model'
import { calendar, clamp, playFixture, randomFor, roll, table, type Random } from './simulation'

export class GameError extends Error {}

function player(id: string, position: Position, age: number, rating: number, potential: number, rng: Random): Player {
  return {
    id, position, age, rating, potential, morale: 65,
    name: GIVEN[roll(rng, 0, GIVEN.length - 1)] + ' ' + FAMILY[roll(rng, 0, FAMILY.length - 1)],
    value: Math.max(220, (rating - 24) * 65 + (potential - rating) * 45 - (age - 21) * 25),
  }
}

function prepareLeague(game: Game, rng: Random) {
  const offset = (game.tier + game.season - 1) % LEAGUE_CLUBS.length
  game.opponents = Array.from({ length: 7 }, (_, index) => {
    const [name, color] = LEAGUE_CLUBS[(offset + index) % LEAGUE_CLUBS.length]
    return { id: 'rival-' + index, name, color, rating: Math.min(92, 47 + game.tier * 6 + index + roll(rng, -3, 3)) }
  })
  const teams = [USER, ...game.opponents.map(({ id }) => id)]
  // Shuffle the opponents without moving the rotating schedule's fixed club.
  for (let index = teams.length - 1; index > 1; index--) {
    const other = roll(rng, 1, index)
    const team = teams[index]
    teams[index] = teams[other]
    teams[other] = team
  }
  game.schedule = calendar(teams)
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

export function createGame(profile: Profile, seed = Math.floor(Math.random() * 0x100000000), injected?: Random): Game {
  const game: Game = {
    version: 1, seed: seed >>> 0, profile: profileSchema.parse(profile),
    season: 1, tier: 0, round: 0, funds: 9500, morale: 65, board: 65, fans: 45, prestige: 10,
    objective: 'Top 4', staff: 'Barrio', shape: '4-4-2', style: 'Equilibrado',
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
  prepareLeague(game, rng)
  return game
}

function transaction(game: Game, label: string, amount: number) {
  if (game.funds + amount < 0) throw new GameError('No te alcanza el presupuesto para esta operación.')
  game.funds += amount
  game.ledger.push({ label, amount, season: game.season })
}

function beforeMatch(game: Game) {
  if (game.pending) throw new GameError('Primero resolvé la jugada del partido en curso.')
}

type Settings = Partial<Pick<Game, 'shape' | 'style' | 'objective' | 'preferred'>>

export function setTactics(game: Game, settings: Settings): Game {
  beforeMatch(game)
  if (settings.objective && game.round !== 0) throw new GameError('El objetivo se elige antes de la primera fecha.')
  if (settings.preferred?.some(id => !game.players.some(p => p.id === id))) throw new GameError('Hay jugadores que no forman parte del plantel.')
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
  return !target.loan && others.length >= 11 && others.some(p => p.position === 'ARQ')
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

export function decideEvent(game: Game, accept: boolean) {
  if (!game.event) throw new GameError('No hay decisiones pendientes.')
  const next = structuredClone(game)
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
  return next
}

const matchOf = (results: Game['results'][number]) => results.find(fixture => fixture.home === USER || fixture.away === USER)!
function finishRound(game: Game, results: Game['results'][number], rng: Random) {
  const match = matchOf(results)
  const home = match.home === USER
  const difference = home ? match.homeGoals - match.awayGoals : match.awayGoals - match.homeGoals
  const swing = difference > 0 ? 5 : difference === 0 ? 1 : -4
  game.round++
  game.results.push(results)
  game.pending = null
  game.morale = clamp(game.morale + swing)
  game.board = clamp(game.board + (difference > 0 ? 4 : difference === 0 ? 0 : -3))
  game.fans = clamp(game.fans + (difference > 0 ? 4 : difference === 0 ? 1 : -2))
  const starters = new Set(game.preferred)
  game.players = game.players.map(p => ({ ...p, morale: clamp(p.morale + swing + Number(starters.has(p.id))) }))
  const income = (home ? 620 + game.facilities.estadio * 310 + game.fans * 5 : 480) + game.tier * 200
  transaction(game, home ? 'Recaudación · fecha ' + game.round : 'Aporte de liga · fecha ' + game.round, income)
  if (game.round % 2 === 0) refreshMarket(game, rng)
  game.event = game.round === 2 ? 'barrio' : game.round === 5 ? 'vestuario' : null
  return game
}

export function playRound(game: Game, injected?: Random) {
  beforeMatch(game)
  if (game.round === 7) throw new GameError('Cerrá la temporada para seguir jugando.')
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
    next.pending = {
      kind: next.round === 0 || rng() < 0.65 ? 'penalty' : 'freeKick',
      game: results, atHome: match.home === USER, difficulty: clamp(Math.round((rival.rating - 39) / 10), 1, 5),
      minute: roll(rng, 67, 88),
    }
    return next
  }
  return finishRound(next, results, rng)
}

export function saveChanceShot(game: Game, shot: ShotResult): Game {
  if (!game.pending) throw new GameError('Esta jugada ya se resolvió.')
  if (game.pending.shot) throw new GameError('El resultado de este tiro ya está guardado.')
  return { ...game, pending: { ...game.pending, shot } }
}

export function resolveChance(game: Game, goal: boolean | 'auto', injected?: Random) {
  if (!game.pending) throw new GameError('Esta jugada ya se resolvió.')
  const next = structuredClone(game)
  const chance = next.pending!
  const rng = randomFor(next, injected)
  const scored = chance.shot ? chance.shot === 'goal' :
    goal === 'auto' ? rng() < (chance.kind === 'penalty' ? 0.81 : 0.42) - chance.difficulty * 0.055 : goal
  if (scored) {
    const match = matchOf(chance.game)
    if (chance.atHome) match.homeGoals++
    else match.awayGoals++
  }
  return finishRound(next, chance.game, rng)
}

export function closeSeason(game: Game, injected?: Random) {
  if (game.round !== 7 || game.pending) throw new GameError('Todavía quedan fechas por jugar.')
  const next = structuredClone(game)
  const rng = randomFor(next, injected)
  const rows = table(next)
  const place = rows.findIndex(row => row.id === USER) + 1
  const promoted = place <= 2 && next.tier < TIERS.length - 1
  const reached = place <= [6, 4, 2][OBJECTIVES.indexOf(next.objective)]
  const reward = 2200 + (9 - place) * (330 + 120 * next.tier) + (reached ? 1100 + OBJECTIVES.indexOf(next.objective) * 500 : 0)
  transaction(next, 'Premio · temporada ' + next.season, reward)
  next.history.push({ season: next.season, tier: next.tier, place, points: rows[place - 1].points, reward, promoted, trophy: place === 1 })
  next.tier += Number(promoted)
  next.season++
  next.round = 0
  next.event = null
  next.results = []
  next.morale = clamp(60 + (next.morale - 60) * 0.6)
  next.morale = Math.round(next.morale)
  next.board = clamp(next.board + (reached ? 9 : -7))
  next.prestige = clamp(next.prestige + (promoted ? 15 : place === 1 ? 12 : 3))
  next.players = next.players.filter(p => !p.loan || p.loan >= next.season).map(p => {
    const growth = p.age <= 25 ? roll(rng, 1, 3) + Math.floor(next.facilities.entrenamiento / 2) + Number(next.staff === 'Formador') :
      p.age >= 33 ? -roll(rng, 1, 2) : roll(rng, 0, 1)
    const rating = clamp(p.rating + growth, 35, p.potential)
    return { ...p, rating, age: Math.min(60, p.age + 1), morale: 65, value: Math.max(220, p.value + growth * 100) }
  })
  if (next.players.length < 30) {
    const rating = Math.min(79, 50 + next.tier * 4 + next.facilities.cantera)
    next.players.push(player('juvenil-' + next.season, POSITIONS[(next.season - 1) % 4], 17, rating, Math.min(99, rating + 8 + next.facilities.cantera * 2), rng))
  }
  next.preferred = next.preferred.filter(id => next.players.some(p => p.id === id))
  prepareLeague(next, rng)
  return next
}
