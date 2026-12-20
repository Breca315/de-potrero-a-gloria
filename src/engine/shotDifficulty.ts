import { z } from 'zod'

const bounded = (min: number, max: number, value: number) => Math.max(min, Math.min(max, value))
const proportion = z.number().min(0).max(1)
export const shotOutcomeSchema = z.enum(['goal', 'save', 'wide', 'wall', 'woodwork'])
export const shotSetupSchema = z.object({
  seed: z.number().int().min(0).max(0xffffffff),
  label: z.enum(['Fácil', 'Normal', 'Difícil', 'Extremo']),
  pressure: z.number().min(0).max(1), green: z.number().min(.04).max(.35),
  yellow: z.number().min(.018).max(.105), speed: z.number().min(.0006).max(.0023),
  variance: z.number().min(0).max(.20), perfect: z.number().min(.24).max(.58),
  technical: proportion, keeper: proportion, taker: z.string().max(60).optional(),
})
export const strikeDetailSchema = z.object({
  outcome: shotOutcomeSchema, quality: z.enum(['perfect', 'good', 'loose', 'miss']),
  x: z.number().min(-.30).max(1.30), y: z.number().min(-.25).max(1.15),
  bend: z.number().min(-.25).max(.25), keeperX: proportion,
  contact: z.enum(['post', 'bar']).optional(), position: proportion,
}).refine(shot => shot.outcome === 'woodwork' ? !!shot.contact : !shot.contact)
export type ShotSetup = z.infer<typeof shotSetupSchema>
export type StrikeDetail = z.infer<typeof strikeDetailSchema>
export type ShotContext = {
  minute: number; difference: number; tier: number; progress: number; stakes: number; final?: boolean;
  rival: number; keeper: number; technical: number; fatigue: number; morale: number; recent?: number; taker?: string;
}

export function difficultyForShot(seed: number, context: ShotContext): ShotSetup {
  const late = bounded(0, 1, (context.minute - 24) / 66)
  const close = bounded(0, 1, 1 - Math.abs(context.difference) * .35)
  const stage = context.final ? 1 : bounded(0, 1, context.progress)
  const pressure = bounded(0, 1, late * .32 + close * .24 + context.stakes * .23 + stage * .12 +
    context.tier / 6 * .09 - Math.max(0, context.difference - 1) * .14)
  const technical = bounded(.20, .98, (context.technical + (context.morale - 65) * .12 - context.fatigue * .20) / 100)
  const keeper = bounded(.25, .99, context.keeper / 100)
  const form = bounded(-1, 1, ((context.recent ?? 60) - 60) / 37)
  const challenge = bounded(0, 1, .14 + pressure * .66 + (context.rival - 52) * .003 +
    (keeper - .53) * .19 - (technical - .55) * .44 + form * .07)
  const green = bounded(.048, .34, .34 - challenge * .292)
  const label = green >= .25 ? 'Fácil' : green >= .15 ? 'Normal' : green >= .08 ? 'Difícil' : 'Extremo'
  return {
    seed: seed >>> 0, label, pressure, technical, keeper, taker: context.taker,
    green,
    yellow: bounded(.022, .103, .103 - challenge * .081),
    speed: .00067 + challenge * .00134,
    variance: .07 + challenge * .105,
    perfect: .58 - challenge * .31,
  }
}

export function practiceDifficulty(seed: number, level: number): ShotSetup {
  const hard = (bounded(1, 5, level) - 1) / 4
  return difficultyForShot(seed, {
    minute: 26 + hard * 58, difference: hard < .5 ? 2 : 0, tier: hard * 5, progress: hard * .8,
    stakes: hard * .8, rival: 48 + hard * 41, keeper: 49 + hard * 38,
    technical: 62 - hard * 8, fatigue: hard * 22, morale: 65,
  })
}
