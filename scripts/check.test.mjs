// The library check (node --test), with the kit of the pinned release.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { checkLibrary } from './check.mjs'
import { kitDir } from './fetch-kit.mjs'

const kit = await import(pathToFileURL(path.join(await kitDir(), 'theme-kit.mjs')).href)
const TODAY = '2026-12-03'
const doc = (over = {}) => ({ opentodoTheme: 1, id: 'tide', name: 'Tide', author: 'Someone', licence: 'MIT', kind: 'dark', seeds: { canvas: '#101820', surface: '#17222c', text: '#dce6ee', accent: '#5fb3d6' }, ...over })

function library(themes, featured) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lib-'))
  for (const [slug, files] of Object.entries(themes)) {
    fs.mkdirSync(path.join(root, 'themes', slug), { recursive: true })
    for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(root, 'themes', slug, name), typeof body === 'string' ? body : JSON.stringify(body, null, 2))
  }
  if (featured) fs.writeFileSync(path.join(root, 'featured.json'), JSON.stringify(featured))
  return root
}
const meta = { 'meta.json': { added: TODAY } }
const messages = async (root) => (await checkLibrary(root, kit, TODAY)).map((p) => `${p.file}: ${p.message}`)

test('this repository passes', async () => {
  // The real date, not TODAY: themes are added after this test was written.
  const problems = await checkLibrary(path.resolve(import.meta.dirname, '..'), kit)
  assert.deepEqual(problems.map((p) => `${p.file}: ${p.message}`), [])
})

test('a light and dark pair and a single theme pass', async () => {
  const light = doc({ id: 'tide-light', name: 'Tide Light', kind: 'light', seeds: { canvas: '#eef2f5', surface: '#ffffff', text: '#1f2d3a', accent: '#1d6a8c' } })
  assert.deepEqual(await messages(library({ tide: { 'light.json': light, 'dark.json': doc({ id: 'tide-dark' }), ...meta }, moss: { 'dark.json': doc({ id: 'moss', name: 'Moss' }), ...meta } }, ['tide'])), [])
})

test('a document the app refuses is named with its code', async () => {
  const [m] = await messages(library({ tide: { 'dark.json': '{ "opentodoTheme": 1 }', ...meta } }))
  assert.match(m, /^themes\/tide\/dark\.json: the app refuses this document: /)
})

test('the wrong kind, a closed licence and an id outside the folder are refused', async () => {
  const all = await messages(library({ tide: { 'light.json': doc({ licence: 'All rights reserved', id: 'other' }), ...meta } }))
  assert.ok(all.some((m) => m.includes('"kind" is "dark"')))
  assert.ok(all.some((m) => m.includes('"licence" must be an open licence')))
  assert.ok(all.some((m) => m.includes('"id" starts with the folder name')))
})

test('a contrast failure names the pair', async () => {
  const all = await messages(library({ tide: { 'dark.json': doc({ tokens: { 'text-strong': '#18232d' } }), ...meta } }))
  assert.equal(all.length, 1, all.join('\n'))
  assert.match(all[0], /^themes\/tide\/dark\.json: text-strong needs contrast 4\.5 and has 1\.12 on canvas, 1\.01 on surface, /)
})

test('an id or a name used twice is refused', async () => {
  const all = await messages(library({ tide: { 'dark.json': doc(), ...meta }, 'tide-two': { 'dark.json': doc({ id: 'tide' }), ...meta } }))
  assert.ok(all.some((m) => m.includes('"id" "tide" is already used by themes/tide/dark.json')))
  assert.ok(all.some((m) => m.includes('"name" "Tide" is already used')))
})

test('the folder: its name, its files, its meta.json', async () => {
  const all = await messages(library({ Tide_X: { 'dark.json': doc({ id: 'Tide_X' }), 'notes.txt': 'x' }, empty: { ...meta }, late: { 'dark.json': doc({ id: 'late', name: 'Late' }), 'meta.json': { added: '2099-01-01', stars: 5 } } }))
  for (const want of ['folder name is lowercase', 'light.json, dark.json and meta.json only', 'missing: { "added"', 'light.json, dark.json or both', '"added" is after today', 'holds "added" only']) assert.ok(all.some((m) => m.includes(want)), want)
})

test('featured.json lists existing folders once', async () => {
  const all = await messages(library({ tide: { 'dark.json': doc(), ...meta } }, ['tide', 'tide', 'nope']))
  assert.ok(all.includes('featured.json: "nope" is not a folder in themes/'))
  assert.ok(all.includes('featured.json: a theme is listed twice'))
})
