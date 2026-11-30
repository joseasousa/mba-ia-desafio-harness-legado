import { Router } from 'express'
import multer from 'multer'
import { HttpError } from '../../domain/http-error'
import type { Ticket } from '../../domain/ticket'
import { suggestReply } from '../../integrations/ai-client'
import type { AuthService } from '../../services/auth-service'
import { asyncHandler } from '../errors'
import { requireAuth } from '../middlewares/auth'
import { TicketService } from '../../services/ticket-service'
import { AttachmentService } from '../../services/attachment-service'

export function ticketRoutes(ticketService: TicketService, attachmentService: AttachmentService, authService: AuthService) {
  const router = Router()
  const upload = multer({ storage: multer.memoryStorage() })

  function toTicketJson(t: Ticket) {
    return {
      id: t.id,
      title: t.title,
      description: t.description,
      status: t.status,
      category: t.category,
      priority: t.priority,
      triageStatus: t.triageStatus,
      customerId: t.customerId,
      assigneeId: t.assigneeId,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    }
  }

  function toReplyJson(r: Awaited<ReturnType<TicketService['addReply']>>) {
    return {
      id: r.id,
      ticketId: r.ticketId,
      authorId: r.authorId,
      body: r.body,
      createdAt: r.createdAt.toISOString(),
      author: r.author,
    }
  }

  router.use(requireAuth)

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const result = await ticketService.list(req.user, req.query)
      res.json({ ...result, items: result.items.map(toTicketJson) })
    }),
  )

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.create(req.user, req.body)
      res.status(201).json(toTicketJson(ticket))
    }),
  )

  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.getDetails(req.user, req.params.id)
      res.json({
        ...toTicketJson(ticket),
        replies: ticket.replies.map(toReplyJson),
        attachments: ticket.attachments,
      })
    }),
  )

  router.post(
    '/:id/assign',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.assign(req.user, req.params.id)
      res.json(toTicketJson(ticket))
    }),
  )

  router.post(
    '/:id/resolve',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.resolve(req.user, req.params.id)
      res.json(toTicketJson(ticket))
    }),
  )

  router.post(
    '/:id/replies',
    asyncHandler(async (req, res) => {
      const reply = await ticketService.addReply(req.user, req.params.id, req.body)
      res.status(201).json(toReplyJson(reply))
    }),
  )

  router.post(
    '/:id/attachments',
    upload.single('file'),
    asyncHandler(async (req, res) => {
      const attachment = await attachmentService.upload(req.user, req.params.id, req.file)
      res.status(201).json(attachment)
    }),
  )

  router.post(
    '/:id/suggest-reply',
    asyncHandler(async (req, res) => {
      if (req.user.role === 'customer') {
        throw new HttpError(403, 'forbidden', 'Só atendentes e admins podem pedir sugestão')
      }
      const ticket = await ticketService.getById(req.user, req.params.id)
      const customer = await authService.findById(ticket.customerId)
      const suggestion = await suggestReply({
        customerName: customer ? customer.name : 'cliente',
        title: ticket.title,
        description: ticket.description,
      })
      res.json({ suggestion })
    }),
  )

  return router
}
