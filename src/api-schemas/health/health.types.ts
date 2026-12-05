import type { InferOutput } from 'valibot'
import type { GetLivenessResponseSchema, GetReadinessResponseSchema } from '@/api-schemas/health/health.schemas'

export type GetLivenessResponseType = InferOutput<typeof GetLivenessResponseSchema>

export type GetReadinessResponseType = InferOutput<typeof GetReadinessResponseSchema>
