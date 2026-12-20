import { SHAPES, STAFF } from '../data/league'
import { USER, type Fixture, type Game, type Position, type Result } from './model'

export type Random = () => number
export const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n))
export function randomFor(game: Game, injected?: Random): Random {
  if (injected) return injected
  return () => {
    game.seed = (Math.imul(game.seed, 1664525) + 1013904223) >>> 0
    return game.seed / 0x100000000
  }
}
export const roll = (rng: Random, min: number, max: number) => min + Math.floor(rng() * (max - min + 1))

export function calendar(ids: string[]): Fixture[][] {
  const clubs = [...ids]
  return Array.from({ length: clubs.length - 1 }, (_, round) => {
    const fixtures = clubs.slice(0, clubs.length / 2).map((club, index) => {
      const other = clubs[clubs.length - index - 1]
      const swap = index === 0 ? round % 2 === 1 : index % 2 === 1
      return swap ? { home: other, away: club } : { home: club, away: other }
    })
    clubs.splice(1, 0, clubs.pop()!)
    return fixtures
  })
}

export const fitnessOf = (player: Game['players'][number]) => player.fitness ?? 100
export const effectiveRating = (player: Game['players'][number]) => player.rating - (100 - fitnessOf(player)) * .14

export function lineup(game: Game) {
  const picked = new Set(game.preferred)
  const fit = game.players.filter(player => !player.injury)
  const candidates = (fit.length >= 11 ? fit : [...game.players]).sort((a, b) =>
    Number(!!a.injury) - Number(!!b.injury) || Number(picked.has(b.id)) - Number(picked.has(a.id)) || effectiveRating(b) - effectiveRating(a) || b.morale - a.morale,
  )
  const shape = SHAPES[game.shape]
  const positions: Position[] = ['ARQ', 'DEF', 'MED', 'DEL']
  const assignments = positions.flatMap((position, index) => Array.from({ length: shape[index] }, () => {
    const match = candidates.findIndex(player => player.position === position)
    const player = match < 0 ? undefined : candidates.splice(match, 1)[0]
    return { position, player }
  }))
  return assignments.map(slot => ({
    ...slot,
    player: slot.player ?? candidates.shift()!,
  }))
}

export function strengths(game: Game) {
  const eleven = lineup(game)
  const avg = (position: Position) => {
    const group = eleven.filter(slot => slot.position === position)
    return group.reduce((sum, { player }) => sum + effectiveRating(player) - (player.injury ? 18 : 0) + (player.morale - 60) * 0.10 -
      (player.position === position ? 0 : position === 'ARQ' ? 25 : 12), 0) / group.length
  }
  const bonus = (game.facilities.entrenamiento - 1) * 1.1 + (game.morale - 60) * 0.08 + STAFF[game.staff].boost
  const attack = 0.65 * avg('DEL') + 0.35 * avg('MED') + bonus
  const defense = 0.6 * avg('DEF') + 0.28 * avg('ARQ') + 0.12 * avg('MED') + bonus
  const styles = {
    Equilibrado: [0, 0], Posesión: [3, 1], Contraataque: game.journey ? [1, 2] : [2, 3],
    Presión: [6, -3], Defensivo: [-6, 7],
  }
  const [off, def] = styles[game.style]
  const structure = { '4-4-2': [0, 0], '4-3-3': [3, -2], '3-5-2': [1, -2], '5-3-2': [-3, 4] }
  const [shapeOff, shapeDef] = structure[game.shape]
  const boost = game.arcade?.boost
  return {
    attack: attack + off + shapeOff + (boost === 'attack' || boost === 'squad' ? 2 : 0),
    defense: defense + def + shapeDef + (boost === 'defense' || boost === 'squad' ? 2 : 0),
  }
}

export function poisson(rng: Random, lambda: number): number {
  let product = 1
  let goals = 0
  while (goals < 25) {
    product *= rng()
    if (product <= Math.exp(-lambda)) break
    goals++
  }
  return goals
}

export function matchRates(game: Game, fixture: Fixture, preparation = { attack: 0, defense: 0 }) {
  const team = (id: string) => {
    if (id === USER) {
      const power = strengths(game)
      const rival = game.opponents.find(team => team.id === (fixture.home === USER ? fixture.away : fixture.home))
      const context = game.style === 'Contraataque' ? game.journey ?
        (rival?.style === 'Presión' || rival?.style === 'Posesión' ? 3 : rival?.style === 'Defensivo' ? -4 : 0) + Number(fixture.away === USER) :
        fixture.away === USER ? 3 : -4 : game.style === 'Posesión' && fixture.away === USER ? -3 : 0
      return { attack: power.attack + context + preparation.attack, defense: power.defense + preparation.defense }
    }
    const rival = game.opponents.find(opponent => opponent.id === id)!
    const modifiers = rival.style ? { Equilibrado: [0, 0], Posesión: [2, 1], Contraataque: [id === fixture.away ? 3 : 0, 2],
      Presión: [4, -2], Defensivo: [-4, 5] }[rival.style] : [0, 0]
    return { attack: (rival.attack ?? rival.rating) + modifiers[0], defense: (rival.defense ?? rival.rating) + modifiers[1] }
  }
  const home = team(fixture.home)
  const away = team(fixture.away)
  return {
    home: clamp(1.36 * Math.exp((home.attack - away.defense) / 34), 0.38, 3.3),
    away: clamp(1.05 * Math.exp((away.attack - home.defense) / 34), 0.32, 3.1),
  }
}

export function playFixture(game: Game, fixture: Fixture, rng: Random): Result {
  const rates = matchRates(game, fixture)
  return { ...fixture, homeGoals: poisson(rng, rates.home), awayGoals: poisson(rng, rates.away) }
}

export function table(game: Game) {
  const teams = [{ id: USER, name: game.profile.name, color: game.profile.primary }, ...game.opponents]
  const rows = teams.map(team => ({ ...team, played: 0, wins: 0, draws: 0, losses: 0, gf: 0, ga: 0, gd: 0, points: 0 }))
  for (const { home, away, homeGoals, awayGoals } of game.results.flat()) {
    const h = rows.find(row => row.id === home)!
    const a = rows.find(row => row.id === away)!
    for (const [row, scored, conceded] of [[h, homeGoals, awayGoals], [a, awayGoals, homeGoals]] as const) {
      row.played++
      row.gf += scored
      row.ga += conceded
      row.gd = row.gf - row.ga
      row.wins += Number(scored > conceded)
      row.draws += Number(scored === conceded)
      row.losses += Number(scored < conceded)
      row.points = row.wins * 3 + row.draws
    }
  }
  return rows.sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name, 'es') || a.id.localeCompare(b.id))
}
