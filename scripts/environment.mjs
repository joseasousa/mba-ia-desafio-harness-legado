import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync, linkSync, mkdirSync, readFileSync, realpathSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const hash = input => createHash('sha256').update(input).digest('hex').slice(0, 16)
function run(command, args, { capture = false, ...options } = {}) {
  const result = spawnSync(command, args, {
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
    ...options,
  })
  if (result.status !== 0) throw result.error ?? new Error(`${command} ${args.slice(0, 4).join(' ')} falhou (${result.status ?? result.signal})`)
  return capture ? result.stdout.trim() : undefined
}
const git = (...args) => run('git', args, { capture: true })
const docker = (...args) => run('docker', args, { capture: true })
const common = realpathSync(git('rev-parse', '--path-format=absolute', '--git-common-dir'))
const root = realpathSync(process.cwd())
const uploads = resolve('.balcao/uploads')
const shared = 'balcao-db-' + hash(common)
const project = 'balcao-app-' + hash(root)
const database = 'balcao_' + hash(root)
const env = { ...process.env, BALCAO_DATABASE: database, BALCAO_SHARED: shared, BALCAO_PROJECT: project }

function compose(name, file, args, capture = false) {
  return run('docker', ['compose', '--project-name', name, '-f', file, ...args], { capture, env })
}
const db = (...args) => compose(shared, 'docker-compose.yml', args)
const app = (...args) => compose(project, 'compose.worktree.yml', args)
const lock = join(common, 'balcao.lock')
const token = join(common, `balcao-lock-${process.pid}`)

function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    if (error.code === 'ESRCH') return false
    throw error
  }
}

async function acquireLock() {
  writeFileSync(token, String(process.pid))
  try {
    const deadline = Date.now() + 300_000
    while (Date.now() < deadline) {
      try {
        linkSync(token, lock)
        return
      } catch (error) {
        if (error.code !== 'EEXIST') throw error
      }
      try {
        const owner = Number(readFileSync(lock, 'utf8'))
        if (!alive(owner) && Number(readFileSync(lock, 'utf8')) === owner) unlinkSync(lock)
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
      await delay(250)
    }
    throw new Error('Tempo esgotado aguardando outra subida ou descida do Balcão')
  } finally {
    unlinkSync(token)
  }
}

function prepareGates() {
  for (const dir of ['.', 'api', 'web']) {
    const manifest = readFileSync(join(dir, 'package-lock.json'))
    const marker = join(dir, 'node_modules/.balcao-install')
    const version = hash(Buffer.concat([manifest, Buffer.from(process.version)]))
    if (existsSync(marker) && readFileSync(marker, 'utf8') === version) continue
    run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: dir })
    if (dir === 'api') run(process.execPath, ['node_modules/prisma/build/index.js', 'generate'], { cwd: dir })
    writeFileSync(marker, version)
  }
  git('config', 'core.hooksPath', '.githooks')
}

function runningCopies() {
  return docker('ps', '-q', '--filter', `label=dev.balcao.shared=${shared}`)
}

function stopSharedIfUnused() {
  if (!runningCopies()) db('stop', 'db')
}

function down() {
  if (docker('ps', '-aq', '--filter', `label=com.docker.compose.project=${project}`)) app('down')
  if (docker('ps', '-q', '--filter', `label=com.docker.compose.project=${shared}`)) stopSharedIfUnused()
}

function port(service, target) {
  return compose(project, 'compose.worktree.yml', ['port', service, target], true)
}

function up() {
  mkdirSync(uploads, { recursive: true })
  const existing = docker('ps', '-q', '--filter', `label=com.docker.compose.project=${project}`)
  try {
    db('up', '-d', '--wait', '--wait-timeout', '90')
    const sql = `SELECT 'CREATE DATABASE ${database}' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '${database}')
\\gexec
`
    run('docker', ['compose', '--project-name', shared, '-f', 'docker-compose.yml',
      'exec', '-T', 'db', 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'balcao', '-d', 'postgres'],
    { input: sql, stdio: ['pipe', 'inherit', 'inherit'] })
    app('build', 'api', 'web')
    app('run', '--rm', '--no-deps', 'migrate')
    app('up', '-d', '--wait', '--wait-timeout', '90', 'api', 'worker', 'web')
    console.log(`API: http://${port('api', '4000')}\nFront: http://${port('web', '5173')}\nBanco: ${database}\nAnexos: ${uploads}`)
  } catch (error) {
    try {
      app('logs', '--tail', '35')
      if (!existing) down()
    } catch (cleanupError) {
      console.error(cleanupError.message)
    }
    throw error
  }
}

try {
  docker('info', '--format', '{{.ServerVersion}}')
  await acquireLock()
  try {
    if (process.argv[2] === 'up') {
      prepareGates()
      up()
    }
    else down()
  } finally {
    unlinkSync(lock)
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
