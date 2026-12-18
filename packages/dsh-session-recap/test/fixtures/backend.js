import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable, Writable } from 'node:stream'
import { pathToFileURL } from 'node:url'
import * as recap from '../../dist/src/index.js'
import { profileFixture } from '../../../dsh-google-auth/test/profile-fixture.js'
import { dispatch } from '../../../../tests/support/web-request.mjs'

// Match the Steward fixture: resolve only through the repository's pinned CLI.
const require = createRequire(import.meta.url)
const cli = createRequire(require.resolve('@deepseek-ai/dsh/package.json'))
const installed = (name) => {
  const manifest = require(cli.resolve(`@deepseek-ai/${name}/package.json`))
  assert.equal(manifest.version, name === 'cordis' ? '4.2.1' : '0.3.0-rc.4')
  return import(pathToFileURL(cli.resolve(`@deepseek-ai/${name}`)).href)
}
const { Service } = await installed('cordis')
const { ConnectionAuthentication, HostConnectionService } = await installed('dsh-client-connection')
const profiles = new Map()
const { default: SessionStore } = await installed('dsh-session-store')
const { default: SessionData } = await installed('dsh-session-data-persisted')
const { default: SessionProjections } = await installed('dsh-session-projection')
const JsonlSessionPersistence = await installed('dsh-session-persistence-jsonl')
const { SessionPersistence } = await installed('dsh-session-persistence')
export const version = require(cli.resolve('@deepseek-ai/dsh/package.json')).version

export function deferred() {
  let resolve
  const promise = new Promise((done) => {
    resolve = done
  })
  return { promise, resolve }
}

// Model calls use a deterministic fixture. Transport/auth adapters are documented
// below; settings and session persistence are real. Never mount live providers.
export function model() {
  const calls = []
  let gate
  return {
    calls,
    hold() {
      gate = { entered: deferred(), release: deferred() }
      return gate
    },
    listProviders: () => [{ id: 'fixture', name: 'Offline fixture' }],
    listModels: async () => [{ id: 'summary', name: 'Summary' }],
    async prepareCall(config) {
      return {
        config,
        inputModalities: config.model === 'image-only' ? ['image'] : ['text'],
        async *stream(request) {
          calls.push(request)
          const pending = gate
          gate = undefined
          if (pending) {
            pending.entered.resolve(request)
            await Promise.race([
              pending.release.promise,
              new Promise((resolve) =>
                request.signal.addEventListener('abort', resolve, { once: true }),
              ),
            ])
          }
          if (request.signal.aborted) return
          yield {
            type: 'text-delta',
            text: JSON.stringify({
              headline: 'Session restored',
              bullets: ['The user plans an offline integration test.'],
            }),
          }
          yield { type: 'finish', reason: { kind: 'stop' } }
        },
      }
    },
  }
}

const contexts = new Map()

export async function state(t) {
  const directory = await mkdtemp(join(tmpdir(), 'recap-backend-'))
  const previous = process.env.DSH_HOME
  const owned = []
  contexts.set(directory, owned)
  process.env.DSH_HOME = directory
  t.after(async () => {
    try {
      // Drain real persistence before removing state, even after an assertion fails.
      for (const ctx of owned.toReversed()) await ctx.fiber.dispose()
    } finally {
      contexts.delete(directory)
      profiles.delete(directory)
      if (previous === undefined) delete process.env.DSH_HOME
      else process.env.DSH_HOME = previous
      await rm(directory, { recursive: true, force: true })
    }
  })
  return directory
}

export async function backend(t, directory, llm = model()) {
  assert.ok(contexts.has(directory), 'backend requires fixture-owned temporary state')
  const routes = new Map()
  // Deliberate transport adapters: a traced route registry and memory streams
  // replace the listening HTTP server/socket, not Connection's RPC machinery.
  class DormantWebServer extends Service {
    constructor(owner) {
      super(owner, 'webServer')
    }
    register(route) {
      assert.equal(routes.has(route.path), false, 'duplicate RPC route')
      routes.set(route.path, route)
      return () => routes.delete(route.path)
    }
  }
  const setup = (owner) => {
    owner.plugin(DormantWebServer)
    owner.plugin(SessionData)
    owner.plugin(SessionProjections)
    owner.plugin(SessionStore)
    owner.plugin(JsonlSessionPersistence, {
      root: join(directory, 'sessions'),
      compression: 'none',
    })
    owner.provide('llm', llm)
    // Authentication is a fixed capability; this fixture does not test login.
    owner.plugin({
      apply(connectionOwner) {
        new ConnectionAuthentication(connectionOwner)
        connectionOwner.inject(['connection.authentication'], (authenticated) => {
          const connection = new HostConnectionService(authenticated, [])
          // No API-only Peers: only the fixture credential reaches the browser Peer.
          authenticated['connection.authentication'].register({
            authenticate: (request) =>
              request.headers.authorization === 'fixture' ? connection.browserPeer : undefined,
          })
        })
      },
    })
  }
  let shared = profiles.get(directory)
  let ctx
  if (!shared) {
    shared = { setup }
    profiles.set(directory, shared)
    shared.fixture = await profileFixture(t, {
      rows: [{ id: recap.name, name: 'cordis:recap' }],
      builtins: { recap },
      setup: (owner) => shared.setup(owner),
    })
    ctx = shared.fixture.ctx
  } else {
    shared.setup = setup
    ctx = await shared.fixture.start()
  }
  contexts.get(directory).push(ctx)
  assert.ok(ctx.sessions instanceof SessionStore)
  assert.ok(ctx.sessionPersistence instanceof SessionPersistence)
  assert.equal(ctx.sessionPersistence.constructor.name, 'JsonlSessionPersistence')
  const entry = () => ctx.configEditor.entries().find((row) => row.options.id === recap.name)
  async function mount() {
    await ctx.loader.update(entry().id, { disabled: false })
    await ctx.loader.await()
    assert.equal(routes.has(recap.CHANNEL), true)
  }
  assert.equal(routes.has(recap.CHANNEL), true)
  let rpcId = 0
  async function request(endpoint, payload = {}, headers = {}) {
    const route = routes.get(recap.CHANNEL)
    if (!route) return { status: 404 }
    const id = `fixture-${++rpcId}`
    const req = Readable.from([
      Buffer.from(JSON.stringify({ type: 'client-request', rpcId: id, method: endpoint, payload })),
    ])
    req.method = 'POST'
    req.url = `${recap.CHANNEL}/${endpoint}`
    req.headers = {
      host: 'localhost',
      authorization: 'fixture',
      'content-type': 'application/json',
      ...headers,
    }
    const chunks = []
    const res = new Writable({
      write(chunk, encoding, done) {
        chunks.push(Buffer.from(chunk))
        done()
      },
    })
    res.writeHead = (status) => {
      res.status = status
    }
    await dispatch(ctx, route, req, res)
    const text = Buffer.concat(chunks).toString()
    if (res.status !== 200) return { status: res.status, text }
    const envelope = JSON.parse(text)
    assert.equal(envelope.type, 'server-response')
    assert.equal(envelope.rpcId, id)
    return { status: res.status, result: envelope.result }
  }
  async function rpc(endpoint, payload) {
    const response = await request(endpoint, payload)
    assert.equal(response.status, 200)
    return response.result
  }
  // The dormant fixture owns the create/open transaction normally owned by AgentLoop:
  // DSH 0.3.0 Session data stores through the mounted persistence backend itself.
  function publish(data, mode) {
    const session = ctx.sessions.prepare(data, { mode })
    ctx.sessions.enter(session)
    ctx.sessions.announce(session)
    return session
  }
  async function createSession(id = 'recap-session') {
    return publish(await ctx.sessionData.create(id, {}), 'create')
  }
  async function restoreSession(id = 'recap-session') {
    const session = publish(await ctx.sessionData.open(id, { mode: 'write' }), 'restore')
    await session.data.flush()
    return session
  }

  return {
    ctx,
    routes,
    llm,
    rpc,
    request,
    mount,
    createSession,
    restoreSession,
    settingsPath: shared.fixture.profile.patchPath,
    unmount: async () => {
      await ctx.loader.update(entry().id, { disabled: true })
      await ctx.loader.await()
    },
    close: () => ctx.fiber.dispose(),
  }
}

export function userMessage(session, text = 'Plan an offline integration test.') {
  return session.append(
    'user/message',
    {
      id: `user-${session.seq}`,
      role: 'user',
      source: { kind: 'user' },
      content: [{ type: 'text', text }],
    },
    { surfaceOp: 'append' },
  )
}
