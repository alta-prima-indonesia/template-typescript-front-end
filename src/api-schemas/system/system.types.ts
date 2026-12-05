import type { InferOutput } from 'valibot'
import type { GetInfoResponseSchema } from '@/api-schemas/system/system.schemas'

export type GetInfoResponseType = InferOutput<typeof GetInfoResponseSchema>
