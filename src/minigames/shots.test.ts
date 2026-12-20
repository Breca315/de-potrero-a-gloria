import { describe, expect, it } from 'vitest'
import { duelWinner, evaluateShot, keeperLane, meterValue } from './shots'

describe('Minijuegos de precisión', () => {
  it('premia el timing y apuntar lejos del arquero', () => {
    const zone = { x: 0, y: 0 }
    expect(evaluateShot('penalty', zone, 0.73, 2, 5)).toBe('goal')
    expect(evaluateShot('penalty', zone, 0.73, 0, 5)).toBe('save')
    expect(evaluateShot('penalty', zone, 0.23, 2, 1)).toBe('wide')
    expect(meterValue(0)).toBe(0)
    expect(meterValue(1050)).toBe(1)
    expect(keeperLane(500, 5, 0)).not.toBe(keeperLane(500, 1, 0))
  })

  it('usa cinco tiros por lado y desempata por pares en muerte súbita', () => {
    const player = [true, false, true, true, false]
    const rival = [false, true, true, false, true]
    expect(duelWinner({ player: player.slice(0, 4), rival: rival.slice(0, 4) })).toBeNull()
    expect(duelWinner({ player, rival })).toBeNull()
    expect(duelWinner({ player: [...player, true], rival })).toBeNull()
    expect(duelWinner({ player: [...player, true], rival: [...rival, false] })).toBe('player')
    expect(duelWinner({ player: [...player, false], rival: [...rival, true] })).toBe('rival')
  })

  it('en tiro libre la barrera y el efecto cambian el destino del tiro', () => {
    const zone = { x: 1, y: 1 }
    expect(evaluateShot('freeKick', zone, 0.83, 2, 1)).toBe('wall')
    expect(evaluateShot('freeKick', zone, 0.83, 2, 1, -0.7)).toBe('goal')
    expect(evaluateShot('freeKick', { x: 0, y: 0 }, 0.83, 2, 1, -0.7)).toBe('wide')
  })
})
