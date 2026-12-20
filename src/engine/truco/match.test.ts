import { describe, expect, it } from 'vitest'
import { cardName, DECK, envido, power, seeded } from './cards'
import { actor, createMatch, faltaPoints, handWinner, legalActions, play, type Action, type Match, type Side } from './match'
import { assess, choose, observe, PERSONALITIES } from './rival'

function move(match: Match, action: Action) {
  return play(match, actor(match)!, action)
}

describe('Truco argentino', () => {
  it('reparte una baraja española completa sin duplicados, con jerarquías y envido auténticos', () => {
    expect(new Set(DECK.map(cardName)).size).toBe(40)
    const hierarchy = [0, 10, 6, 26, 2, 1, 20, 9, 8, 7, 16, 5, 4, 3]
    expect(hierarchy.map(power)).toEqual(Array.from({ length: 14 }, (_, index) => 13 - index))
    expect(envido([5, 6, 26])).toBe(33)
    expect(envido([7, 8, 16])).toBe(20)
    expect(envido([0, 14, 26])).toBe(7)
    const game = createMatch(34, 6)
    expect(new Set(game.hands.flat()).size).toBe(6)
    expect(createMatch(34, 6)).toEqual(game)
  })

  it('resuelve pardas con prioridad de primera y finalmente mano', () => {
    expect(handWinner([0, null], 1)).toBe(0)
    expect(handWinner([null, 1], 0)).toBe(1)
    expect(handWinner([1, 0], 0)).toBeNull()
    expect(handWinner([0, 1, null], 1)).toBe(0)
    expect(handWinner([null, null, null], 1)).toBe(1)
    expect(handWinner([null, null, 0], 1)).toBe(0)
  })

  it('admite contraofertas de truco y paga el último valor aceptado', () => {
    let game = createMatch(4, 6)
    game = move(game, 'truco')
    game = move(game, 'retruco')
    game = move(game, 'valeCuatro')
    game = move(game, 'noQuiero')
    expect(game.score).toEqual([3, 0])
    expect(legalActions(game, 0)).toEqual([])
    game = play(game, 0, 'next')
    expect(game.mano).toBe(1)
    game = move(game, 'truco')
    game = move(game, 'quiero')
    expect(game.stake).toBe(2)
    expect(legalActions(game, 1)).not.toContain('retruco')
  })

  it('da prioridad al envido al interrumpir el truco y retoma la respuesta original', () => {
    let game = createMatch(2, 15)
    game = { ...game, hands: [[0, 10, 20], [30, 11, 21]] }
    game = move(game, 'truco')
    game = move(game, 'envido')
    game = move(game, 'envido')
    game = move(game, 'realEnvido')
    game = move(game, 'noQuiero')
    expect(game.score).toEqual([0, 4])
    expect(actor(game)).toBe(1)
    expect(game.truco?.value).toBe(2)
    game = move(game, 'quiero')
    expect(actor(game)).toBe(0)
    expect(legalActions(game, 0)).not.toContain('envido')
  })

  it('paga empates de envido a mano y define falta en las tres modalidades', () => {
    const game = { ...createMatch(2, 15, 1), hands: [[0, 11, 22], [30, 21, 12]] as [number[], number[]] }
    const scored = move(move(game, 'envido'), 'quiero')
    expect(scored.score).toEqual([0, 2])
    expect(faltaPoints(6, [2, 5], 0)).toBe(1)
    expect(faltaPoints(15, [1, 4], 0)).toBe(11)
    expect(faltaPoints(30, [2, 4], 0)).toBe(13)
    expect(faltaPoints(30, [16, 20], 0)).toBe(10)
    const final = move(move({ ...createMatch(4, 6), score: [5, 5] }, 'faltaEnvido'), 'quiero')
    expect(final.winner).not.toBeNull()
    expect(final.score[final.winner!]).toBe(6)
    expect(() => move(final, 'mazo')).toThrow()
  })

  it('impide repetir cartas, cantar envido tarde o actuar en turno ajeno', () => {
    const game = createMatch(3, 6)
    expect(() => play(game, 1, 'truco')).toThrow()
    const first = move(game, { card: game.hands[0][0] })
    const second = move(first, { card: game.hands[1][0] })
    expect(legalActions(second, actor(second)!)).not.toContain('envido')
    expect(() => move(second, { card: game.hands[0][0] })).toThrow()
  })

  it('el rival toma la misma decisión si solo se cambian las cartas ocultas', () => {
    const game = createMatch(22, 6, 1)
    const alternative = { ...game, hands: [DECK.filter(card => !game.hands.flat().includes(card)).slice(0, 3), game.hands[1]] as [number[], number[]] }
    expect(observe(game, 1)).toEqual(observe(alternative, 1))
    expect(choose(observe(game, 1), 'Calculador', seeded(3))).toEqual(choose(observe(alternative, 1), 'Calculador', seeded(3)))
    expect(assess(observe(game, 1), seeded(4)).win).toBeGreaterThanOrEqual(0)
  })

  it('las personalidades juegan 50 partidas completas con decisiones y riesgo diferenciados', () => {
    const calls: Record<string, number> = {}
    for (const personality of PERSONALITIES) {
      let raises = 0
      for (let seed = 0; seed < 10; seed++) {
        const target = seed === 9 ? 30 : seed === 8 ? 15 : 6
        let game = createMatch(seed, target)
        const random = seeded(seed * 23)
        let steps = 0
        while (game.winner === null && steps++ < 700) {
          if (game.ended) game = play(game, 0, 'next')
          else {
            const side = actor(game) as Side
            const action = choose(observe(game, side), side === 0 ? 'Calculador' : personality, random)
            if (side === 1 && ['truco', 'retruco', 'valeCuatro'].includes(action as string)) raises++
            game = play(game, side, action)
          }
        }
        expect(game.winner).not.toBeNull()
      }
      calls[personality] = raises
    }
    expect(calls.Agresivo).toBeGreaterThan(calls.Conservador)
    expect(new Set(Object.values(calls)).size).toBeGreaterThan(2)
  })
})
