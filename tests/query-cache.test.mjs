import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const source = readFileSync(new URL('../src/lib/queryCache.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const { createQueryCache } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
test('fresh navigation reuses data; forced refresh replaces it', async () => {
 const cache = createQueryCache(); let calls = 0
 const load = async () => ++calls
 assert.equal(await cache.fetch('/tasks', load), 1)
 assert.equal(await cache.fetch('/tasks', load), 1)
 assert.equal(await cache.fetch('/tasks', load, true), 2)
})
test('concurrent requests share one loader and notify subscribers', async () => {
 const cache = createQueryCache(); let calls = 0; let notifications = 0
 cache.subscribe(() => notifications++)
 await Promise.all([cache.fetch('/a', async () => ++calls), cache.fetch('/a', async () => ++calls)])
 assert.equal(calls, 1); assert.ok(notifications >= 2)
})
test('clearing cache rejects writes from an old session request', async () => {
 const cache = createQueryCache(); let finish
 const pending = cache.fetch('/private', () => new Promise(resolve => { finish = resolve }))
 await Promise.resolve(); cache.invalidate(); finish('old-account'); await pending
 assert.equal(cache.read('/private').data, null)
})
test('invalidation includes query variants and errors preserve cached content', async () => {
 const cache = createQueryCache()
 cache.mutate('/tasks?status=todo', [1]); cache.invalidate('/tasks')
 assert.equal(cache.read('/tasks?status=todo').data, null)
 cache.mutate('/a', [2]); await cache.fetch('/a', async () => { throw Error('offline') }, true)
 assert.deepEqual(cache.read('/a').data, [2]); assert.equal(cache.read('/a').error, 'offline')
})

test('write invalidates nested endpoints without removing their visible data', async () => {
 const cache = createQueryCache()
 cache.mutate('/inventaris/pinjam?limit=100', ['cached'])
 cache.mutate('/inventaris-lain', ['unrelated'])
 cache.invalidate('/inventaris', true)
 assert.deepEqual(cache.read('/inventaris/pinjam?limit=100').data, ['cached'])
 assert.deepEqual(await cache.fetch('/inventaris/pinjam?limit=100', async () => ['fresh']), ['fresh'])
 assert.deepEqual(cache.read('/inventaris-lain').data, ['unrelated'])
})
