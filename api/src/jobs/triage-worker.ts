import { rmSync, writeFileSync } from 'node:fs'
import { runtime } from '../config/env'
import { ticketRepository } from '../repositories/ticket-repository'
import { classifyTicket } from '../integrations/ai-client'

const interval = runtime.triageInterval
const readinessFile = runtime.workerReadinessFile
if (readinessFile) rmSync(readinessFile, { force: true })
let ready = false

async function runOnce() {
  const tickets = await ticketRepository.findPendingTriage()

  for (const ticket of tickets) {
    try {
      const result = await classifyTicket(ticket)
      await ticketRepository.update(ticket.id, { category: result.category, priority: result.priority, triageStatus: 'done' })
      console.log(`chamado ${ticket.id} triado: ${result.category}/${result.priority}`)
    } catch (err) {
      console.log(`falha na triagem do chamado ${ticket.id}: ${err instanceof Error ? err.message : String(err)}`)
      await ticketRepository.update(ticket.id, { triageStatus: 'failed' })
    }
  }
}

async function loop() {
  try {
    await runOnce()
    if (!ready && readinessFile) {
      writeFileSync(readinessFile, '')
      ready = true
    }
  } catch (err) {
    console.log('erro no worker', err)
  }
  setTimeout(loop, interval)
}

console.log(`worker de triagem rodando a cada ${interval}ms`)
loop()
