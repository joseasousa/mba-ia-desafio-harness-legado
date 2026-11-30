import { Router } from 'express'
import { asyncHandler } from '../errors'
import { requireAuth, requireRole } from '../middlewares/auth'
import type { SystemService } from '../../services/system-service'

export function statsRoutes(system: SystemService) {
  const router = Router()
  router.get('/', requireAuth, requireRole('admin'), asyncHandler(async (_req, res) => {
    res.json(await system.stats())
  }))
  return router
}
