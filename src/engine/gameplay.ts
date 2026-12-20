import { z } from 'zod'

export const trucoTargetSchema = z.union([z.literal(3), z.literal(6), z.literal(9), z.literal(15), z.literal(30)])
export type TrucoTarget = z.infer<typeof trucoTargetSchema>
export const gameplaySchema = z.object({
  mode: z.enum(['mixed', 'truco', 'sports']),
  careerPoints: trucoTargetSchema,
  practicePoints: trucoTargetSchema,
})
export type Gameplay = z.infer<typeof gameplaySchema>
export const DEFAULT_GAMEPLAY: Gameplay = { mode: 'mixed', careerPoints: 6, practicePoints: 6 }
export const gameplayOf = (game: { gameplay?: Gameplay }) => game.gameplay ?? DEFAULT_GAMEPLAY
