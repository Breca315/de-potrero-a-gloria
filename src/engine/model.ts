import { z } from 'zod'
import { gameplaySchema, trucoTargetSchema } from './gameplay'
import { shotOutcomeSchema, shotSetupSchema, strikeDetailSchema } from './shotDifficulty'
import { arcadeSchema, sessionSchema } from './arcadeModel'
import { OBJECTIVES, POSITIONS, SHIELDS, STYLES, TIERS } from '../data/league'

const integer = (min = 0, max = Number.MAX_SAFE_INTEGER) => z.number().int().min(min).max(max)
const text = (max: number) => z.string().trim().min(1).max(max)
const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const id = text(60)
const rating = integer(0, 100)
export const profileSchema = z.object({
  name: text(32), primary: color, secondary: color, shield: z.enum(SHIELDS), dedication: z.string().trim().max(160),
})
export const playerSchema = z.object({
  id, name: text(60), position: z.enum(POSITIONS), age: integer(16, 60), rating: integer(1, 99),
  potential: integer(1, 99), morale: rating, value: integer(1), loan: integer(1).optional(), renewed: z.literal(true).optional(), fitness: rating.optional(), injury: integer(1, 4).optional(),
})
const clubSchema = z.object({
  id, name: text(32), color, rating: integer(1, 99),
  attack: rating.optional(), defense: rating.optional(), reputation: rating.optional(),
  budget: integer().optional(), style: z.enum(STYLES).optional(), shield: z.enum(SHIELDS).optional(),
})
const fixture = z.object({ home: id, away: id })
const goalCredit = z.object({ id, name: text(60), assist: z.object({ id, name: text(60) }).optional() })
const result = fixture.extend({ homeGoals: integer(0, 51), awayGoals: integer(0, 51), credits: z.array(goalCredit).max(51).optional() })
const roundResults = z.array(result).length(4)
const shotResult = shotOutcomeSchema
export type ShotResult = z.infer<typeof shotResult>
const chance = z.object({
  shot: shotResult.optional(), setup: shotSetupSchema.optional(), strike: strikeDetailSchema.optional(), trucoTarget: trucoTargetSchema.optional(),
  kind: z.enum(['penalty', 'freeKick']), game: roundResults, atHome: z.boolean(), difficulty: integer(1, 5), minute: integer(60, 89),
})
const prepSchema = z.object({
  id: z.enum(['memory', 'keeper', 'vision', 'sequence', 'precision', 'truco']),
  aspect: z.enum(['attack', 'defense', 'squad']),
  reason: text(200), difficulty: integer(1, 5), trucoTarget: trucoTargetSchema.optional(),
})
const momentSchema = z.object({
  kind: z.enum(['penalty', 'freeKick', 'keeper']), atHome: z.boolean(), difficulty: integer(1, 5),
  minute: integer(20, 90), setup: shotSetupSchema.optional(), strike: strikeDetailSchema.optional(), trucoTarget: trucoTargetSchema.optional(), chance: z.number().min(0).max(1), shot: shotResult.optional(),
})
const journeySchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('PRE_MATCH') }),
  z.object({ state: z.literal('EVENT'), trucoTarget: trucoTargetSchema.optional(), session: sessionSchema.optional(), event: z.enum(['derby', 'injury', 'debut', 'slump', 'transfer', 'locker', 'streak', 'record', 'fans', 'decisive']) }),
  z.object({ state: z.literal('CHALLENGE'), prep: prepSchema, session: sessionSchema.optional() }),
  z.object({ state: z.literal('MATCH'), prep: prepSchema, score: rating }),
  z.object({
    state: z.literal('KEY_MOMENT'), prep: prepSchema, score: rating, partial: result,
    others: z.array(result).length(9), rateHome: z.number().min(0).max(4), rateAway: z.number().min(0).max(4),
    moment: momentSchema, session: sessionSchema.optional(),
  }),
  z.object({ state: z.literal('POST_MATCH'), prep: prepSchema, score: rating, results: z.array(result).length(10), occasion: z.enum(['goal', 'miss', 'save', 'conceded']).optional() }),
  z.object({ state: z.literal('COMPLETED'), score: rating, occasion: z.enum(['goal', 'miss', 'save', 'conceded']).optional() }),
])
const h2h = z.object({ rival: text(32), date: integer(1, 19), gf: integer(0, 51), ga: integer(0, 51) })
export const gameSchema = z.object({
  version: z.union([z.literal(1), z.literal(2)]), gameplay: gameplaySchema.optional(), legacyTruco: sessionSchema.optional(), legacyEventTarget: trucoTargetSchema.optional(), journey: journeySchema.optional(),
  lastPrep: prepSchema.shape.id.optional(), lastMoment: momentSchema.shape.kind.optional(),
  positions: z.array(integer(1, 20)).max(19).optional(), arcade: arcadeSchema.optional(), seed: integer(0, 0xffffffff), profile: profileSchema,
  season: integer(1), tier: integer(0, TIERS.length - 1), round: integer(0, 19), funds: integer(),
  morale: rating, board: rating, fans: rating, prestige: rating,
  objective: z.enum(OBJECTIVES), staff: z.enum(['Barrio', 'Formador', 'Analista']), shape: z.enum(['4-4-2', '4-3-3', '3-5-2', '5-3-2']), style: z.enum(STYLES),
  facilities: z.record(z.enum(['estadio', 'cantera', 'entrenamiento']), integer(1, 5)),
  players: z.array(playerSchema).min(11).max(30), preferred: z.array(id).max(30),
  market: z.array(playerSchema).max(12), approached: z.array(id).max(12),
  opponents: z.array(clubSchema).min(7).max(19),
  schedule: z.array(z.array(fixture).min(4).max(10)).min(7).max(19), results: z.array(z.array(result).min(4).max(10)).max(19),
  pending: chance.nullable(), event: z.enum(['barrio', 'vestuario']).nullable(),
  ledger: z.array(z.object({ label: text(100), amount: integer(-Number.MAX_SAFE_INTEGER), season: integer(1) })).min(1),
  history: z.array(z.object({
    season: integer(1), tier: integer(0, TIERS.length - 1), place: integer(1, 20), points: integer(0, 57),
    reward: integer(), promoted: z.boolean(), trophy: z.boolean(),
    relegated: z.boolean().optional(), size: z.union([z.literal(8), z.literal(20)]).optional(),
    meetings: z.array(h2h).max(19).optional(), positions: z.array(integer(1, 20)).max(19).optional(),
  })),
})
export type Game = z.infer<typeof gameSchema>
export type Profile = z.infer<typeof profileSchema>
export type Player = z.infer<typeof playerSchema>
export type Fixture = z.infer<typeof fixture>
export type Result = z.infer<typeof result>
export type Chance = z.infer<typeof chance>
export type Journey = z.infer<typeof journeySchema>
export type Prep = z.infer<typeof prepSchema>
export type Moment = z.infer<typeof momentSchema>
export type Rival = z.infer<typeof clubSchema>
export type Position = Player['position']
export type Facility = keyof Game['facilities']
export const USER = 'club'
