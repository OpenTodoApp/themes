#!/usr/bin/env node
// Fetches the theme kit of the OpenTodo release pinned in kit.json into .kit/:
// the release's site bundle, checked against its SHA256SUMS, of which only
// theme-kit/ is kept. KIT_DIR=/path uses that folder instead (a local build of the
// kit: `node scripts/theme-kit.mjs /path` in the app repository).
import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, '.kit')
const BASE = process.env.KIT_BASE_URL ?? 'https://github.com/OpenTodoApp/OpenTodo/releases/download'

async function download(url) {
  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`)
  return Buffer.from(await res.arrayBuffer())
}

/** The folder that holds theme-kit.mjs: KIT_DIR, else .kit/ for the pinned release. */
export async function kitDir(env = process.env) {
  if (env.KIT_DIR) return path.resolve(env.KIT_DIR)
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'kit.json'), 'utf8'))
  if (!/^v\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error(`kit.json: "version" must be a release tag such as v1.14.0, not ${JSON.stringify(version)}`)
  const stamp = path.join(OUT, '.version')
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === version) return OUT
  const asset = `opentodo-site-bundle-${version}.tar.gz`
  const [archive, sums] = await Promise.all([download(`${BASE}/${version}/${asset}`), download(`${BASE}/${version}/SHA256SUMS`)])
  const line = sums.toString('utf8').split('\n').find((l) => l.trim().split(/\s+\*?/).pop() === asset)
  if (!line) throw new Error(`SHA256SUMS of ${version} has no entry for ${asset}`)
  const want = line.trim().split(/\s+/)[0].toLowerCase()
  const got = crypto.createHash('sha256').update(archive).digest('hex')
  if (want !== got) throw new Error(`checksum mismatch for ${asset}: expected ${want}, got ${got}`)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-'))
  fs.writeFileSync(path.join(tmp, 'b.tar.gz'), archive)
  execFileSync('tar', ['-xzf', path.join(tmp, 'b.tar.gz'), '-C', tmp])
  const found = [path.join(tmp, 'theme-kit'), ...fs.readdirSync(tmp).map((d) => path.join(tmp, d, 'theme-kit'))].find((d) => fs.existsSync(path.join(d, 'theme-kit.mjs')))
  if (!found) throw new Error(`the site bundle of ${version} has no theme-kit/ (the kit ships from the release after 1.13.3)`)
  fs.rmSync(OUT, { recursive: true, force: true })
  fs.cpSync(found, OUT, { recursive: true })
  fs.writeFileSync(stamp, version)
  return OUT
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`theme kit: ${await kitDir()}`)
