import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const managerRequire = createRequire(
  require.resolve('@deepseek-ai/dsh-client-ui-plugin-manager/package.json'),
)
// 0.3.0 ships SlotCore only in the slots browser bundle; run it as the client
// module loader would, with React as its only possible external.
function loadSlots() {
  const loaded = []
  const window = { __ModuleLoader__: { load: (registration) => loaded.push(registration) } }
  vm.runInNewContext(
    readFileSync(managerRequire.resolve('@deepseek-ai/dsh-client-ui-slots/client'), 'utf8'),
    { window, setTimeout, clearTimeout, queueMicrotask },
  )
  return loaded[0].factory((name) => {
    if (name === 'react') return React
    throw new Error(`unexpected slots external ${name}`)
  })
}
const { SlotCore } = loadSlots()
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildClient, clientPath } from '../scripts/build-client.mjs'
import { CARD_LABELS, CARD_TITLES } from '../dist/src/cards.js'

const source = readFileSync(clientPath, 'utf8')

function loadBundle(react = {}) {
  const registrations = []
  const window = { __ModuleLoader__: { load: (registration) => registrations.push(registration) } }
  // No require, module, exports, process, or React globals exist at script load.
  vm.runInNewContext(source, { window, setTimeout, clearTimeout })
  assert.equal(registrations.length, 1)
  const [{ id, factory }] = registrations
  assert.equal(id, '@wombat9000/dsh-session-recap')
  const requested = []
  const plugin = factory((name) => {
    requested.push(name)
    assert.equal(name, 'react', 'all client externals must be supplied by DSH')
    return react
  })
  return { plugin, requested }
}

test('committed client entry matches reproducible tsdown output', async () => {
  const first = await buildClient()
  assert.equal(first, await buildClient())
  assert.equal(source, first, 'Run node packages/dsh-session-recap/scripts/build-client.mjs')
})

test('built client registers one lazy factory with the existing plugin surface', () => {
  const { plugin, requested } = loadBundle()
  assert.deepEqual([...new Set(requested)], ['react'])
  assert.deepEqual(
    Object.keys(plugin).sort(),
    [
      'inject',
      'apply',
      'createController',
      'RecapCard',
      'RecapAction',
      'SettingsCard',
      'CARD_LABELS',
      'CHANNEL',
    ].sort(),
  )
  assert.deepEqual(Array.from(plugin.inject), ['slots', 'connection', 'remote'])
  assert.equal(plugin.CHANNEL, '/session-recap')
  assert.deepEqual(Object.keys(plugin.CARD_LABELS), CARD_LABELS)
  for (const label of CARD_LABELS) {
    assert.equal(plugin.CARD_LABELS[label].title, CARD_TITLES[label])
  }
})

test('target keyed SlotCore elects the recap row and retires it with its owner', () => {
  const core = new SlotCore()
  const removeOwner = core.register(
    {
      name: 'root',
      children: {
        'conversation.input.dock': { kind: 'list', scope: 'session' },
        'conversation.chat.assistant-actions': { kind: 'list', scope: 'session' },
        'plugins.row.config': { kind: 'keyed', scope: 'root' },
      },
    },
    () => null,
  )
  const { plugin } = loadBundle(React)
  const disposers = []
  plugin.apply({
    get: (name) =>
      name === 'remote'
        ? { $on() {} }
        : {
            rpc: {
              call() {
                throw new Error('summary must not call RPC')
              },
            },
          },
    slots: {
      inject: (_name, register) => register(),
      register: (options, component) => {
        const dispose = core.register(options, component)
        disposers.push(dispose)
        return dispose
      },
    },
  })
  const entries = core.entriesOfSlot('plugins.row.config')
  assert.equal(entries.length, 1)
  const [entry] = entries
  assert.equal(entry.options.key, '@wombat9000/dsh-session-recap#wombat9000-session-recap')
  const summary = renderToStaticMarkup(
    React.createElement(entry.component, { ...entry.inject(), view: 'summary' }),
  )
  assert.match(summary, /Configure automatic session recaps/)
  assert.doesNotMatch(summary, /<form|<button|<input/)
  removeOwner()
  assert.equal(core.entriesOfSlot('plugins.row.config').length, 0)
  assert.equal(core.isLive(entry), false)
  for (const dispose of disposers) dispose()
})

test('built plugin registers existing slots with one shared controller', () => {
  const { plugin } = loadBundle()
  const entries = []
  const events = new Map()
  plugin.apply({
    get: (name) =>
      name === 'remote' ? { $on: (event, handler) => events.set(event, handler) } : { rpc: {} },
    slots: {
      inject: (_name, register) => register(),
      register: (entry, component) => entries.push({ entry, component }),
    },
  })
  assert.deepEqual(
    entries.map(({ entry }) => entry.name),
    ['conversation.input.dock', 'conversation.chat.assistant-actions', 'plugins.row.config'],
  )
  assert.equal(entries[2].entry.key, '@wombat9000/dsh-session-recap#wombat9000-session-recap')
  const dock = entries[0].entry.inject('session-1')
  const action = entries[1].entry.inject('session-1')
  assert.equal(dock.sessionId, 'session-1')
  assert.equal(action.sessionId, 'session-1')
  assert.equal(action.controller, dock.controller)
  assert.equal(entries[2].entry.inject().controller, dock.controller)
  assert.equal(entries[0].component, plugin.RecapCard)
  assert.equal(entries[1].component, plugin.RecapAction)
  assert.equal(events.size, 1)
  let sent
  dock.controller.humanMessageSent = (id) => {
    sent = id
  }
  events.get('api-session/activity')('session-1', 123)
  assert.equal(sent, 'session-1')
  assert.doesNotMatch(
    source,
    /setInterval|dangerouslySetInnerHTML|conversation\.submit|session\.append/,
  )
})
