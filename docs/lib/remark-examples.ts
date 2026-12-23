import { replaceSource } from 'fumadocs-core/mdx-plugins/stringifier'
import type { Code, Root, RootContent } from 'mdast'
import type { MdxJsxFlowElement } from 'mdast-util-mdx-jsx'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { VFile } from 'vfile'

import { sessionTitle } from './session'

/** root is the docs directory. */
const root = join(import.meta.dirname, '..')

/**
 * exampleDirs hold one directory per program shown in the pages. The second is
 * the repository's own examples.
 */
const exampleDirs = [join(root, 'examples'), join(root, '..', 'examples')]

/**
 * remarkExamples puts tested source in the pages. It replaces two elements with
 * code fences:
 *
 * - `<Example of="notes" part="build" />` shows notes.blood, or only the
 *   declaration of `build` with its comment. `test` shows the test of that
 *   name in notes_tests.blood, and `file` picks another file.
 * - `<Session of="notes" part="help" />` shows the part of session.txt under
 *   `== help`, which sessions.ts replays.
 *
 * An unknown file or part fails the build.
 */
export function remarkExamples() {
  return (tree: Root, file: VFile): void => replace(tree.children, file)
}

function replace(nodes: RootContent[], file: VFile): void {
  // The Markdown export reads the authored source, so give it the fence too.
  const embed = (code: Code): Code => {
    replaceSource(file, code, `\`\`\`${code.lang}\n${code.value}\n\`\`\``)
    return code
  }
  nodes.forEach((node, index) => {
    if (node.type === 'mdxJsxFlowElement') {
      if (node.name === 'Example') nodes[index] = embed(example(node, file))
      if (node.name === 'Session') nodes[index] = embed(session(node, file))
    }
    if ('children' in node) replace(node.children as RootContent[], file)
  })
}

function example(node: MdxJsxFlowElement, file: VFile): Code {
  const of = attribute(node, 'of')
  const test = attribute(node, 'test')
  const name =
    attribute(node, 'file') ?? (test ? `${of}_tests.blood` : `${of}.blood`)
  const part = test ?? attribute(node, 'part')
  let lines = read(node, name, file)
  if (part) {
    // A top-level declaration ends at the first brace without an indent.
    const start = lines.findIndex((l) =>
      test
        ? l === `test "${test}" {`
        : /^(?:pub |priv )?(?:fn|struct|enum|const) (\w+)/.exec(l)?.[1] ===
          part,
    )
    const length = lines.slice(start).indexOf('}') + 1
    if (start < 0 || !length) throw missing(node, name, part)
    let first = start
    while (/^(\/\/\/|@)/.test(lines[first - 1] ?? '')) first--
    lines = lines.slice(first, start + length)
  }
  return {
    type: 'code',
    lang: 'blood',
    meta: `title="${name}"`,
    value: lines.join('\n').trim(),
    position: node.position,
  }
}

function session(node: MdxJsxFlowElement, file: VFile): Code {
  const part = attribute(node, 'part') ?? 'run'
  const lines = read(node, 'session.txt', file)
  const start = lines.indexOf(`== ${part}`)
  if (start < 0) throw missing(node, 'session.txt', part)
  const rest = lines.slice(start + 1)
  const end = rest.findIndex((l) => l.startsWith('== '))
  const value = rest.slice(0, end < 0 ? undefined : end).join('\n')
  return {
    type: 'code',
    lang: 'shellsession',
    meta: `title="${sessionTitle}"`,
    value: value.trimEnd(),
    position: node.position,
  }
}

/** read returns a file's lines and makes the page rebuild when it changes. */
function read(node: MdxJsxFlowElement, name: string, file: VFile): string[] {
  const of = attribute(node, 'of') ?? ''
  const dir = exampleDirs.find((dir) => existsSync(join(dir, of, name)))
  if (!dir) throw missing(node, name, 'file')
  const path = join(dir, of, name)

  // Turbopack refuses to watch a file outside its root.
  const compiler = file.data._compiler as
    { addDependency(path: string): void } | undefined
  if (path.startsWith(root)) compiler?.addDependency(path)
  return readFileSync(path, 'utf8').split('\n')
}

function missing(node: MdxJsxFlowElement, name: string, part: string): Error {
  return new Error(`${attribute(node, 'of')}/${name} has no part "${part}"`)
}

function attribute(node: MdxJsxFlowElement, name: string): string | undefined {
  for (const attr of node.attributes) {
    if (attr.type === 'mdxJsxAttribute' && attr.name === name)
      return typeof attr.value === 'string' ? attr.value : undefined
  }
}
