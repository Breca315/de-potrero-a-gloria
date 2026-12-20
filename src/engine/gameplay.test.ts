import { describe, expect, it } from 'vitest'
import { changeSession, finishSession, offers, replayTruco, startSession } from './arcade'
import type { Session } from './arcadeModel'
import { createGame, decideEvent, legacyTrucoAction, playRound, resolveChance, saveChanceShot, startLegacyTruco } from './game'
import type { Gameplay } from './gameplay'
import { answerDateEvent, dateTrucoAction, fastDate, finalizeDate, finishPreparation, lockMomentShot, nextDate, openDateDrill,
  prepareDate, resolveMoment, simulateDate } from './journey'
import type { Game } from './model'
import { decodeSave, encodeSave } from './save'
import { actor, legalActions, type Action, type Match } from './truco/match'

const profile = { name: 'Alumni de la Plaza', primary: '#aaff44', secondary: '#254946', shield: 'clásico' as const, dedication: '' }
const replay = (game: Game) => decodeSave(encodeSave(game))
function boot(mode: Gameplay['mode'], format: 8 | 20 = 20): Game {
  return { ...createGame(profile, 24, undefined, format), gameplay: { mode, careerPoints: 3, practicePoints: 9 } }
}
function decide(match: Match, win: boolean): Action {
  if (match.ended) return 'next'
  const side = actor(match)!
  const legal = legalActions(match, side)
  if (side === (win ? 1 : 0)) return legal.includes('mazo') ? 'mazo' : 'noQuiero'
  return legal.find(action => typeof action === 'object') ?? 'quiero'
}

function playCareer(game: Game, win: boolean) {
  let next = game
  for (let i = 0; i < 80; i++) {
    const stage = next.journey
    if (stage?.state !== 'EVENT' && stage?.state !== 'CHALLENGE' && stage?.state !== 'KEY_MOMENT') throw new Error('Etapa inválida')
    const session = stage.session!
    const match = replayTruco(session)
    if (match.winner !== null) {
      expect(match.winner).toBe(win ? 0 : 1)
      return next
    }
    next = replay(dateTrucoAction(next, session, decide(match, win)))
  }
  throw new Error('La partida no terminó.')
}

describe('Preferencias de gameplay y resolución contextual', () => {
  for (const mode of ['mixed', 'truco', 'sports'] as const) {
    it('usa mecanismos compatibles con el modo ' + mode, () => {
      const game = replay(boot(mode))
      const offer = offers(game)[0]
      expect(offer.id === 'truco').toBe(mode !== 'sports')
      const practice = startSession(game, 'truco', 22, 100)
      expect(practice.arcade?.active?.target).toBe(9)
      expect(replay(practice).arcade?.active).toEqual(practice.arcade?.active)
      const prep = prepareDate(game)
      expect(prep.journey?.state).toBe('CHALLENGE')
      if (prep.journey?.state !== 'CHALLENGE') throw new Error('no hay previa')
      expect(prep.journey.prep.id === 'truco').toBe(mode === 'truco')
      const started = openDateDrill(prep, 400)
      if (started.journey?.state !== 'CHALLENGE') throw new Error('no hay entrenamiento')
      expect(started.journey.session?.id).toBe(prep.journey.prep.id)
      const chance = simulateDate(finishPreparation(replay(started), 'auto'), () => .32)
      expect(chance.journey?.state).toBe('KEY_MOMENT')
      if (chance.journey?.state !== 'KEY_MOMENT') throw new Error('no hay ocasión')
      expect(chance.journey.moment.trucoTarget).toBe(mode === 'truco' ? 3 : undefined)
      expect(Boolean(chance.journey.moment.setup)).toBe(mode !== 'truco')
      expect(replay(chance)).toEqual(chance)
    })
  }

  it('conserva mano, cantos y objetivo al cambiar ajustes con la preparación iniciada', () => {
    let game = replay(openDateDrill(prepareDate(boot('truco')), 100))
    game = dateTrucoAction(game, (game.journey as { session: Session }).session, 'truco')
    const before = (game.journey as { session: Session }).session
    expect(replayTruco(before).truco?.value).toBe(2)
    const switched = replay({ ...game, gameplay: { mode: 'sports', careerPoints: 30, practicePoints: 15 } })
    expect((switched.journey as { session: Session }).session).toEqual(before)
    const resulting = finishPreparation(playCareer(switched, true), 'played')
    expect(resulting.journey).toMatchObject({ state: 'MATCH', score: 94 })
    const sporting = simulateDate(resulting, () => .35)
    expect(sporting.journey).toMatchObject({ state: 'KEY_MOMENT', moment: { kind: 'penalty', setup: { seed: expect.any(Number) } } })
  })

  it('ganar el truco de una ocasión cambia un único gol y no duplica la fecha', () => {
    const game = simulateDate(finishPreparation(prepareDate(boot('truco')), 'auto'), () => .34)
    const pending = openDateDrill(game, 11)
    const won = playCareer(pending, true)
    const lost = playCareer(pending, false)
    const goal = resolveMoment(won, 'played', 4000, () => .2)
    const miss = resolveMoment(lost, 'played', 4000, () => .2)
    if (goal.journey?.state !== 'POST_MATCH' || miss.journey?.state !== 'POST_MATCH') throw new Error('falta cierre')
    expect(goal.journey.occasion).toBe('goal')
    expect(miss.journey.occasion).toBe('miss')
    expect(goal.journey.results.reduce((sum, match) => sum + match.homeGoals + match.awayGoals, 0) -
      miss.journey.results.reduce((sum, match) => sum + match.homeGoals + match.awayGoals, 0)).toBe(1)
    expect(() => lockMomentShot(pending, 'goal')).toThrow()
    expect(() => resolveMoment(goal, 'played')).toThrow()
    const closed = finalizeDate(replay(goal))
    expect(() => finalizeDate(closed)).toThrow()
    expect(closed.ledger.filter(entry => entry.label.endsWith('fecha 1'))).toHaveLength(2)
  })

  it('un evento del club espera su partida, pero una mesa larga permite automatizar', () => {
    let game = boot('truco')
    game = nextDate(fastDate(game))
    game = nextDate(fastDate(game))
    const event = prepareDate(game)
    expect(event.journey).toMatchObject({ state: 'EVENT', trucoTarget: 3 })
    expect(() => answerDateEvent(event, true)).toThrow()
    const opened = openDateDrill(event, 600)
    const won = answerDateEvent(playCareer(opened, true), true, 'played')
    expect(won.morale).toBe(game.morale + 4)
    expect(answerDateEvent(replay(opened), true, 'auto', () => .99).journey?.state).toBe('CHALLENGE')
    expect(fastDate(replay(opened)).round).toBe(game.round + 1)
  })

  it('no pierde una oferta en curso al cambiar de modo ni aplica dos veces el descuento', () => {
    const game = boot('mixed')
    const offer = offers(game)[0]
    let next = startSession(game, 'truco', 25, 500, { key: offer.key })
    next = replay({ ...next, gameplay: { mode: 'sports', careerPoints: 30, practicePoints: 15 } })
    const session = next.arcade!.active!
    expect(session.target).toBe(3)
    const result = { score: 0, duration: 10000, outcome: 'miss' } as const
    const resolved = finishSession(next, session, result, { rng: () => 0 })
    expect(resolved.arcade?.transfer).toBe(offer.subject)
    expect(finishSession(resolved, session, result, { rng: () => 0 })).toBe(resolved)
    expect(offers(resolved).filter(candidate => candidate.id === 'truco')).toHaveLength(0)
  })

  it('también aplica el modo solo truco a nuevas ocasiones en un calendario anterior', () => {
    const old = boot('truco', 8)
    let pending = replay(playRound(old))
    expect(pending.pending?.trucoTarget).toBe(3)
    expect(() => saveChanceShot(pending, 'goal')).toThrow()
    pending = startLegacyTruco(pending, 100)
    let session = pending.legacyTruco!
    for (let attempt = 0; attempt < 50 && replayTruco(session).winner === null; attempt++) {
      pending = replay(legacyTrucoAction(pending, session, decide(replayTruco(session), true)))
      session = pending.legacyTruco!
    }
    expect(replayTruco(session).winner).toBe(0)
    const closed = resolveChance(pending, 'auto')
    expect(closed.pending).toBeNull()
    expect(closed.legacyTruco).toBeUndefined()
    let next = playRound(closed, () => .01)
    if (next.pending) next = resolveChance(next, 'auto')
    expect(next.legacyEventTarget).toBe(3)
    expect(decideEvent(next, false).legacyEventTarget).toBeUndefined()
  })
})
