import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
})

export function databaseConfig() {
  return schema.parse(process.env)
}

export const runtime = {
  port: process.env.PORT || 4000,
  jwtSecret: process.env.JWT_SECRET || 'dev-secret',
  uploadDir: process.env.UPLOAD_DIR || '/tmp/balcao/uploads',
  workerReadinessFile: process.env.WORKER_READINESS_FILE,
  triageInterval: Number(process.env.TRIAGE_INTERVAL_MS || 2000),
  aiMode: process.env.AI_MODE || 'fake',
  openaiKey: process.env.OPENAI_API_KEY,
}
