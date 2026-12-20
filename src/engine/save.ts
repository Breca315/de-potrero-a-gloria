import type { Session } from './arcadeModel'
import type { TrucoTarget } from './gameplay'
import { drillTurns, isDrill, replayTruco } from './arcade'
import { hasModernSeason, zone } from './competition'
import { MATCH_KEEPER_ATTEMPTS } from './journey'
import { GameError } from './game'
import { gameSchema, USER, type Game, type Result } from './model'

export const SAVE_KEY = 'de-potrero-a-gloria.partida'
export const SAVE_LIMIT = 4 * 1024 * 1024

function validCareerTruco(session: Session | undefined, target: TrucoTarget | undefined) {
  if (!session) return true
  if (!target || session.id !== 'truco' || session.target !== target || session.offer || session.rounds.length) return false
  try { replayTruco(session); return true } catch { return false }
}

function validLeague(game: Game) {
  const modern = hasModernSeason(game)
  const size = modern ? 20 : 8
  const teams = new Set([USER, ...game.opponents.map(p => p.id)])
  const pairs = new Set<string>()
  if (teams.size !== size || game.opponents.length !== size - 1 || game.schedule.length !== size - 1 ||
    game.results.length !== game.round || game.round > game.schedule.length || modern !== !!game.journey || modern && game.version !== 2) return false
  const homes = new Map<string, number>()
  for (const fixtures of game.schedule) {
    if (fixtures.length !== size / 2) return false
    const seen = new Set<string>()
    for (const { home, away } of fixtures) {
      const pair = JSON.stringify([home, away].sort())
      if (home === away || !teams.has(home) || !teams.has(away) || seen.has(home) || seen.has(away) || pairs.has(pair)) return false
      pairs.add(pair)
      seen.add(home)
      seen.add(away)
      homes.set(home, (homes.get(home) ?? 0) + 1)
    }
  }
  if ([...teams].some(id => Math.abs((homes.get(id) ?? 0) * 2 - (size - 1)) !== 1)) return false
  function sameFixtures(scores: Result[], index: number) {
    const fixtures = game.schedule[index]
    return fixtures?.length === scores.length && fixtures.every((fixture, i) =>
      fixture.home === scores[i].home && fixture.away === scores[i].away)
  }
  function creditCheck(scores: Result[]) {
    return scores.every(result => {
      const ownHome = result.home === USER
      if (!ownHome && result.away !== USER) return !result.credits
      return result.credits?.length === (ownHome ? result.homeGoals : result.awayGoals) &&
        result.credits.every(credit => credit.id !== credit.assist?.id)
    })
  }
  if (!game.results.every((round, index) => sameFixtures(round, index) && (!modern || creditCheck(round)))) return false
  if (!modern) {
    if (game.pending && (game.event || !sameFixtures(game.pending.game, game.round) ||
      game.pending.atHome !== game.pending.game.some(match => match.home === USER))) return false
    if (game.pending?.strike && game.pending.strike.outcome !== game.pending.shot ||
      game.pending?.trucoTarget && game.pending.shot || game.legacyEventTarget && !game.event) return false
    return validCareerTruco(game.legacyTruco, game.pending?.trucoTarget ?? game.legacyEventTarget) &&
      (!game.event || game.round === (game.event === 'barrio' ? 2 : 5))
  }
  if (game.event || game.pending || game.legacyTruco || game.legacyEventTarget || game.positions?.length !== game.round) return false
  const stage = game.journey!
  if (stage.state === 'COMPLETED') return game.round > 0
  if (game.round === game.schedule.length) return false
  if (stage.state === 'POST_MATCH') return sameFixtures(stage.results, game.round) && creditCheck(stage.results)
  if (stage.state === 'KEY_MOMENT') {
    const fixtures = game.schedule[game.round]
    const own = fixtures.find(fixture => fixture.home === USER || fixture.away === USER)!
    if (stage.partial.home !== own.home || stage.partial.away !== own.away || stage.moment.atHome !== (own.home === USER)) return false
    const others = fixtures.filter(fixture => fixture !== own)
    if (!others.every((fixture, index) => fixture.home === stage.others[index].home && fixture.away === stage.others[index].away)) return false
    const { moment, session } = stage
    if (moment.strike && moment.strike.outcome !== moment.shot || moment.trucoTarget && moment.shot) return false
    if (moment.trucoTarget) {
      if (!validCareerTruco(session, moment.trucoTarget)) return false
    } else if (session && (moment.shot || moment.kind !== 'keeper' || session.id !== 'keeper' ||
      session.offer || session.actions.length || session.rounds.length > MATCH_KEEPER_ATTEMPTS)) return false
  }
  if (stage.state === 'EVENT' && !validCareerTruco(stage.session, stage.trucoTarget)) return false
  if (stage.state === 'CHALLENGE' && (stage.prep.id === 'truco' || stage.prep.trucoTarget)) {
    return stage.prep.id === 'truco' && !!stage.prep.trucoTarget && validCareerTruco(stage.session, stage.prep.trucoTarget)
  }
  if (stage.state === 'CHALLENGE' && stage.session && (stage.session.id !== stage.prep.id || stage.session.offer ||
    stage.session.actions.length || stage.session.rounds.length > drillTurns(stage.prep.id))) return false
  return true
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
    const size = entry.size ?? 8
    const expected = zone(tier, entry.place, size)
    if (entry.season !== index + 1 || entry.tier !== tier || entry.trophy !== (entry.place === 1) ||
      entry.place > size || entry.points > (size - 1) * 3 || entry.promoted !== expected.promoted ||
      (entry.relegated ?? false) !== expected.relegated) return false
    tier += Number(entry.promoted) - Number(expected.relegated)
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
  return parsed.data.version === 1 ? { ...parsed.data, version: 2 } : parsed.data
}

export const encodeSave = (game: Game) => JSON.stringify(game)
export function restore(storage: Pick<Storage, 'getItem'>): Game | null {
  const saved = storage.getItem(SAVE_KEY)
  return saved === null ? null : decodeSave(saved)
}
export function persist(storage: Pick<Storage, 'setItem'>, game: Game) {
  storage.setItem(SAVE_KEY, encodeSave(game))
}
