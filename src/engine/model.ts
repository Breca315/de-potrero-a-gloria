import { z } from 'zod'
import { arcadeSchema } from './arcadeModel'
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
  potential: integer(1, 99), morale: rating, value: integer(1), loan: integer(1).optional(), renewed: z.literal(true).optional(),
})
const clubSchema = z.object({ id, name: text(32), color, rating: integer(1, 99) })
const fixture = z.object({ home: id, away: id })
const result = fixture.extend({ homeGoals: integer(0, 29), awayGoals: integer(0, 29) })
const roundResults = z.array(result).length(4)
const shotResult = z.enum(['goal', 'save', 'wide', 'wall'])
export type ShotResult = z.infer<typeof shotResult>
const chance = z.object({
  shot: shotResult.optional(),
  kind: z.enum(['penalty', 'freeKick']), game: roundResults, atHome: z.boolean(), difficulty: integer(1, 5), minute: integer(60, 89),
})
export const gameSchema = z.object({
  version: z.literal(1), arcade: arcadeSchema.optional(), seed: integer(0, 0xffffffff), profile: profileSchema,
  season: integer(1), tier: integer(0, TIERS.length - 1), round: integer(0, 7), funds: integer(),
  morale: rating, board: rating, fans: rating, prestige: rating,
  objective: z.enum(OBJECTIVES), staff: z.enum(['Barrio', 'Formador', 'Analista']), shape: z.enum(['4-4-2', '4-3-3', '3-5-2', '5-3-2']), style: z.enum(STYLES),
  facilities: z.record(z.enum(['estadio', 'cantera', 'entrenamiento']), integer(1, 5)),
  players: z.array(playerSchema).min(11).max(30), preferred: z.array(id).max(30),
  market: z.array(playerSchema).max(12), approached: z.array(id).max(12),
  opponents: z.array(clubSchema).length(7),
  schedule: z.array(z.array(fixture).length(4)).length(7), results: z.array(roundResults).max(7),
  pending: chance.nullable(), event: z.enum(['barrio', 'vestuario']).nullable(),
  ledger: z.array(z.object({ label: text(100), amount: integer(-Number.MAX_SAFE_INTEGER), season: integer(1) })).min(1),
  history: z.array(z.object({
    season: integer(1), tier: integer(0, TIERS.length - 1), place: integer(1, 8), points: integer(0, 21),
    reward: integer(), promoted: z.boolean(), trophy: z.boolean(),
  })),
})
export type Game = z.infer<typeof gameSchema>
export type Profile = z.infer<typeof profileSchema>
export type Player = z.infer<typeof playerSchema>
export type Fixture = z.infer<typeof fixture>
export type Result = z.infer<typeof result>
export type Chance = z.infer<typeof chance>
export type Position = Player['position']
export type Facility = keyof Game['facilities']
export const USER = 'club'
