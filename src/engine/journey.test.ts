import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { closeSeason, createGame, playRound, resolveChance, roundPayroll, setTactics } from './game'
import { currentMeetings, playerStats, zone } from './competition'
import {
  answerDateEvent, dateDrillAttempt, fastDate, finalizeDate, finishPreparation, lockMomentShot, matchPreview, nextDate,
  openDateDrill, prepareDate, practiceLimit, resolveMoment, simulateDate,
} from './journey'
import { decodeSave, encodeSave } from './save'
import { lineup, table } from './simulation'
import { USER, type Game } from './model'

const profile = { name: 'Barrio Nuevo', primary: '#81eb48', secondary: '#195648', shield: 'rombo' as const, dedication: '' }
const make = (seed = 18) => createGame(profile, seed)
const reopen = (game: Game) => decodeSave(encodeSave(game))
function season(game: Game, tactical = false) {
  while (game.round < game.schedule.length) {
    if (tactical) {
      const chosen = [...game.players].sort((a, b) => (b.fitness ?? 100) - (a.fitness ?? 100) || b.rating - a.rating).slice(0, 11)
      game = setTactics(game, { preferred: chosen.map(player => player.id) })
    }
    game = fastDate(game.journey?.state === 'COMPLETED' ? nextDate(game) : game)
  }
  return game
}

describe('Liga de 20 clubes y fechas interactivas', () => {
  it('cumple 19 fechas, 10 partidos por fecha y 190 cruces irrepetibles y equilibrados', () => {
    const game = make()
    const fixtures = game.schedule.flat()
    expect(game.schedule).toHaveLength(19)
    expect(game.schedule.every(round => round.length === 10)).toBe(true)
    expect(new Set(fixtures.map(match => [match.home, match.away].sort().join('/'))).size).toBe(190)
    expect(new Set([USER, ...game.opponents.map(team => team.id)]).size).toBe(20)
    expect(new Set(game.opponents.map(team => team.name)).size).toBe(19)
    for (const id of [USER, ...game.opponents.map(team => team.id)]) {
      expect([9, 10]).toContain(fixtures.filter(fixture => fixture.home === id).length)
      expect(game.schedule.every(round => round.filter(fixture => fixture.home === id || fixture.away === id).length === 1)).toBe(true)
    }
    expect(game.opponents.every(club => club.style && club.shield && club.budget && club.defense && club.reputation)).toBe(true)
  })

  it('migra un archivo real v1 en mitad de un penal y cambia el formato al terminar', () => {
    const migrated = decodeSave(readFileSync(new URL('../../tests/fixtures/temporada-v1.json', import.meta.url), 'utf8'))
    expect(migrated.version).toBe(2)
    expect(migrated.schedule).toHaveLength(7)
    expect(migrated.pending?.kind).toBe('penalty')
    const confirmed = resolveChance(migrated, true)
    expect(confirmed.round).toBe(1)
    let game = confirmed
    while (game.round < 7) {
      if (game.event) {
        // The legacy prompts are optional.
        const cleared = { ...game, event: null }
        expect(reopen(game)).toEqual(game)
        game = cleared
      }
      game = playRound(game, () => 0)
      if (game.pending) game = resolveChance(game, 'auto', () => 0)
    }
    const next = closeSeason(game)
    expect(next.history[0]).toMatchObject({ size: 8, season: 1 })
    expect(next.history[0].meetings).toHaveLength(7)
    expect(next.journey?.state).toBe('PRE_MATCH')
    expect(next.schedule).toHaveLength(19)
    expect(reopen(next)).toEqual(next)
  })

  it('recupera las siete etapas y conserva los diez resultados durante la ocasión', () => {
    const base = reopen(make())
    expect(base.journey?.state).toBe('PRE_MATCH')
    const prep = reopen(prepareDate(base))
    expect(prep.journey?.state).toBe('CHALLENGE')
    let exercise = reopen(openDateDrill(prep, 100))
    const start = exercise.journey?.state === 'CHALLENGE' && exercise.journey.session
    expect(start).toBeTruthy()
    if (start) {
      exercise = reopen(dateDrillAttempt(exercise, start, 95, 0))
      expect(dateDrillAttempt(exercise, start, 99, 0)).toBe(exercise)
    }
    while (exercise.journey?.state === 'CHALLENGE' && exercise.journey.session!.rounds.length < practiceLimit(exercise)) {
      exercise = dateDrillAttempt(exercise, exercise.journey.session!, 95, 0)
    }
    const match = reopen(finishPreparation(exercise, 'played', 5000))
    expect(match.journey).toMatchObject({ state: 'MATCH', score: 95 })
    const key = reopen(simulateDate(match, () => .35))
    expect(key.journey).toMatchObject({ state: 'KEY_MOMENT', moment: { kind: 'penalty' } })
    if (key.journey?.state !== 'KEY_MOMENT') throw new Error('faltó ocasión')
    expect(key.journey.others).toHaveLength(9)
    expect(key.results).toHaveLength(0)
    expect(key.funds).toBe(base.funds)
    const shot = reopen(lockMomentShot(key, 'goal'))
    expect(() => lockMomentShot(shot, 'wide')).toThrow()
    const post = reopen(resolveMoment(shot, 'auto', 5500, () => .45))
    const otherOutcome = resolveMoment(lockMomentShot(key, 'wide'), 'played', 5500, () => .45)
    if (post.journey?.state !== 'POST_MATCH' || otherOutcome.journey?.state !== 'POST_MATCH') throw new Error('faltó postpartido')
    expect(post.journey.results).toHaveLength(10)
    expect(post.journey.results.reduce((sum, result) => sum + result.homeGoals + result.awayGoals, 0) -
      otherOutcome.journey.results.reduce((sum, result) => sum + result.homeGoals + result.awayGoals, 0)).toBe(1)
    expect(post.funds).toBe(base.funds)
    expect(() => resolveMoment(post, 'played')).toThrow()
    const done = reopen(finalizeDate(post))
    expect(done.journey?.state).toBe('COMPLETED')
    expect(done.round).toBe(1)
    expect(done.positions).toHaveLength(1)
    expect(done.ledger.filter(entry => entry.label.endsWith('fecha 1'))).toHaveLength(2)
    expect(() => finalizeDate(done)).toThrow()
    const preEvent = nextDate(fastDate(nextDate(done)))
    const event = reopen(prepareDate(preEvent))
    expect(event.journey).toEqual({ state: 'EVENT', event: 'derby' })
    expect(reopen(answerDateEvent(event, true)).journey?.state).toBe('CHALLENGE')
  })

  it('los reflejos de arquero evitan un gol pendiente sin alterar los otros partidos', () => {
    let game = nextDate(fastDate(make(), () => .35))
    game = setTactics(game, { style: 'Defensivo' })
    game = finishPreparation(prepareDate(game), 'auto', 0, () => .45)
    game = simulateDate(game, () => .1)
    if (game.journey?.state !== 'KEY_MOMENT') throw new Error('faltó ocasión')
    expect(game.journey.moment.kind).toBe('keeper')
    const stage = game.journey
    function outcome(points: number) {
      let attempt = reopen(openDateDrill(game, 4000))
      for (let n = 0; n < 3; n++) {
        if (attempt.journey?.state !== 'KEY_MOMENT') throw new Error('faltó arco')
        attempt = reopen(dateDrillAttempt(attempt, attempt.journey.session!, points, 300))
      }
      return reopen(resolveMoment(attempt, 'played', 8500, () => .31))
    }
    const saved = outcome(100)
    const conceded = outcome(0)
    if (saved.journey?.state !== 'POST_MATCH' || conceded.journey?.state !== 'POST_MATCH') throw new Error('faltó resultado')
    expect(saved.journey.occasion).toBe('save')
    expect(conceded.journey.occasion).toBe('conceded')
    const results = saved.journey.results.filter(match => match.home !== USER && match.away !== USER)
    expect(results).toEqual(stage.others)
    const goals = (g: typeof saved) => g.journey?.state === 'POST_MATCH' ?
      g.journey.results.reduce((sum, match) => sum + match.homeGoals + match.awayGoals, 0) : 0
    expect(goals(conceded) - goals(saved)).toBe(1)
  })

  it('mantiene tabla, créditos y la variedad de preparación en 19 fechas', () => {
    let game = make()
    const choices: string[] = []
    for (let date = 0; date < 19; date++) {
      game = fastDate(reopen(game.journey?.state === 'COMPLETED' ? nextDate(game) : game))
      choices.push(game.lastPrep!)
    }
    expect(choices.every((choice, index) => index === 0 || choices[index - 1] !== choice)).toBe(true)
    const rows = table(game)
    expect(rows.every(row => row.played === 19 && row.points === row.wins * 3 + row.draws && row.gd === row.gf - row.ga)).toBe(true)
    expect(rows.reduce((sum, row) => sum + row.gd, 0)).toBe(0)
    expect(rows.reduce((sum, row) => sum + row.wins, 0)).toBe(rows.reduce((sum, row) => sum + row.losses, 0))
    const goals = rows.find(row => row.id === USER)!.gf
    expect(playerStats(game).reduce((sum, row) => sum + row.goals, 0)).toBe(goals)
    expect(playerStats(game).reduce((sum, row) => sum + row.assists, 0)).toBeLessThanOrEqual(goals)
    expect(currentMeetings(game)).toHaveLength(19)
    expect(game.positions).toHaveLength(19)
    expect(game.ledger.filter(entry => entry.label.startsWith('Sueldos'))).toHaveLength(19)
    expect(closeSeason(game).history[0].positions).toHaveLength(19)
  })

  it('no permite avanzar después del cierre y aplica ascensos y descensos según tamaño y categoría', () => {
    const finished = season(make())
    expect(() => fastDate(finished)).toThrow()
    const next = closeSeason(finished)
    expect(() => closeSeason(next)).toThrow()
    expect(zone(1, 19, 20)).toEqual({ promoted: false, relegated: true })
    expect(zone(0, 20, 20).relegated).toBe(false)
    expect(zone(2, 8, 8).relegated).toBe(false)
    expect(zone(6, 1, 20).promoted).toBe(false)
    const tierOne = { ...finished, tier: 1, results: finished.results.map(round => round.map(match => ({
      ...match, homeGoals: match.home === USER ? 0 : 1, awayGoals: match.away === USER ? 0 : 1,
    }))) }
    expect(closeSeason(tierOne).history[0]).toMatchObject({ size: 20, relegated: true })
    expect(closeSeason(tierOne).tier).toBe(0)
  })

  it('la condición física afecta decisiones y el scouting muestra datos del próximo rival', () => {
    const game = make()
    const preview = matchPreview(game)!
    expect(preview.fitness).toBe(100)
    expect(preview.rival.id).not.toBe(USER)
    const starter = lineup(game)[0].player
    const alternate = { ...game, players: game.players.map(player => player.id === starter.id ? { ...player, injury: 1 } : player) }
    expect(lineup(alternate).some(slot => slot.player.id === starter.id)).toBe(false)
    expect(roundPayroll(game)).toBeGreaterThan(250)
    expect(fastDate(game).players.some(player => player.fitness! < 100)).toBe(true)
  })

  it('alterna la localía adicional entre temporadas y no permite pagar sueldos con saldo negativo', () => {
    const current = season(make())
    const next = closeSeason(current)
    const countHome = (game: Game) => game.schedule.flat().filter(match => match.home === USER).length
    expect(countHome(current) + countHome(next)).toBe(19)
    const budget = make()
    budget.players = Array.from({ length: 30 }, (_, index) => ({
      ...budget.players[index % budget.players.length], id: 'plantel-amplio-' + index, rating: 94, potential: 95,
    }))
    const initial = { ...budget, funds: 0, ledger: [{ label: 'Sin caja de prueba', amount: 0, season: 1 }] }
    const awayDate = nextDate(fastDate(initial))
    const done = fastDate(awayDate)
    expect(done.funds).toBe(0)
    expect(done.ledger.some(entry => entry.label.startsWith('Sueldos parciales'))).toBe(true)
    expect(reopen(done)).toEqual(done)
  })

  it('simula 96 temporadas y compara cinco estilos sin inflación inicial ni ascenso garantizado', () => {
    const styles = ['Equilibrado', 'Presión', 'Posesión', 'Defensivo', 'Contraataque'] as const
    const points = new Map(styles.map(style => [style, 0]))
    let promotions = 0
    let firstSeasonFunds = 0
    let goals = 0
    for (let seed = 1; seed <= 12; seed++) {
      for (const style of styles) {
        const game = season(setTactics(make(seed), { style }), true)
        const row = table(game).find(team => team.id === USER)!
        points.set(style, points.get(style)! + row.points)
        goals += game.results.flat().reduce((sum, match) => sum + match.homeGoals + match.awayGoals, 0)
        const next = closeSeason(game)
        if (style === 'Equilibrado') {
          promotions += Number(next.tier > 0)
          firstSeasonFunds += next.funds
          let long = next
          for (let index = 0; index < 3; index++) long = closeSeason(season(long, true))
          expect(reopen(long)).toEqual(long)
          expect(long.funds).toBeLessThan(78_000)
        }
      }
    }
    const avgs = [...points.values()].map(value => value / 12)
    const goalMean = goals / (60 * 190)
    console.info('Balance Fase 3', { promotions, firstSeasonFunds: Math.round(firstSeasonFunds / 12),
      goalsPerMatch: +goalMean.toFixed(2), pointsByStyle: Object.fromEntries(styles.map((style, index) => [style, +avgs[index].toFixed(1)])) })
    expect(promotions).toBeLessThan(9)
    expect(goalMean).toBeGreaterThan(1.9)
    expect(goalMean).toBeLessThan(3.3)
    expect(firstSeasonFunds / 12).toBeLessThan(25_000)
    expect(Math.max(...avgs) - Math.min(...avgs)).toBeLessThan(13)
  }, 25000)
})
