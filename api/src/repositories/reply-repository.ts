import { prisma } from './prisma'
import type { Role } from '../domain/ticket'

export type Reply = {
  id: string
  ticketId: string
  authorId: string
  body: string
  createdAt: Date
  author: { id: string; name: string; role: Role }
}

export interface ReplyRepository {
  create(data: { ticketId: string; authorId: string; body: string }): Promise<Reply>
}

class PrismaReplyRepository implements ReplyRepository {
  create(data: { ticketId: string; authorId: string; body: string }) {
    return prisma.reply.create({
      data,
      include: { author: { select: { id: true, name: true, role: true } } },
    })
  }
}

export const replyRepository = new PrismaReplyRepository()
