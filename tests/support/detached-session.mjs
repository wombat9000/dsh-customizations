import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

// DSH 0.3.0 builds every Session over data owned by a `sessionData` service.
// Tests that previously called `Session.create` get the same detached, in-memory
// Session from the pinned DSH graph: array data bound to one private service, no
// persistence, store or Agent.
const require = createRequire(import.meta.url)
const cli = createRequire(require.resolve('@deepseek-ai/dsh/package.json'))
const installed = (name) => import(pathToFileURL(cli.resolve(name)).href)
const { Context } = await installed('@deepseek-ai/cordis')
const { checkSessionLog } = await installed('@deepseek-ai/dsh-session')
const { ArraySessionData, SessionDataService } = await installed('@deepseek-ai/dsh-session-data')
const { Session } = await installed('@deepseek-ai/dsh-session-store')

const owner = new Context()
await owner.plugin(SessionDataService).await()
const service = owner.get('sessionData')

/**
 * Construct a detached Session.
 * @param header - Session header; its `id` names the Session.
 * @param seed - events to replay, as a stored log would hold them. A seeded
 *   header defaults to the empty seed `Session.create(id, [], header)` passed.
 * @param inheritedEventCount - fork-inherited prefix length; 0 for an empty seed.
 */
export function detachedSession(header, seed = undefined, inheritedEventCount = undefined) {
  if (header.isSeeded && seed === undefined) {
    seed = []
    inheritedEventCount ??= 0
  }
  const log = checkSessionLog(header.id, header, seed, inheritedEventCount, 'snapshot')
  return Session.fromData(new ArraySessionData(log, service), { mode: 'create' })
}

export { Session }
