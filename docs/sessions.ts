// Replays each example's session.txt against the program it documents. Pass
// --update to rewrite the files with the current output.
//
// A line that starts with "$ " is a shell command, the lines below it are its
// combined output, "[exit N]" records a nonzero status, and "== name" starts a
// part that a page can show.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const update = process.argv.includes('--update')

const sessions = ['examples', 'docs/examples'].flatMap((parent) =>
  readdirSync(join(root, parent))
    .map((name) => ({ name, dir: join(parent, name) }))
    .filter(({ dir }) => existsSync(join(root, dir, 'session.txt'))),
)
if (!sessions.length) throw new Error('No sessions')

/** replay returns the session with the output its commands print now. */
function replay(session: string, cwd: string, bin: string): string {
  let out = ''
  for (const line of session.split('\n')) {
    if (line.startsWith('== ')) out += line + '\n'
    if (!line.startsWith('$ ')) continue

    // Run with a fixed environment so the reader's own cannot leak in.
    const { error, status, stdout } = spawnSync(
      'env',
      [
        '-i',
        `PATH=${bin}:/usr/bin:/bin`,
        'sh',
        '-c',
        `exec 2>&1; ${line.slice(2)}`,
      ],
      { cwd, encoding: 'utf8' },
    )
    if (error) throw error
    if (status === null) throw new Error(`${line.slice(2)} was killed`)
    out += line + '\n' + stdout.replace(/\n*$/, stdout ? '\n' : '')
    if (status) out += `[exit ${status}]\n`
  }
  return out
}

// Build every program into one directory on PATH.
const bin = mkdtempSync(join(tmpdir(), 'blood-cli-sessions-'))
try {
  for (const { name, dir } of sessions) {
    execFileSync('blood', ['build', dir, '-o', join(bin, name)], {
      cwd: root,
      stdio: ['ignore', 'ignore', 'inherit'],
    })
    const path = join(root, dir, 'session.txt')
    const want = await readFile(path, 'utf8')
    const got = replay(want, join(root, dir), bin)
    if (got === want) continue
    if (update) {
      await writeFile(path, got)
      continue
    }
    console.error(
      `${dir}/session.txt is out of date; run bun run sessions --update\ngot:\n${got}\nwant:\n${want}`,
    )
    process.exitCode = 1
  }
  console.log(update ? 'Updated' : 'Replayed', sessions.length, 'sessions')
} finally {
  rmSync(bin, { recursive: true })
}
