import { describe, expect, it } from 'vitest'
import { changeStaff, closeSeason, createGame, decideEvent, GameError, playRound, resolveChance, sell, setTactics, sign, upgrade } from './game'
import { decodeSave, encodeSave, persist, restore } from './save'
import { fastDate, nextDate } from './journey'
import { lineup, table } from './simulation'
import { USER, type Game } from './model'

const profile = { name: 'Villa Elvira', primary: '#91ed49', secondary: '#162926', shield: 'clásico' as const, dedication: '' }
const club = (seed = 3): Game => ({ ...createGame(profile, seed, undefined, 8), version: 2 })
function finishSeason(game: Game, simulated?: () => number) {
  while (game.round < game.schedule.length) {
    if (game.journey) { game = fastDate(game.journey.state === 'COMPLETED' ? nextDate(game) : game, simulated); continue }
    if (game.event) game = decideEvent(game, false)
    if (!game.pending) game = playRound(game, simulated)
    if (game.pending) game = resolveChance(game, true, simulated)
  }
  return game
}

describe('Motor de liga y persistencia', () => {
  it('crea 15 jugadores y completa 28 cruces únicos con localía equilibrada y tabla consistente', () => {
    const game = club()
    const fixtures = game.schedule.flat()
    expect(new Set(fixtures.map(({ home, away }) => [home, away].sort().join('/'))).size).toBe(28)
    for (const id of [USER, ...game.opponents.map(p => p.id)]) {
      expect([3, 4]).toContain(fixtures.filter(f => f.home === id).length)
    }
    const rows = table(finishSeason(game))
    expect(rows).toHaveLength(8)
    expect(rows.every(r => r.played === 7 && r.points === 3 * r.wins + r.draws && r.gd === r.gf - r.ga)).toBe(true)
    expect(rows.reduce((sum, row) => sum + row.gd, 0)).toBe(0)
  })

  it('respeta las posiciones, admite preferencias y usa suplentes cuando falta un puesto', () => {
    const game = club()
    const keeper = game.players.filter(p => p.position === 'ARQ').sort((a, b) => a.rating - b.rating)[0]
    const eleven = lineup(setTactics(game, { shape: '5-3-2', preferred: [keeper.id] }))
    expect(eleven[0].player.id).toBe(keeper.id)
    expect(new Set(eleven.map(slot => slot.player.id)).size).toBe(11)
    expect(eleven.filter(slot => slot.position === 'DEF')).toHaveLength(5)
  })

  it('el penal cambia únicamente el marcador propio y resuelve la fecha una sola vez', () => {
    const game = playRound(club())
    expect(game.pending?.kind).toBe('penalty')
    expect(() => playRound(game)).toThrow(GameError)
    const saved = decodeSave(encodeSave(game))
    const miss = resolveChance(saved, false)
    const goal = resolveChance(saved, true)
    expect(goal.round).toBe(1)
    const ownMatch = goal.results[0].findIndex(match => match.home === USER || match.away === USER)
    expect(goal.results[0].map((match, index) => match.homeGoals + match.awayGoals - miss.results[0][index].homeGoals - miss.results[0][index].awayGoals))
      .toEqual(Array.from({ length: 4 }, (_, index) => Number(index === ownMatch)))
    expect(() => resolveChance(goal, true)).toThrow(GameError)
  })

  it('reproduce exactamente la simulación después de recargar', () => {
    const game = closeSeason(finishSeason(club()))
    const storage = new Map<string, string>()
    persist({ setItem: (key, value) => storage.set(key, value) }, game)
    const reopened = restore({ getItem: key => storage.get(key) ?? null })!
    expect(reopened).toEqual(game)
    expect(finishSeason(reopened)).toEqual(finishSeason(game))
  })

  it('rechaza versiones ajenas, marcadores incompletos, dinero adulterado y cruces duplicados', () => {
    const game = club()
    expect(() => decodeSave('xxx')).toThrow(GameError)
    expect(() => decodeSave(JSON.stringify({ ...game, version: 99 }))).toThrow(GameError)
    expect(() => decodeSave(encodeSave({ ...game, round: 1 }))).toThrow(GameError)
    expect(() => decodeSave(encodeSave({ ...game, funds: 1 }))).toThrow(GameError)
    expect(() => decodeSave(encodeSave({ ...game, schedule: Array(7).fill(game.schedule[0]) }))).toThrow(GameError)
  })

  it('asciende al top 2, cobra una vez, vence préstamos e incorpora un juvenil', () => {
    let game = club()
    const target = game.market[0]
    game = sign(game, target.id, 'loan').game
    // Un gol en cada partido propio decide la liga de prueba sin goles de simulación.
    const final = finishSeason(game, () => 0)
    const next = closeSeason(final, () => 0)
    expect(next.season).toBe(2)
    expect(next.tier).toBe(1)
    expect(next.history[0]).toMatchObject({ place: 1, points: 21, trophy: true, promoted: true })
    expect(next.funds).toBe(final.funds + next.history[0].reward)
    expect(next.players.some(player => player.id === target.id)).toBe(false)
    expect(next.players.some(player => player.id === 'juvenil-2')).toBe(true)
    expect(() => closeSeason(next)).toThrow(GameError)
  })

  it('permite seguir al perder la liga y escala hasta el Mundial sin superar el nivel máximo', () => {
    let game = club()
    for (let i = 0; i < 8; i++) {
      let final = finishSeason(game, () => 0)
      if (i === 0) {
        final = { ...final, results: final.results.map(round => round.map(result => result.home === USER ?
          { ...result, homeGoals: 0, awayGoals: 1 } : result.away === USER ? { ...result, awayGoals: 0, homeGoals: 1 } : result)) }
      }
      game = closeSeason(final, () => 0)
      expect(decodeSave(encodeSave(game))).toEqual(game)
    }
    expect(game.history[0]).toMatchObject({ place: 8, promoted: false })
    expect(game.tier).toBe(6)
    expect(game.history.at(-1)).toMatchObject({ trophy: true, promoted: false })
  })

  it('protege presupuesto, registra transferencias y no cobra ofertas rechazadas', () => {
    const game = club()
    expect(() => changeStaff({ ...game, funds: 10 }, 'Analista')).toThrow(GameError)
    expect(() => upgrade({ ...game, funds: 10 }, 'estadio')).toThrow(GameError)
    const target = game.market[0]
    const declined = sign(game, target.id, 80, () => 0.99).game
    expect(declined.funds).toBe(game.funds)
    expect(() => sign(declined, target.id, 80)).toThrow(GameError)
    const signed = sign(declined, target.id, 100).game
    expect(signed.funds).toBe(game.funds - target.value)
    expect(signed.players).toHaveLength(16)
    const sold = sell(signed, target.id)
    const improved = upgrade(sold, 'estadio')
    expect(improved.facilities.estadio).toBe(2)
    expect(improved.players).toHaveLength(15)
    expect(decodeSave(encodeSave(improved))).toEqual(improved)
  })

  it('calibra una liga barrial competitiva en 200 semillas sin victorias garantizadas', () => {
    let goals = 0
    let wins = 0
    let defeats = 0
    for (let seed = 1; seed <= 200; seed++) {
      const final = finishSeason(club(seed))
      goals += final.results.flat().reduce((sum, m) => sum + m.homeGoals + m.awayGoals, 0)
      const team = table(final).find(row => row.id === USER)!
      wins += team.wins
      defeats += team.losses
    }
    expect(goals / 5600).toBeGreaterThan(1.9)
    expect(goals / 5600).toBeLessThan(3.1)
    expect(wins / 1400).toBeGreaterThan(0.3)
    expect(defeats / 1400).toBeGreaterThan(0.12)
  })
})
