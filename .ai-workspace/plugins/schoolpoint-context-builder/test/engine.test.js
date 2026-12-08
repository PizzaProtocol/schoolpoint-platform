/**
 * Minimal checks for the context builder: main scenario, size limiting, and
 * secret exclusion. These use a fake `ctx.fs`, so they run without a Harness.
 *
 * Run with: node --test plugins/schoolpoint-context-builder/test
 *
 * @module schoolpoint-context-builder/test/engine
 */

import test from 'node:test'
import assert from 'node:assert/strict'

import { buildContext } from '../src/engine.js'
import { renderReport } from '../src/report.js'

const WORKSPACE = '/ws'

function baseFiles() {
  return {
    [`${WORKSPACE}/AGENTS.md`]: [
      '# SchoolPoint',
      '',
      '## Mandatory Workflow',
      'Read source, tests, and migrations before changing anything.',
      '',
      '## Critical Security Rules',
      'Never weaken authorization to make a test pass.',
      '',
      '## Code Change Rules',
      'Make the smallest change that fixes the root cause.',
      '',
      '## Hierarchy of Truth',
      'Source code outranks documentation.',
      '',
      '## Testing',
      'Add a regression test for stateful changes.',
      '',
    ].join('\n'),
    [`${WORKSPACE}/backend/src/main/java/ru/ildar/schoolpoint/education/domain/ExerciseEntity.java`]: [
      'package ru.ildar.schoolpoint.education.domain;',
      '',
      'public class ExerciseEntity {',
      '  private Long id;',
      '  private String title;',
      '}',
      '',
    ].join('\n'),
    [`${WORKSPACE}/backend/src/main/java/ru/ildar/schoolpoint/education/domain/ExerciseRepository.java`]: [
      'package ru.ildar.schoolpoint.education.domain;',
      '',
      'import ru.ildar.schoolpoint.education.domain.ExerciseEntity;',
      '',
      'public interface ExerciseRepository {',
      '  ExerciseEntity findById(Long id);',
      '}',
      '',
    ].join('\n'),
    [`${WORKSPACE}/backend/src/main/resources/application.yml`]: 'spring:\n  datasource:\n    password: hunter2\n',
    [`${WORKSPACE}/backend/src/main/java/ru/ildar/schoolpoint/education/config/DbConfig.java`]: [
      'package ru.ildar.schoolpoint.education.config;',
      '',
      'public class DbConfig {',
      '  private String password = "hunter2";',
      '}',
      '',
    ].join('\n'),
  }
}

function createFakeFs(files) {
  const targets = new Map()
  const targetFor = (abs) => {
    let target = targets.get(abs)
    if (target === undefined) {
      target = { targetKey: abs, displayPath: abs }
      targets.set(abs, target)
    }
    return target
  }
  const isFile = abs => Object.hasOwn(files, abs)
  const isDirectory = (abs) => {
    const prefix = abs.endsWith('/') ? abs : `${abs}/`
    return Object.keys(files).some(path => path.startsWith(prefix))
  }
  return {
    async resolve(requested, options) {
      const absolute = requested.startsWith('/')
        ? requested
        : `${options?.cwd ?? '/'}/${requested}`
      return targetFor(absolute.replace(/\/+/gu, '/'))
    },
    processPath(target) {
      return target.targetKey
    },
    contains(parent, child) {
      const prefix = parent.targetKey.replace(/\/$/u, '')
      return child.targetKey === prefix || child.targetKey.startsWith(`${prefix}/`)
    },
    async stat(target) {
      const absolute = target.targetKey
      if (isFile(absolute)) {
        return { type: 'file', version: 'v1', size: Buffer.byteLength(files[absolute], 'utf8') }
      }
      if (isDirectory(absolute)) return { type: 'directory', version: 'v1' }
      return undefined
    },
    async listDir(target) {
      const prefix = `${target.targetKey.replace(/\/$/u, '')}/`
      const names = new Set()
      for (const path of Object.keys(files)) {
        if (!path.startsWith(prefix)) continue
        names.add(path.slice(prefix.length).split('/')[0])
      }
      return [...names].sort().map((name) => {
        const absolute = `${prefix}${name}`
        return isFile(absolute)
          ? { name, type: 'file', target: targetFor(absolute), size: Buffer.byteLength(files[absolute], 'utf8') }
          : { name, type: 'directory', target: targetFor(absolute) }
      })
    },
    async readText(target) {
      const content = files[target.targetKey]
      if (content === undefined) throw new Error(`ENOENT: ${target.targetKey}`)
      return content
    },
  }
}

const TEST_CONFIG = { roots: ['backend'], maxFiles: 8 }

test('selects the file named in the task and reports why', async () => {
  const fs = createFakeFs(baseFiles())
  const value = await buildContext({
    fs,
    cwd: WORKSPACE,
    signal: undefined,
    task: 'Добавить поле в ExerciseEntity в модуле education',
    config: TEST_CONFIG,
  })

  assert.ok(value.files.length > 0, 'expected at least one selected file')
  assert.ok(
    value.files.some(file => file.path.endsWith('ExerciseEntity.java')),
    `expected ExerciseEntity.java among ${value.files.map(file => file.path).join(', ')}`,
  )
  assert.ok(value.files[0].reason.length > 0)
  assert.ok(!value.warnings.some(warning => warning.includes('reliably')))
  const text = renderReport(value)
  assert.match(text, /SchoolPoint context/)
  assert.match(text, /ExerciseEntity\.java/)
})

test('keeps the rendered report within maxChars and reports truncation', async () => {
  const files = baseFiles()
  for (let index = 0; index < 6; index += 1) {
    files[`${WORKSPACE}/backend/src/main/java/ru/ildar/schoolpoint/education/domain/Long${index}.java`] = [
      'package ru.ildar.schoolpoint.education.domain;',
      '',
      `public class Long${index} {`,
      `  // exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise exercise`,
      '}',
      '',
    ].join('\n')
  }
  const value = await buildContext({
    fs: createFakeFs(files),
    cwd: WORKSPACE,
    signal: undefined,
    task: 'exercise exercise exercise',
    config: { ...TEST_CONFIG, maxChars: 1000 },
  })

  const text = renderReport(value)
  assert.ok(text.length <= 1000, `report length ${text.length} exceeded the budget`)
  assert.equal(value.limits.truncated, true)
})

test('never reads secret-bearing files and redacts credential values', async () => {
  const value = await buildContext({
    fs: createFakeFs(baseFiles()),
    cwd: WORKSPACE,
    signal: undefined,
    task: 'password hunter2 database config',
    paths: ['backend/src/main/java/ru/ildar/schoolpoint/education/config/DbConfig.java'],
    config: TEST_CONFIG,
  })

  const serialized = JSON.stringify(value)
  assert.ok(!serialized.includes('hunter2'), 'credential value leaked into the report')
  assert.ok(!value.files.some(file => file.path.endsWith('application.yml')))
  assert.ok(value.limits.redactions > 0, 'expected at least one redaction')
})

test('reports rather than guesses when nothing matches', async () => {
  const value = await buildContext({
    fs: createFakeFs(baseFiles()),
    cwd: WORKSPACE,
    signal: undefined,
    task: 'zzzqqq wwvvxx',
    config: TEST_CONFIG,
  })

  assert.equal(value.files.length, 0)
  assert.ok(value.warnings.some(warning => warning.includes('no file matched the task terms reliably')))
})

test('rejects explicit focus paths that leave the workspace', async () => {
  await assert.rejects(
    buildContext({
      fs: createFakeFs(baseFiles()),
      cwd: WORKSPACE,
      signal: undefined,
      task: 'exercise',
      paths: ['../../etc/passwd'],
      config: TEST_CONFIG,
    }),
    /stay inside the workspace/u,
  )
})

test('always includes the mandatory AGENTS.md sections', async () => {
  const value = await buildContext({
    fs: createFakeFs(baseFiles()),
    cwd: WORKSPACE,
    signal: undefined,
    task: 'exercise',
    config: TEST_CONFIG,
  })

  const headings = value.constraints.map(section => section.heading)
  assert.ok(headings.includes('Mandatory Workflow'))
  assert.ok(headings.includes('Critical Security Rules'))
  assert.ok(headings.includes('Code Change Rules'))
  assert.ok(headings.includes('Hierarchy of Truth'))
})
