import { fastDate, nextDate } from './journey'
import type { Game } from './model'
import { describe, expect, it } from 'vitest'
import { changeSession, dismissOffer, finishSession, offers, replayTruco, startSession } from './arcade'
import { closeSeason, createGame, facilityCost, playRound, saveChanceShot, resolveChance, sign, transferPrice, upgrade } from './game'
import { decodeSave, encodeSave } from './save'
import { strengths } from './simulation'
import { actor, legalActions, type Side } from './truco/match'
import { choose, observe } from './truco/rival'
import { seeded } from './truco/cards'

const boot = (): Game => ({ ...createGame({ name: 'El Potrero', shield: 'clásico', primary: '#72fa42', secondary: '#125427', dedication: '' }, 33, undefined, 8), version: 2 })
const success = { score: 100, outcome: 'success', duration: 20000 } as const

describe('Sesiones y recompensas de carrera', () => {
  it('lee guardados del MVP con el mismo esquema y sin inventar sesiones', () => {
    const legacy = boot()
    expect(decodeSave(encodeSave(legacy))).toEqual(legacy)
  })

  it('preserva mano y cartas al guardar, impide duplicar acciones y rechaza un resultado prematuro', () => {
    const game = startSession(boot(), 'truco', 4, 5000)
    const session = game.arcade!.active!
    const match = replayTruco(session)
    const action = legalActions(match, 0).find(action => typeof action === 'object')!
    const moved = changeSession(game, session, { action })
    expect(changeSession(moved, session, { action })).toBe(moved)
    const reopened = decodeSave(encodeSave(moved))
    expect(replayTruco(reopened.arcade!.active!)).toEqual(replayTruco(moved.arcade!.active!))
    expect(() => finishSession(reopened, reopened.arcade!.active!, success)).toThrow()
    const damaged = structuredClone(reopened)
    damaged.arcade!.active!.actions = ['next']
    expect(() => decodeSave(encodeSave(damaged))).toThrow()
  })

  it('un triunfo en una negociación aplica 15% una vez sin duplicar presupuesto o premios', () => {
    let game = boot()
    const offer = offers(game).find(item => item.reward === 'transfer')!
    game = startSession(game, 'truco', 19, 100, { key: offer.key })
    const rng = seeded(86)
    for (let i = 0; i < 150; i++) {
      const session = game.arcade!.active!
      const match = replayTruco(session)
      if (match.winner !== null) break
      const side = actor(match) as Side
      const action = match.ended ? 'next' : side === 1 ? 'mazo' : choose(observe(match, 0), 'Calculador', rng)
      // A fixture rival who always folds to a call or immediately folds their turn.
      const legal = side === 1 && !match.ended && !legalActions(match, 1).includes('mazo') ? 'noQuiero' : action
      game = changeSession(game, session, { action: legal })
    }
    const final = game.arcade!.active!
    expect(replayTruco(final).winner).toBe(0)
    const applied = finishSession(game, final, success)
    expect(applied.arcade?.transfer).toBe(offer.subject)
    const reopened = decodeSave(encodeSave(applied))
    expect(finishSession(reopened, final, success)).toBe(reopened)
    expect(offers(reopened).some(item => item.reward === 'transfer')).toBe(false)
    const target = reopened.market.find(item => item.id === offer.subject)!
    expect(transferPrice(reopened, target, 100)).toBe(Math.ceil(target.value * .85))
    const signed = sign(reopened, target.id, 100).game
    expect(signed.funds).toBe(reopened.funds - transferPrice(reopened, target, 100))
    expect(signed.arcade?.transfer).toBeUndefined()
  })

  it('un ejercicio modifica solo la próxima fecha y una práctica no aporta premios', () => {
    let game = { ...boot(), round: 2 }
    const offer = offers(game).find(item => item.id === 'memory')!
    game = startSession(game, offer.id, 22, 200, { key: offer.key })
    for (let i = 0; i < 3; i++) game = changeSession(game, game.arcade!.active!, { score: 100, reaction: 0 })
    const completed = finishSession(game, game.arcade!.active!, success)
    expect(completed.arcade?.boost).toBe('attack')
    expect(strengths(completed).attack).toBeCloseTo(strengths(game).attack + 2)
    expect(playRound(completed, () => 0).arcade?.boost).toBeUndefined()
    expect(completed.funds).toBe(game.funds)
    let practice = startSession(boot(), 'memory', 3, 330)
    for (let i = 0; i < 3; i++) practice = changeSession(practice, practice.arcade!.active!, { score: 90, reaction: 0 })
    practice = finishSession(practice, practice.arcade!.active!, success)
    expect(practice.arcade?.records.memory?.score).toBe(90)
    expect(practice.arcade?.boost).toBeUndefined()
  })

  it('un tiro del partido mantiene el resultado al recargar y no puede cambiarse ni duplicarse', () => {
    const game = playRound(boot())
    const attempt = saveChanceShot(game, 'wide')
    const reopened = decodeSave(encodeSave(attempt))
    expect(reopened.pending?.shot).toBe('wide')
    expect(() => saveChanceShot(reopened, 'goal')).toThrow()
    const resolved = resolveChance(reopened, true)
    expect(resolved.results[0]).toEqual(game.pending?.game)
    expect(() => resolveChance(resolved, true)).toThrow()
  })

  it('rechazar o cerrar un desafío mantiene la negociación convencional', () => {
    const game = boot()
    const offer = offers(game)[0]
    const skipped = dismissOffer(game, offer.key)
    expect(offers(skipped)).toHaveLength(0)
    expect(skipped.funds).toBe(game.funds)
    const active = startSession(game, 'truco', 5, 999, { key: offer.key })
    const left = finishSession(active, active.arcade!.active!, { ...success, outcome: 'skip' })
    expect(left.arcade?.transfer).toBeUndefined()
    expect(left.arcade?.active).toBeUndefined()
    expect(offers(left)).toHaveLength(0)
    expect(transferPrice(left, game.market[0], 100)).toBe(game.market[0].value)
  })

  it('consume un descuento de obra y conserva un préstamo renovado una temporada extra', () => {
    const game = startSession(boot(), 'memory', 2, 800)
    game.arcade!.facility = 'estadio'
    const cost = facilityCost(game, 'estadio')
    expect(cost).toBe(2250)
    const improved = upgrade(game, 'estadio')
    expect(improved.funds).toBe(game.funds - cost)
    expect(improved.arcade?.facility).toBeUndefined()

    const loan = sign(boot(), game.market[0].id, 'loan').game
    const player = loan.players.at(-1)!
    player.loan = 2
    player.renewed = true
    expect(decodeSave(encodeSave(loan))).toEqual(loan)
    let ended = { ...loan, round: 7, results: loan.schedule.map(round => round.map(fixture => ({ ...fixture, homeGoals: 0, awayGoals: 0 }))) }
    const next = closeSeason(ended)
    expect(next.players.some(candidate => candidate.id === player.id)).toBe(true)
    ended = next
    while (ended.round < ended.schedule.length) ended = fastDate(ended.journey?.state === 'COMPLETED' ? nextDate(ended) : ended, () => 0)
    expect(closeSeason(ended).players.some(candidate => candidate.id === player.id)).toBe(false)
  })
})
