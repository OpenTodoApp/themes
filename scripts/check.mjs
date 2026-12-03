#!/usr/bin/env node
// Checks every theme in themes/ with the theme kit of the pinned OpenTodo release,
// so a theme is accepted here exactly when the app accepts it:
//
//   themes/<slug>/light.json, dark.json   one or both; each a theme document of that kind
//   themes/<slug>/meta.json               { "added": "YYYY-MM-DD" }
//   featured.json                         slugs shown first in the library
//
// A document must read as the app reads it, pass the app's contrast check, carry an
// open licence and an id no other theme has, and the folder must fit in one theme link.
// Prints one line per problem (a GitHub annotation in CI) and exits 1 if there is any.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { kitDir } from './fetch-kit.mjs'

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const SIDES = ['light', 'dark']
/** Open licences a theme may carry (SPDX identifiers). */
export const LICENCES = new Set(['CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'MIT', 'MIT-0', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'MPL-2.0', 'Unlicense', '0BSD', 'GPL-3.0-only', 'GPL-3.0-or-later', 'AGPL-3.0-only', 'AGPL-3.0-or-later'])

/** The problems of the library at `root`, each { file, message }. `today` is YYYY-MM-DD. */
export async function checkLibrary(root, kit, today = new Date().toISOString().slice(0, 10)) {
  const problems = []
  const bad = (file, message) => problems.push({ file, message })
  const dir = path.join(root, 'themes')
  const ids = new Map()
  const names = new Map()
  const slugs = fs.existsSync(dir) ? fs.readdirSync(dir).filter((s) => !s.startsWith('.')).sort() : []
  for (const slug of slugs) {
    const folder = path.join(dir, slug)
    const rel = (f) => `themes/${slug}/${f}`
    if (!fs.statSync(folder).isDirectory()) { bad(`themes/${slug}`, 'themes/ holds one folder per theme, nothing else'); continue }
    if (!SLUG.test(slug) || slug.length > 40) bad(`themes/${slug}`, 'the folder name is lowercase letters, digits and single hyphens, at most 40 characters')
    const files = fs.readdirSync(folder).filter((f) => f !== '.DS_Store')
    for (const f of files) if (![...SIDES.map((s) => `${s}.json`), 'meta.json'].includes(f)) bad(rel(f), 'a theme folder holds light.json, dark.json and meta.json only')
    const docs = []
    for (const side of SIDES) {
      const file = rel(`${side}.json`)
      if (!files.includes(`${side}.json`)) continue
      const r = kit.parseTheme(fs.readFileSync(path.join(folder, `${side}.json`), 'utf8'))
      if (!r.ok) { bad(file, `the app refuses this document: ${r.error}${r.path ? ` at ${r.path}` : ''}`); continue }
      const doc = r.doc
      if (doc.kind !== side) bad(file, `"kind" is "${doc.kind}"; ${side}.json holds the ${side} theme`)
      if (!LICENCES.has(doc.licence)) bad(file, `"licence" must be an open licence's SPDX identifier (${[...LICENCES].join(', ')}), not ${JSON.stringify(doc.licence)}`)
      if (!doc.id.startsWith(slug)) bad(file, `"id" starts with the folder name, "${slug}"`)
      if (ids.has(doc.id)) bad(file, `"id" "${doc.id}" is already used by ${ids.get(doc.id)}`)
      else ids.set(doc.id, file)
      const name = `${doc.kind}:${doc.name.trim().toLowerCase()}`
      if (names.has(name)) bad(file, `"name" "${doc.name}" is already used by ${names.get(name)}`)
      else names.set(name, file)
      const failures = kit.checkTheme(kit.deriveTheme(doc))
      const byToken = Map.groupBy(failures, (f) => `${f.fg}\u0000${f.min}`)
      for (const group of byToken.values()) bad(file, `${group[0].fg} needs contrast ${group[0].min} and has ${group.map((f) => `${f.ratio.toFixed(2)} on ${f.bg}`).join(', ')}`)
      docs.push(doc)
    }
    if (!files.some((f) => SIDES.includes(f.replace(/\.json$/, '')))) bad(`themes/${slug}`, 'a theme folder holds light.json, dark.json or both')
    if (docs.length) {
      try {
        const payload = await kit.encodeThemePayload(docs)
        const back = await kit.decodeThemePayload(payload)
        if (!back.ok) bad(`themes/${slug}`, `its theme link does not open: ${back.error}`)
      } catch (err) {
        bad(`themes/${slug}`, `it does not fit in one theme link: ${err.message}`)
      }
    }
    if (!files.includes('meta.json')) bad(rel('meta.json'), 'missing: { "added": "YYYY-MM-DD" }, the day the theme joins the library')
    else {
      let meta
      try { meta = JSON.parse(fs.readFileSync(path.join(folder, 'meta.json'), 'utf8')) } catch (err) { bad(rel('meta.json'), `not JSON: ${err.message}`) }
      if (meta) {
        const keys = Object.keys(meta)
        if (keys.some((k) => k !== 'added')) bad(rel('meta.json'), 'holds "added" only')
        const ok = typeof meta.added === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(meta.added) && !Number.isNaN(Date.parse(`${meta.added}T00:00:00Z`)) && new Date(`${meta.added}T00:00:00Z`).toISOString().slice(0, 10) === meta.added
        if (!ok) bad(rel('meta.json'), '"added" is a date, YYYY-MM-DD')
        else if (meta.added > today) bad(rel('meta.json'), `"added" is after today (${today})`)
      }
    }
  }
  const featuredFile = path.join(root, 'featured.json')
  if (fs.existsSync(featuredFile)) {
    let featured
    try { featured = JSON.parse(fs.readFileSync(featuredFile, 'utf8')) } catch (err) { bad('featured.json', `not JSON: ${err.message}`) }
    if (featured !== undefined && (!Array.isArray(featured) || featured.some((s) => typeof s !== 'string'))) bad('featured.json', 'a list of theme folder names')
    else if (featured) {
      for (const s of featured) if (!slugs.includes(s)) bad('featured.json', `"${s}" is not a folder in themes/`)
      if (new Set(featured).size !== featured.length) bad('featured.json', 'a theme is listed twice')
    }
  }
  return problems
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const kit = await import(pathToFileURL(path.join(await kitDir(), 'theme-kit.mjs')).href)
  const problems = await checkLibrary(root, kit)
  const ci = !!process.env.GITHUB_ACTIONS
  for (const p of problems) console.log(ci ? `::error file=${p.file}::${p.message}` : `${p.file}: ${p.message}`)
  const count = fs.readdirSync(path.join(root, 'themes')).filter((s) => !s.startsWith('.')).length
  console.log(problems.length ? `${problems.length} problem(s)` : `${count} theme(s) ok`)
  process.exit(problems.length ? 1 : 0)
}
