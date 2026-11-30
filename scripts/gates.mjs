import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import ts from 'typescript'

const root = process.cwd()
const findings = new Set()
const name = file => relative(root, resolve(root, file))
const report = (id, file, detail = '') => findings.add(`${id} ${name(file)}${detail ? ` ${detail}` : ''}`)
const packages = ['api', 'web']

function run(id, file, cwd, command, args, parse) {
  try {
    const result = spawnSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
    const before = findings.size
    if (result.error) throw result.error
    parse(result.stdout)
    if (result.status !== 0 && findings.size === before) {
      report(id, file, 'falha na ferramenta')
      console.error(result.stderr || result.stdout)
    }
  } catch (error) {
    report(id, file, 'falha na ferramenta')
    console.error(error.message)
  }
}

for (const pkg of packages) {
  run('G1', `${pkg}/tsconfig.json`, root, process.execPath, [
    'node_modules/typescript/bin/tsc', '-p', `${pkg}/tsconfig.json`, '--noEmit', '--pretty', 'false',
  ], output => {
    for (const line of output.split('\n')) {
      const match = line.match(/^(.+?)\((\d+,\d+)\): error (.+)$/)
      if (match) report('G1', match[1], `${match[2]} ${match[3]}`)
    }
  })
}

run('G2', 'eslint.config.mjs', root, process.execPath, [
  'node_modules/eslint/bin/eslint.js', '{api,web}/**/*.{ts,tsx,mts,cts}', '--max-warnings', '0', '-f', 'json',
], output => {
  for (const file of JSON.parse(output)) {
    for (const message of file.messages) report('G2', file.filePath, `${message.line}:${message.column} ${message.message}`)
  }
})

const testDirectory = mkdtempSync(join(tmpdir(), 'balcao-tests-'))
try {
  const resultFile = join(testDirectory, 'results.json')
  run('G3', 'api/vitest.config.mts', resolve('api'), process.execPath, [
    'node_modules/vitest/vitest.mjs', 'run', '--reporter=json', '--outputFile=' + resultFile,
  ], () => {
    for (const test of JSON.parse(readFileSync(resultFile, 'utf8')).testResults) {
      if (test.status !== 'failed') continue
      const failures = test.assertionResults.filter(assertion => assertion.status === 'failed')
      if (!failures.length) report('G3', test.name)
      for (const failure of failures) report('G3', test.name, failure.fullName.replace(/\s+/g, ' '))
    }
  })
} finally {
  rmSync(testDirectory, { recursive: true, force: true })
}

function moduleNames(node) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return [node.moduleSpecifier]
  if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) return [node.moduleReference.expression]
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) return [node.argument.literal]
  if (ts.isCallExpression(node) && (
    node.expression.kind === ts.SyntaxKind.ImportKeyword ||
    (ts.isIdentifier(node.expression) && node.expression.text === 'require')
  )) return [node.arguments[0]]
  return []
}

function property(node, key) {
  return (ts.isPropertyAccessExpression(node) && node.name.text === key) ||
    (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression) && node.argumentExpression.text === key)
}

const within = (file, folder) => file.startsWith(folder + '/')
const packageImport = (specifier, pkg) => specifier === pkg || within(specifier, pkg)
function architecture() {
  const graph = new Map()
  for (const pkg of packages) {
    const configFile = resolve(pkg, 'tsconfig.json')
    const config = ts.readConfigFile(configFile, ts.sys.readFile)
    const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, resolve(pkg))
    const scan = ts.sys.readDirectory(resolve(pkg), ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'], ['**/node_modules/**', '**/dist/**'])
    for (const absolute of scan) {
      const file = name(absolute)
      const source = ts.createSourceFile(absolute, readFileSync(absolute, 'utf8'), ts.ScriptTarget.Latest, true)
      const src = within(file, `${pkg}/src`)
      const edges = new Set()
      if (src) graph.set(file, edges)
      const checkEnvironment = src && !within(file, `${pkg}/src/config`)
      const processNames = new Set(['process'])
      function envViolation(node) {
        report('G5', file, String(source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1))
      }
      if (checkEnvironment && pkg === 'api') {
        for (const statement of source.statements) {
          if (!ts.isImportDeclaration(statement) || !ts.isStringLiteralLike(statement.moduleSpecifier)) continue
          if (!['process', 'node:process'].includes(statement.moduleSpecifier.text)) continue
          const clause = statement.importClause
          if (clause?.name) processNames.add(clause.name.text)
          const bindings = clause?.namedBindings
          if (bindings && ts.isNamespaceImport(bindings)) processNames.add(bindings.name.text)
          if (bindings && ts.isNamedImports(bindings)) {
            for (const element of bindings.elements) {
              const imported = (element.propertyName ?? element.name).text
              if (imported === 'default') processNames.add(element.name.text)
              if (imported === 'env') envViolation(element)
            }
          }
        }
      }
      function isEnvironmentBase(base) {
        while (ts.isParenthesizedExpression(base)) base = base.expression
        if (pkg === 'web') return ts.isMetaProperty(base) && base.keywordToken === ts.SyntaxKind.ImportKeyword
        return (ts.isIdentifier(base) && processNames.has(base.text)) ||
          (property(base, 'process') && ts.isIdentifier(base.expression) && ['global', 'globalThis'].includes(base.expression.text)) ||
          (ts.isCallExpression(base) && ts.isIdentifier(base.expression) && base.expression.text === 'require' &&
            base.arguments.length === 1 && ts.isStringLiteralLike(base.arguments[0]) &&
            ['process', 'node:process'].includes(base.arguments[0].text))
      }
      function visit(node) {
        for (const literal of moduleNames(node)) {
          if (!literal || !ts.isStringLiteralLike(literal)) continue
          const specifier = literal.text
          const found = ts.resolveModuleName(specifier, absolute, options, ts.sys).resolvedModule
          const target = found ? name(found.resolvedFileName) : specifier.startsWith('.') ? name(resolve(absolute, '..', specifier)) : ''
          if (src && within(target, `${pkg}/src`)) edges.add(target)
          const prisma = packageImport(specifier, '@prisma/client')
          if (within(file, 'api/src/http') && (prisma || within(target, 'api/src/repositories'))) report('G4', file, specifier)
          if (within(file, 'api/src/services') && (['express', 'multer'].some(dep => packageImport(specifier, dep)) || within(target, 'api/src/http'))) report('G6', file, specifier)
          if (packageImport(specifier, 'openai') && !within(file, 'api/src/integrations')) report('G7', file, specifier)
          if (pkg === 'web' && within(target, 'api')) report('G8', file, specifier)
          if (src && pkg === 'api' && prisma && !within(file, 'api/src/repositories')) report('G12', file, specifier)
          if (within(file, 'api/src/http') && within(target, 'api/src/integrations')) report('G13', file, specifier)
        }
        if (checkEnvironment && property(node, 'env') && isEnvironmentBase(node.expression)) envViolation(node)
        if (checkEnvironment && ts.isVariableDeclaration(node) && node.initializer &&
            ts.isObjectBindingPattern(node.name) && isEnvironmentBase(node.initializer)) {
          for (const element of node.name.elements) {
            const key = element.propertyName ?? element.name
            if ((ts.isIdentifier(key) || ts.isStringLiteralLike(key)) && key.text === 'env') envViolation(element)
          }
        }
        ts.forEachChild(node, visit)
      }
      visit(source)
      if (src) {
        const seenComments = new Set()
        const scanComments = node => {
          for (const comment of [...(ts.getLeadingCommentRanges(source.text, node.pos) ?? []), ...(ts.getTrailingCommentRanges(source.text, node.end) ?? [])]) {
            if (seenComments.has(comment.pos)) continue
            seenComments.add(comment.pos)
            if (/@ts-(ignore|expect-error|nocheck)\b|eslint-disable\b/.test(source.text.slice(comment.pos, comment.end))) {
              report('G11', file, String(source.getLineAndCharacterOfPosition(comment.pos).line + 1))
            }
          }
          for (const child of node.getChildren(source)) scanComments(child)
        }
        scanComments(source)
      }
    }
  }
  const index = new Map()
  const low = new Map()
  const stack = []
  const onStack = new Set()
  function visit(file) {
    index.set(file, index.size)
    low.set(file, index.get(file))
    stack.push(file)
    onStack.add(file)
    const edges = graph.get(file) ?? new Set()
    for (const edge of edges) {
      if (!index.has(edge)) {
        visit(edge)
        low.set(file, Math.min(low.get(file), low.get(edge)))
      } else if (onStack.has(edge)) {
        low.set(file, Math.min(low.get(file), index.get(edge)))
      }
    }
    if (low.get(file) !== index.get(file)) return
    const component = []
    let member
    do {
      member = stack.pop()
      onStack.delete(member)
      component.push(member)
    } while (member !== file)
    if (component.length > 1 || edges.has(file)) {
      for (const cyclic of component) report('G9', cyclic)
    }
  }
  for (const file of graph.keys()) {
    if (!index.has(file)) visit(file)
  }
}
try {
  architecture()
} catch (error) {
  report('G4–G9/G11–G13', 'scripts/gates.mjs', 'falha na análise')
  console.error(error)
}

run('G10', 'knip.json', root, process.execPath, [
  'node_modules/knip/bin/knip.js', '--reporter', 'json', '--no-config-hints', '--no-exit-code', '--workspace', 'api', '--workspace', 'web',
], output => {
  const { files, issues } = JSON.parse(output)
  for (const file of files) {
    if (packages.some(pkg => within(file, pkg))) report('G10', file, 'arquivo sem uso')
  }
  for (const issue of issues) {
    if (!packages.some(pkg => within(issue.file, pkg))) continue
    for (const [kind, entries] of Object.entries(issue)) {
      if (!Array.isArray(entries)) continue
      for (const entry of entries) report('G10', issue.file, `${kind} ${entry.name}`)
    }
  }
})

for (const finding of [...findings].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) console.error(finding)
if (findings.size) process.exitCode = 1
else console.log('G1–G13 passaram.')
