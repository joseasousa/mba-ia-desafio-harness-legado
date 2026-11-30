import express from 'express'
import cors from 'cors'
import { healthRoutes } from './routes/health'
import { authRoutes } from './routes/auth'
import { ticketRoutes } from './routes/tickets'
import { attachmentRoutes } from './routes/attachments'
import { statsRoutes } from './routes/stats'
import { errorHandler, notFoundHandler } from './errors'

import type { AuthService } from '../services/auth-service'
import type { TicketService } from '../services/ticket-service'
import type { AttachmentService } from '../services/attachment-service'
import type { SystemService } from '../services/system-service'

export function createApp(services: {
  auth: AuthService
  tickets: TicketService
  attachments: AttachmentService
  system: SystemService
}) {
  const app = express()

  app.use(cors({ origin: 'http://localhost:5173' }))
  app.use(express.json())

  app.use('/api/health', healthRoutes(services.system))
  app.use('/api/auth', authRoutes(services.auth))
  app.use('/api/tickets', ticketRoutes(services.tickets, services.attachments, services.auth))
  app.use('/api/attachments', attachmentRoutes(services.attachments))
  app.use('/api/stats', statsRoutes(services.system))

  app.use(notFoundHandler)
  app.use(errorHandler)
  return app
}
