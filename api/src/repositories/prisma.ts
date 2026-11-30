import { PrismaClient } from '@prisma/client'
import { databaseConfig } from '../config/env'

const env = databaseConfig()

export const prisma = new PrismaClient({
  datasources: { db: { url: env.DATABASE_URL } },
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
})

export async function checkDatabase() {
  await prisma.$queryRaw`SELECT 1`
}
