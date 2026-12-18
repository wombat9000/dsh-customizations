import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import test from 'node:test'
import { seedSession, persistSession, prepareFixtureSession } from './session-fixture.mjs'
import {
  approvalCommandSeed,
  beginCommandTurn,
  endCommandTurn,
  liveCommandCallId,
} from './github-approval-fixture.mjs'
import { githubSessionSeed } from './github-grants-fixture.mjs'
import { githubItemsSeed } from './github-items-fixture.mjs'
import { githubFieldSessionSeed } from './github-field-fixture.mjs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const cli = createRequire(require.resolve('@deepseek-ai/dsh/package.json'))
const installed = (name) => import(pathToFileURL(cli.resolve(`@deepseek-ai/${name}`)).href)
const { Context } = await installed('cordis')
const { SESSION_FORMAT_VERSION } = await installed('dsh-session')
const { default: Sessions } = await installed('dsh-session-store')
const { default: SessionData } = await installed('dsh-session-data-persisted')
const Persistence = await installed('dsh-session-persistence-jsonl')
const { default: Storage } = await installed('dsh-storage')
const StorageJson = await installed('dsh-storage-json')
const StorageDomain = await installed('dsh-storage-domain')
const { default: Projections } = await installed('dsh-session-projection')
const { default: Titles } = await installed('dsh-session-title')
const { default: Agents } = await installed('dsh-agent')
const { default: ProjectionCache } = await installed('dsh-session-projection-cache')
import { waitForFixture } from './global-setup.mjs'

function fixture(failure) {
  const calls = []
  let events
  const ctx = {
    sessionData: {
      async create(header, options) {
        assert.equal(header.id, 'visual-test-history')
        assert.equal(header.isSeeded, false)
        calls.push('create')
        if (failure === 'create') throw Error(failure)
        events = options.seed
        return {
          header,
          snapshotEvents: () => events,
          async flush() {
            calls.push('flush')
            if (failure === 'flush') throw Error(failure)
          },
          async close() {
            calls.push('close data')
          },
        }
      },
    },
    sessions: {
      prepare(data, options) {
        assert.equal(options.mode, 'create')
        calls.push('prepare')
        return { id: data.header.id, header: data.header, data, snapshotEvents: () => events }
      },
    },
    sessionProjectionCache: {
      async write() {
        calls.push('write cache')
        if (failure === 'cache') throw Error(failure)
      },
    },
    sessionPersistence: {
      async open(id, access) {
        assert.equal(id, 'visual-test-history')
        assert.equal(access, 'read')
        calls.push('open reader')
        return {
          async read() {
            calls.push('read')
            if (failure === 'read') throw Error(failure)
            return { events: failure === 'mismatch' ? [] : events }
          },
          async close() {
            calls.push('close reader')
          },
        }
      },
    },
  }
  return { ctx, calls }
}

test('visual seed creates, flushes, releases and reopens its Session data without an agent', async () => {
  const { ctx, calls } = fixture()
  assert.equal(await seedSession(ctx), 'visual-test-history')
  assert.deepEqual(calls, [
    'create',
    'prepare',
    'flush',
    'close data',
    'open reader',
    'read',
    'close reader',
    'write cache',
  ])
})
for (const failure of ['create', 'flush', 'read', 'mismatch', 'cache']) {
  test(`visual seed releases its data and publishes no cache on ${failure} failure`, async () => {
    const { ctx, calls } = fixture(failure)
    await assert.rejects(seedSession(ctx))
    if (failure !== 'create') assert.ok(calls.includes('close data'))
    if (failure === 'cache') assert.deepEqual(calls.slice(-2), ['close reader', 'write cache'])
    else {
      assert.ok(!calls.includes('write cache'))
      if (['read', 'mismatch'].includes(failure)) assert.equal(calls.at(-1), 'close reader')
      else assert.ok(!calls.includes('open reader'))
    }
  })
}

test('all synthetic histories reopen through native V4 persistence without tools or models', async (t) => {
  assert.equal(SESSION_FORMAT_VERSION, 4)
  const directory = await mkdtemp(join(tmpdir(), 'dsh-v4-seeds-'))
  const ctx = new Context()
  t.after(async () => {
    await ctx.fiber.dispose()
    await rm(directory, { recursive: true, force: true })
  })
  await ctx.plugin(Persistence, { root: directory, compression: 'none' }).await()
  await ctx.plugin(SessionData).await()
  await ctx.plugin(Projections).await()
  await ctx.plugin(Sessions).await()
  await ctx.plugin(Storage).await()
  await ctx.plugin(StorageJson, { root: join(directory, 'cache') }).await()
  await ctx.plugin(StorageDomain, { backend: 'json' }).await()
  // Session titles inject the Agent registry; no Agent is ever created here.
  await ctx.plugin(Agents).await()
  await ctx.plugin(Titles, { fallbackMaxWords: 5, fallbackMaxBytes: 40, maxTitleBytes: 80 }).await()
  await ctx.plugin(ProjectionCache, { writeEveryEvents: 200, writeIntervalMs: 5000 }).await()
  await seedSession(ctx)
  for (const factory of [
    approvalCommandSeed,
    githubSessionSeed,
    githubItemsSeed,
    githubFieldSessionSeed,
  ]) {
    const fixture = factory(directory)
    const session = await prepareFixtureSession(ctx, fixture.id, fixture.options)
    await persistSession(ctx, session)
    const reader = await ctx.sessionPersistence.open(session.id, 'read')
    try {
      const stored = (await reader.read()).events
      assert.deepEqual(stored, session.snapshotEvents())
      assert.equal(
        stored.findLast((event) => event.type === 'session/title')?.data.title,
        basename(session.header.cwd),
        'native sidebar navigation requires an explicit persisted fixture title',
      )
    } finally {
      await reader.close()
    }
    if (factory !== approvalCommandSeed) continue
    // The seed released its handle; reopen for writing as a resumed Session.
    const live = ctx.sessions.prepare(await ctx.sessionData.open(session.id, { mode: 'write' }), {
      mode: 'restore',
    })
    const prior = live.snapshotEvents().length
    // Prepared Sessions stay read-only until the store announces them.
    t.after(ctx.sessions.enter(live))
    ctx.sessions.announce(live)
    for (const turn of [2, 3]) {
      beginCommandTurn(live, turn)
      endCommandTurn(live, turn)
    }
    const advertised = live
      .snapshotEvents()
      .filter((event) => event.type === 'assistant/message')
      .flatMap((event) =>
        event.data.message.content
          .filter((block) => block.type === 'tool-call')
          .map((block) => block.id),
      )
    assert.equal(
      new Set(advertised).size,
      advertised.length,
      'each live call has a distinct chat-node identity',
    )
    const tail = live.snapshotEvents(prior)
    assert.equal(tail.filter((event) => event.type === 'tool/call').length, 2)
    assert.equal(
      fixture.options.seed.some((event) => event.type === 'tool/call'),
      false,
    )
    assert.equal(
      fixture.options.seed.find((event) => event.type === 'tool/result').data.error.code,
      'TOOL_NOT_STARTED',
    )
    for (const event of tail.filter((event) => event.type === 'tool/result')) {
      assert.equal(event.data.error.code, 'TOOL_CANCELLED')
      assert.equal(event.data.message.role, 'tool')
      assert.equal(event.data.message.toolCallId, liveCommandCallId(event.data.turn))
    }
    // The Session's own data holds the write handle and stores the live tail.
    await live.data.flush()
    const reopened = await ctx.sessionPersistence.open(live.id, 'read')
    try {
      assert.deepEqual((await reopened.read()).events, live.snapshotEvents())
    } finally {
      await reopened.close()
    }
  }
  const headers = await ctx.sessionPersistence.list()
  assert.equal(headers.length, 5)
  for (const { header } of headers) {
    assert.equal(
      // 0.3.0 serves checkpoint rows; the title projection's state is the text.
      ctx.sessionProjectionCache.checkpointRowsForHeader(header)?.title?.val,
      basename(header.cwd),
      'cold sidebar titles must be available before any session is activated',
    )
  }
  assert.equal(ctx.get('tools'), undefined)
  assert.equal(ctx.get('llm'), undefined)
  for (const { header } of headers) assert.equal(ctx.agents.get(header.id), undefined)
})

test('bootstrap refuses a ready Web listener without a verified seed', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'dsh-seed-test-'))
  try {
    await assert.rejects(waitForFixture(directory, 1), /did not persist and reopen/)
    await writeFile(join(directory, '.visual-fixture-ready'), 'wrong')
    await assert.rejects(waitForFixture(directory, 1), /Unexpected visual fixture identity/)
    await writeFile(join(directory, '.visual-fixture-ready'), 'visual-test-history')
    await waitForFixture(directory, 1)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
