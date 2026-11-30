import { Router } from 'express'
import type { SystemService } from '../../services/system-service'

export function healthRoutes(system: SystemService) {
  const router = Router()
  router.get('/', async (_req, res) => {
    try {
      await system.checkDatabase()
      res.json({ status: 'ok', db: 'ok' })
    } catch (err) {
      console.log('health: banco fora', err)
      res.status(503).json({ error: 'db_unavailable', message: 'Banco de dados não responde' })
    }
  })
  return router
}
