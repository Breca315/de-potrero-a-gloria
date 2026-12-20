import { z } from 'zod'
import { trucoTargetSchema } from './gameplay'
import { PERSONALITIES } from './truco/rival'

export const ARCADE_IDS = ['truco', 'memory', 'keeper', 'vision', 'sequence', 'precision', 'penalty', 'freeKick'] as const
export const REWARDS = ['transfer', 'facility', 'board', 'sponsor', 'renewal', 'squad', 'attack', 'defense'] as const
const bounded = (max: number) => z.number().int().min(0).max(max)
export const resultSchema = z.object({
  score: bounded(100), duration: bounded(86_400_000), outcome: z.enum(['success', 'miss', 'skip']),
})
const offerSchema = z.object({
  key: z.string().min(1).max(80), id: z.enum(ARCADE_IDS), difficulty: z.number().int().min(1).max(5),
  title: z.string().min(1).max(80), text: z.string().min(1).max(240),
  reward: z.enum(REWARDS), subject: z.string().max(60).optional(),
})
const stepSchema = z.union([
  bounded(40),
  z.enum(['next', 'truco', 'retruco', 'valeCuatro', 'envido', 'realEnvido', 'faltaEnvido', 'quiero', 'noQuiero', 'mazo']),
])
export const sessionSchema = z.object({
  id: z.enum(ARCADE_IDS), seed: bounded(0xffffffff), started: bounded(Number.MAX_SAFE_INTEGER),
  difficulty: z.number().int().min(1).max(5), target: trucoTargetSchema,
  personality: z.enum(PERSONALITIES), offer: offerSchema.optional(),
  actions: z.array(stepSchema).max(1200),
  rounds: z.array(z.object({ score: bounded(100), reaction: bounded(5000) })).max(12),
})
export const arcadeSchema = z.object({
  used: z.array(z.string().max(80)).max(40),
  records: z.partialRecord(z.enum(ARCADE_IDS), resultSchema),
  recent: z.array(z.object({ id: z.enum(ARCADE_IDS), score: bounded(100) })).max(12),
  active: sessionSchema.optional(),
  boost: z.enum(['attack', 'defense', 'squad']).optional(),
  transfer: z.string().max(60).optional(),
  facility: z.string().max(60).optional(),
})
export type ArcadeId = typeof ARCADE_IDS[number]
export type Reward = typeof REWARDS[number]
export type ArcadeResult = z.infer<typeof resultSchema>
export type Offer = z.infer<typeof offerSchema>
export type Session = z.infer<typeof sessionSchema>
export type Arcade = z.infer<typeof arcadeSchema>

export const emptyArcade = (): Arcade => ({ used: [], records: {}, recent: [] })
