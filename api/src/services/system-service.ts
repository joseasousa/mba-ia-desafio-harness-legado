import { checkDatabase } from '../repositories/prisma'
import { readStats } from '../repositories/stats-repository'

export const systemService = {
  checkDatabase,
  stats: readStats,
}

export type SystemService = typeof systemService
