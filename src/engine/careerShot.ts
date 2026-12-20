import { currentOpponent, ownScore } from './competition'
import type { Game, Result } from './model'
import { difficultyForShot } from './shotDifficulty'
import { clamp, fitnessOf, lineup } from './simulation'

export function careerShot(game: Game, kind: 'penalty' | 'freeKick', match: Result, minute: number, seed: number, decisive = false) {
  const rival = currentOpponent(game)
  const candidates = lineup(game).filter(slot => slot.player.position !== 'ARQ')
  const technical = ({ player }: typeof candidates[number]) => clamp(player.rating * .78 + player.potential * .22 +
    (kind === 'penalty' ? Number(player.position === 'DEL') * 4 : Number(player.position === 'MED') * 5))
  const taker = [...candidates].sort((a, b) => technical(b) - technical(a) ||
    fitnessOf(b.player) - fitnessOf(a.player) || a.player.id.localeCompare(b.player.id))[0]
  const result = ownScore(match)
  const recent = game.arcade?.recent.filter(entry => entry.id === kind).slice(-5) ?? []
  const defense = rival?.defense ?? rival?.rating ?? 53
  const keeper = clamp(defense + ((rival?.id ?? 'rival').split('').reduce((sum, char) => sum + char.charCodeAt(0), 0) % 17) - 8, 30, 98)
  return difficultyForShot(seed, {
    minute, difference: result.gf - result.ga, tier: game.tier, progress: game.round / (game.schedule.length - 1),
    stakes: decisive ? 1 : .22, final: decisive && game.round === game.schedule.length - 1 && game.tier >= 5,
    rival: rival?.rating ?? 53, keeper, technical: taker ? technical(taker) : 55,
    fatigue: taker ? 100 - fitnessOf(taker.player) : 0,
    morale: taker ? (taker.player.morale + game.morale) / 2 : game.morale, taker: taker?.player.name,
    recent: recent.length ? recent.reduce((sum, entry) => sum + entry.score, 0) / recent.length : undefined,
  })
}
