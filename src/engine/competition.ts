import { LEAGUE_CLUBS, SHIELDS, STYLES, TIERS } from '../data/league'
import { USER, type Fixture, type Game, type Result } from './model'
import { calendar, clamp, roll, type Random } from './simulation'

export const formatSize = (game: Game) => game.opponents.length + 1
export const goalPlace = (game: Game) => ({ 'Top 6': 6, 'Top 4': 4, 'Top 8': 8, 'Top 12': 12, Ascender: 2, 'Ser campeón': 1 })[game.objective]
export const zone = (tier: number, place: number, size: number) => ({
  promoted: tier < TIERS.length - 1 && place <= 2,
  relegated: size === 20 && tier > 0 && place >= size - 1,
})
export const hasModernSeason = (game: Game) => game.schedule.length === 19
export const userMatch = <T extends Fixture>(fixtures: readonly T[]) =>
  fixtures.find(match => match.home === USER || match.away === USER)!
export function ownScore(match: Result) {
  return match.home === USER ? { gf: match.homeGoals, ga: match.awayGoals } : { gf: match.awayGoals, ga: match.homeGoals }
}
export const opponentOf = (match: { home: string; away: string }) => match.home === USER ? match.away : match.home
export function currentOpponent(game: Game) {
  const round = game.schedule[game.round]
  return round ? game.opponents.find(team => team.id === opponentOf(userMatch(round))) : undefined
}

export function buildLeague(game: Game, rng: Random, legacy = false) {
  const size = legacy ? 8 : 20
  const offset = (game.tier * 3 + game.season - 1) % LEAGUE_CLUBS.length
  game.opponents = Array.from({ length: size - 1 }, (_, index) => {
    const catalog = (offset + index) % LEAGUE_CLUBS.length
    const [name, color] = LEAGUE_CLUBS[catalog]
    if (legacy) return { id: 'rival-' + index, name, color, rating: Math.min(92, 47 + game.tier * 6 + index + roll(rng, -3, 3)) }
    const rating = clamp(51 + game.tier * 6 + (catalog * 7 % 13) - 6 + roll(rng, -2, 2), 36, 94)
    const style = STYLES[(catalog + Math.floor(catalog / 5)) % STYLES.length]
    return {
      id: 'club-' + catalog, name, color, rating, style, shield: SHIELDS[catalog % SHIELDS.length],
      attack: clamp(rating + (catalog * 3 % 9) - 4, 30, 99),
      defense: clamp(rating + (catalog * 5 % 11) - 5, 30, 99),
      reputation: clamp(18 + game.tier * 11 + catalog % 14, 0, 98),
      budget: 6200 + game.tier * 2400 + catalog % 12 * 520,
    }
  })
  const teams = [USER, ...game.opponents.map(team => team.id)]
  for (let i = teams.length - 1; i > 1; i--) {
    const other = roll(rng, 1, i)
    const team = teams[i]
    teams[i] = teams[other]
    teams[other] = team
  }
  const dates = calendar(teams)
  game.schedule = !legacy && game.season % 2 === 0 ?
    dates.map(round => round.map(fixture => ({ home: fixture.away, away: fixture.home }))) : dates
  if (!legacy) {
    game.journey = { state: 'PRE_MATCH' }
    game.positions = []
    delete game.lastPrep
    delete game.lastMoment
  }
}

export function recentForm(game: Game, id = USER, count = 5) {
  return game.results.slice(-count).map(round => {
    const match = round.find(fixture => fixture.home === id || fixture.away === id)!
    const difference = (match.homeGoals - match.awayGoals) * (match.home === id ? 1 : -1)
    return difference > 0 ? 'G' : difference < 0 ? 'P' : 'E'
  })
}

export function currentMeetings(game: Game) {
  return game.results.map((round, index) => {
    const result = round.find(fixture => fixture.home === USER || fixture.away === USER)!
    return { rival: game.opponents.find(team => team.id === opponentOf(result))!.name, date: index + 1, ...ownScore(result) }
  })
}

export function playerStats(game: Game) {
  const stats = new Map<string, { id: string; name: string; goals: number; assists: number }>()
  function register(id: string, name: string, stat: 'goals' | 'assists') {
    const row = stats.get(id) ?? { id, name, goals: 0, assists: 0 }
    row[stat]++
    stats.set(id, row)
  }
  for (const round of game.results) {
    for (const goal of round.find(match => match.home === USER || match.away === USER)?.credits ?? []) {
      register(goal.id, goal.name, 'goals')
      if (goal.assist) register(goal.assist.id, goal.assist.name, 'assists')
    }
  }
  return [...stats.values()].sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.name.localeCompare(b.name))
}
