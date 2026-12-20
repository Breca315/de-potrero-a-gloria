import { describe, expect, it } from 'vitest'
import { keeperScore, memoryScore, precisionMeter, precisionScore, setupDrill } from './drills'

describe('Ejercicios', () => {
  it('distingue orden de pases y posiciones y presenta las cuatro variantes', () => {
    expect(memoryScore([3, 1, 2], [1, 2, 3], true)).toBe(100)
    expect(memoryScore([3, 1, 2], [1, 2, 3])).toBe(0)
    expect(memoryScore([1, 1, 1], [1, 2, 3], true)).toBe(33)
    const variants = new Set(Array.from({ length: 4 }, (_, seed) => setupDrill('memory', seed, 0, 3).mode))
    expect(variants.size).toBe(4)
    const moved = setupDrill('memory', 2, 0, 3)
    expect(moved.spots.filter((cell, index) => moved.moved[index] !== cell)).toHaveLength(1)
  })

  it('diferencia amagues y premia reflejos dentro de una ventana decreciente', () => {
    const shot = setupDrill('keeper', 51, 2, 1)
    const hard = setupDrill('keeper', 51, 2, 5)
    expect(hard.limit).toBeLessThan(shot.limit)
    expect(shot.feint).not.toBe(shot.keeperTarget)
    expect(keeperScore(true, 150, 900)).toBeGreaterThan(keeperScore(true, 800, 900))
    expect(keeperScore(true, -1, 900)).toBe(0)
    expect(keeperScore(false, 150, 900)).toBe(0)
  })

  it('genera un único pase libre y escala la cadena con cada acierto', () => {
    const view = setupDrill('vision', 100, 2, 4)
    expect(view.teammates.filter((cell, index) => !view.defenders.includes(index * 4 + 2))).toEqual([view.teammates[view.freeLane]])
    expect(setupDrill('sequence', 4, 3, 2).chain.length).toBeGreaterThan(setupDrill('sequence', 4, 0, 2).chain.length)
  })

  it('usa tiempo transcurrido y distingue acierto, error y sentido del indicador', () => {
    expect(precisionMeter(300, 600, false)).toBe(.5)
    expect(precisionMeter(0, 600, true)).toBe(1)
    expect(precisionMeter(1200, 600, true)).toBe(1)
    expect(precisionScore(.5, .5, .1)).toBe(100)
    expect(precisionScore(.75, .5, .1)).toBeLessThan(65)
  })
})
