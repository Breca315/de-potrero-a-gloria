import { drillTurns, isDrill, replayTruco } from './arcade'
import { GameError } from './game'
import { gameSchema, USER, type Game, type Result } from './model'

export const SAVE_KEY = 'de-potrero-a-gloria.partida'
export const SAVE_LIMIT = 4 * 1024 * 1024

function validLeague(game: Game) {
  const teams = new Set([USER, ...game.opponents.map(p => p.id)])
  const pairs = new Set<string>()
  if (teams.size !== 8 || game.results.length !== game.round) return false
  for (const fixtures of game.schedule) {
    const seen = new Set<string>()
    for (const { home, away } of fixtures) {
      const pair = JSON.stringify([home, away].sort())
      if (home === away || !teams.has(home) || !teams.has(away) || seen.has(home) || seen.has(away) || pairs.has(pair)) return false
      pairs.add(pair)
      seen.add(home)
      seen.add(away)
    }
  }
  const sameFixtures = (scores: Result[], index: number) => game.schedule[index]?.every((fixture, i) =>
    fixture.home === scores[i].home && fixture.away === scores[i].away,
  )
  if (!game.results.every(sameFixtures)) return false
  if (game.pending) {
    if (game.event || !sameFixtures(game.pending.game, game.round)) return false
    if (game.pending.atHome !== game.pending.game.some(match => match.home === USER)) return false
  }
  return !game.event || game.round === (game.event === 'barrio' ? 2 : 5)
}

function validRoster(game: Game) {
  const roster = new Set(game.players.map(p => p.id))
  const market = new Set(game.market.map(p => p.id))
  const owned = game.players.filter(p => p.loan === undefined)
  return roster.size === game.players.length && market.size === game.market.length &&
    owned.length >= 11 && owned.some(p => p.position === 'ARQ') &&
    game.players.every(p => p.potential >= p.rating && (!p.loan && !p.renewed || p.loan === game.season || p.renewed && p.loan === game.season + 1)) &&
    game.market.every(p => !roster.has(p.id) && p.potential >= p.rating && !p.loan) &&
    new Set(game.preferred).size === game.preferred.length && game.preferred.every(id => roster.has(id)) &&
    new Set(game.approached).size === game.approached.length && game.approached.every(id => market.has(id))
}

function validArcade(game: Game) {
  const active = game.arcade?.active
  if (!active) return true
  if (active.offer && (active.offer.id !== active.id || game.arcade?.used.includes(active.offer.key))) return false
  if (active.id === 'truco') {
    if (active.rounds.length) return false
    try { replayTruco(active); return true } catch { return false }
  }
  return isDrill(active.id) && !active.actions.length && active.rounds.length <= drillTurns(active.id)
}

function validAccounts(game: Game) {
  let balance = 0
  let season = 1
  for (const entry of game.ledger) {
    balance += entry.amount
    if (!Number.isSafeInteger(balance) || balance < 0 || entry.season < season || entry.season > game.season) return false
    season = entry.season
  }
  let tier = 0
  const historyOK = game.history.every((entry, index) => {
    if (entry.season !== index + 1 || entry.tier !== tier || entry.trophy !== (entry.place === 1) ||
      entry.promoted !== (entry.place <= 2 && tier < 6)) return false
    tier += Number(entry.promoted)
    return true
  })
  return balance === game.funds && historyOK && tier === game.tier && game.history.length === game.season - 1
}

export function decodeSave(json: string): Game {
  if (json.length > SAVE_LIMIT) throw new GameError('El archivo de partida es demasiado grande.')
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    throw new GameError('El archivo no contiene JSON válido.')
  }
  const parsed = gameSchema.safeParse(data)
  if (!parsed.success) throw new GameError('El formato o la versión de esta partida no es compatible.')
  if (!validLeague(parsed.data) || !validRoster(parsed.data) || !validAccounts(parsed.data) || !validArcade(parsed.data)) {
    throw new GameError('La partida contiene datos inconsistentes. El guardado actual sigue intacto.')
  }
  return parsed.data
}

export const encodeSave = (game: Game) => JSON.stringify(game)
export function restore(storage: Pick<Storage, 'getItem'>): Game | null {
  const saved = storage.getItem(SAVE_KEY)
  return saved === null ? null : decodeSave(saved)
}
export function persist(storage: Pick<Storage, 'setItem'>, game: Game) {
  storage.setItem(SAVE_KEY, encodeSave(game))
}
