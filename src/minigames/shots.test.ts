import { describe, expect, it } from 'vitest'
import { difficultyForShot, practiceDifficulty, strikeDetailSchema, type ShotContext } from '../engine/shotDifficulty'
import { duelWinner, evaluateShot, keeperPosition, makeAttempt, meterValue, ZONES, type ShotKind } from './shots'

const context: ShotContext = {
  minute: 65, difference: 0, tier: 2, progress: .5, stakes: .3, rival: 64, keeper: 67,
  technical: 59, fatigue: 15, morale: 65,
}

describe('Minijuegos de precisión', () => {
  it('construye zonas e inicios variados en ambas direcciones con márgenes válidos', () => {
    const variants = Array.from({ length: 120 }, (_, index) => makeAttempt(practiceDifficulty(31, index % 5 + 1), index))
    expect(new Set(variants.map(attempt => Math.floor(attempt.center * 100))).size).toBeGreaterThan(38)
    expect(new Set(variants.map(attempt => Math.floor(attempt.initial * 100))).size).toBeGreaterThan(38)
    expect(new Set(variants.map(attempt => attempt.direction)).size).toBe(2)
    const setup = practiceDifficulty(91, 5)
    const first = makeAttempt(setup, 0)
    const second = makeAttempt(setup, 1, first.center)
    expect(Math.abs(second.center - first.center)).toBeGreaterThanOrEqual(.055)
    expect(makeAttempt(setup, 1, first.center)).toEqual(second)
    for (const attempt of variants) {
      expect(attempt.left - attempt.setup.yellow).toBeGreaterThan(0)
      expect(attempt.right + attempt.setup.yellow).toBeLessThan(1)
      expect(attempt.initial < attempt.left || attempt.initial > attempt.right).toBe(true)
      expect(attempt.setup.green / attempt.insideSpeed).toBeGreaterThanOrEqual(74.99)
      expect(meterValue(attempt, 0)).toBeCloseTo(attempt.initial)
      expect(Math.sign(meterValue(attempt, 2) - attempt.initial)).toBe(attempt.direction)
      for (let time = 0; time < 9000; time += 21) {
        expect(meterValue(attempt, time)).toBeGreaterThanOrEqual(0)
        expect(meterValue(attempt, time)).toBeLessThanOrEqual(1)
      }
    }
  })

  it('hace más exigente una final empatada que una goleada temprana', () => {
    const early = difficultyForShot(12, { ...context, minute: 20, difference: 3, stakes: 0, progress: .1 })
    const late = difficultyForShot(12, { ...context, minute: 90, stakes: 1, progress: 1, final: true, tier: 6, keeper: 92, rival: 92 })
    expect(early.label).toBe('Fácil')
    expect(late.label).toBe('Extremo')
    expect(late.green).toBeLessThan(.08)
    expect(late.yellow).toBeLessThan(early.yellow)
    expect(late.speed).toBeGreaterThan(early.speed)
    expect(late.variance).toBeGreaterThan(early.variance)
    expect(late.perfect).toBeLessThan(early.perfect)
  })

  it('incorpora técnica, moral, fatiga, nivel rival y rendimiento reciente', () => {
    const baseline = difficultyForShot(12, context)
    for (const patch of [{ technical: 87 }, { fatigue: 0 }, { morale: 95 }, { keeper: 42 }, { rival: 45 }, { recent: 27 }]) {
      expect(difficultyForShot(12, { ...context, ...patch }).green).toBeGreaterThan(baseline.green)
    }
    expect(difficultyForShot(12, { ...context, recent: 94 }).green).toBeLessThan(baseline.green)
  })

  it('verde no garantiza gol y amarillo puede convertir; el resultado dicta el punto de impacto', () => {
    const outcomes = new Set()
    const kinds: ShotKind[] = ['penalty', 'freeKick']
    let yellowGoal = false
    let perfectSave = false
    for (let seed = 1; seed < 90; seed++) {
      const attempt = makeAttempt(practiceDifficulty(seed, seed % 5 + 1), 0)
      for (const kind of kinds) {
        for (const zone of ZONES) {
          for (const position of [attempt.center, attempt.right + .01, 0, 1]) {
            const keeper = keeperPosition(attempt, 400)
            const result = evaluateShot(kind, zone, position, keeper, attempt, kind === 'freeKick' ? .7 : 0)
            expect(strikeDetailSchema.safeParse(result).success).toBe(true)
            expect(evaluateShot(kind, zone, position, keeper, attempt, kind === 'freeKick' ? .7 : 0)).toEqual(result)
            outcomes.add(result.outcome)
            yellowGoal ||= result.quality === 'loose' && result.outcome === 'goal'
            perfectSave ||= result.quality === 'perfect' && result.outcome === 'save'
            if (result.outcome === 'goal') expect(result.x > 0 && result.x < 1 && result.y > 0 && result.y < 1).toBe(true)
            if (result.outcome === 'save') expect(result.keeperX).toBe(result.x)
            if (result.outcome === 'wall') expect(kind).toBe('freeKick')
            if (result.outcome === 'woodwork') expect(result.contact === 'bar' ? result.y === 0 : [0, 1].includes(result.x)).toBe(true)
          }
        }
      }
    }
    expect(yellowGoal).toBe(true)
    expect(perfectSave).toBe(true)
    expect(outcomes).toEqual(new Set(['goal', 'save', 'wall', 'wide', 'woodwork']))
  })

  it('mantiene cinco tiros por lado y desempata por pares en muerte súbita', () => {
    const player = [true, false, true, true, false]
    const rival = [false, true, true, false, true]
    expect(duelWinner({ player: player.slice(0, 4), rival: rival.slice(0, 4) })).toBeNull()
    expect(duelWinner({ player, rival })).toBeNull()
    expect(duelWinner({ player: [...player, true], rival })).toBeNull()
    expect(duelWinner({ player: [...player, true], rival: [...rival, false] })).toBe('player')
    expect(duelWinner({ player: [...player, false], rival: [...rival, true] })).toBe('rival')
  })
})
