// Writes the reference pages in content/reference from the doc comments of the
// package. It fails when a page and the source disagree, so a new public name
// cannot be left out of the reference.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Item is one public declaration, field or variant. */
interface Item {
  /** name is unique in the package, such as `App.version` or `run`. */
  name: string
  /** code is the declaration as a page shows it. */
  code: string
  /** type is a field's type. */
  type?: string
  /** value is a field's default. */
  value?: string
  /** doc is the doc comment on one line. */
  doc: string
}

const root = join(import.meta.dirname, '..')
const items = new Map<string, Item>()
const listed = new Set<string>()

/** fields and variants of a declaration are indented by one level. */
const field = /^ {4}pub (\w+): (.+?)(?: = (.+))?,$/
const variant = /^ {4}(\w+)(\(.+\)| \{ .+ \})?,$/
const type = /^pub (struct|enum) (\w+)/
const fn = /^pub fn (?:([A-Z]\w*)\.)?(\w+)(?:<[^(]*>)?\(/

function add(item: Item): void {
  if (!item.doc) throw new Error(item.name + ' has no doc comment')
  if (items.has(item.name)) throw new Error(item.name + ' is declared twice')
  items.set(item.name, item)
}

/** read collects the public declarations of one source file. */
function read(text: string): void {
  let doc: string[] = []
  let owner: { name: string; kind: string } | undefined
  for (const line of text.split('\n')) {
    const comment = /^\s*\/\/\/ ?(.*)$/.exec(line)
    if (comment) {
      doc.push(comment[1])
      continue
    }
    // An attribute sits between a comment and its declaration.
    if (line.startsWith('@')) continue
    const text = doc.join(' ')
    doc = []

    if (line === '}') owner = undefined
    const declared = type.exec(line)
    if (declared) {
      owner = { kind: declared[1], name: declared[2] }
      add({ name: owner.name, code: owner.name, doc: text })
      continue
    }
    if (owner) {
      const match = (owner.kind === 'struct' ? field : variant).exec(line)
      if (!match) {
        if (/^ {4}(pub |[A-Z])/.test(line))
          throw new Error('Cannot read ' + line.trim())
        continue
      }
      const [, name, rest, value] = match
      add(
        owner.kind === 'struct'
          ? {
              name: `${owner.name}.${name}`,
              code: name,
              type: rest,
              value,
              doc: text,
            }
          : {
              name: `${owner.name}.${name}`,
              code: name + (rest ?? ''),
              doc: text,
            },
      )
      continue
    }
    const called = fn.exec(line)
    if (called) {
      const [head, on, name] = called
      add({
        name: on ? `${on}.${name}` : name,
        code: signature(line, head.length, on, name),
        doc: text,
      })
    } else if (line.startsWith('pub ')) {
      throw new Error('Cannot read ' + line)
    }
  }
}

/** signature leaves out the receiver, which a call puts before the dot. */
function signature(
  line: string,
  start: number,
  on: string | undefined,
  name: string,
): string {
  // Find the parenthesis that closes the parameters, and any top-level comma.
  let depth = 1
  let end = start
  let comma = -1
  for (; depth > 0; end++) {
    if (end >= line.length) throw new Error('Cannot read ' + line)
    if ('(<['.includes(line[end])) depth++
    if (')]'.includes(line[end])) depth--
    if (line[end] === '>' && line[end - 1] !== '-') depth--
    if (line[end] === ',' && depth === 1 && comma < 0) comma = end
  }
  const params = line.slice(start, end - 1)
  const result = /^( -> .+?)?( fails \{ \w+ \})? \{/.exec(line.slice(end))
  if (!result) throw new Error('Cannot read ' + line)
  const tail = (result[1] ?? '') + (result[2] ?? '')

  const receiver = on && new RegExp(`^(mut )?\\w+: ${on}\\b`).test(params)
  if (!receiver) return `${on ? on + '.' : ''}${name}(${params})${tail}`
  return `${name}(${comma < 0 ? '' : params.slice(comma - start + 2)})${tail}`
}

/** take returns a declaration and records that a page lists it. */
function take(name: string): Item {
  const item = items.get(name)
  if (!item) throw new Error(name + ' is not in the source')
  listed.add(name)
  return item
}

/**
 * meaning is the doc comment without the name that begins it, since the row
 * already has the name.
 */
function meaning(item: Item): string {
  const name = item.name.split('.').at(-1)!
  let text = item.doc
  if (text.startsWith(name + ' '))
    text = text.slice(name.length + 1).replace(/^(is|are|means) /, '')
  text = text[0].toUpperCase() + text.slice(1)
  return text.replace(/[{<|*]/g, '\\$&')
}

const code = (text: string): string => '`' + text.replaceAll('|', '\\|') + '`'

/** table writes rows under a heading and an optional sentence. */
function table(
  title: string,
  head: string[],
  rows: string[][],
  lead = '',
): string {
  const line = (cells: string[]): string => `| ${cells.join(' | ')} |\n`
  return `\n## ${title}\n${lead}\n${line(head)}${line(head.map(() => '---'))}${rows.map(line).join('')}`
}

/** names expands "a b" under an owner to its full names. */
const names = (owner: string, list: string): string[] =>
  list.split(' ').map((name) => (owner ? `${owner}.${name}` : name))

function fields(
  title: string,
  owner: string,
  list: string,
  lead?: string,
): string {
  const rows = names(owner, list)
    .map(take)
    .map((item) => {
      if (!item.type) throw new Error(item.name + ' is not a field')
      const value = item.value ? code(item.value) : 'Must be set'
      return [code(item.code), code(item.type), value, meaning(item)]
    })
  return table(title, ['Field', 'Type', 'Default', 'Meaning'], rows, lead)
}

function entries(
  title: string,
  head: string,
  owner: string,
  list: string,
  lead?: string,
): string {
  const rows = names(owner, list).map(take)
  return table(
    title,
    [head, 'Meaning'],
    rows.map((i) => [code(i.code), meaning(i)]),
    lead,
  )
}

/** flagTypes pairs each kind of value with the getter that reads it. */
function flagTypes(list: string): string {
  const rows = names('FlagValue', list).map((name) => {
    const kind = take(name)
    const getter = name
      .split('.')[1]
      .replace(/(?<=[a-z0-9])[A-Z]/g, '_$&')
      .toLowerCase()
    const { code: call } = take('Context.' + getter)
    return [
      code('.' + kind.code),
      code(`context.${getter}(name)`),
      code(call.split(' -> ')[1]),
      meaning(kind),
    ]
  })
  return table('Types', ['Value', 'Getter', 'Returns', 'Meaning'], rows)
}

for (const file of readdirSync(root))
  if (/^\w+(?<!_tests|^package|^workspace)\.blood$/.test(file))
    read(readFileSync(join(root, file), 'utf8'))

const intro = (name: string): string => `\n${take(name).doc}\n`

const pages = {
  app: {
    title: 'App',
    description:
      'The settings and methods of blood_cli.App, the root of a program.',
    body: () =>
      intro('App') +
      entries('Build the tree', 'Function', 'App', 'new command group') +
      fields('Description', 'App', 'version authors copyright') +
      fields(
        'Behavior',
        'App',
        'default_command slice_separator suggest completion',
      ) +
      fields(
        'Built-in flags and commands',
        'App',
        'hide_help hide_help_command hide_version',
      ) +
      entries(
        'Help and completion',
        'Method',
        'App',
        'help bash_completion fish_completion',
      ),
  },
  command: {
    title: 'Command',
    description:
      'Every field of blood_cli.Command, one entry in the command tree.',
    body: () =>
      intro('Command') +
      fields(
        'Description',
        'Command',
        'name aliases usage usage_text args_usage description category hidden',
      ) +
      fields('Flags', 'Command', 'flags skip_flag_parsing') +
      fields('Actions', 'Command', 'action before after') +
      entries('Methods', 'Method', 'Command', 'names has_name'),
  },
  flags: {
    title: 'Flag',
    description:
      'The flag types, how to read each one, and the fields they share.',
    body: () =>
      intro('Flag') +
      flagTypes(
        'Bool String Int64 Uint64 Float64 Duration Path StringSlice Int64Slice Float64Slice',
      ) +
      fields(
        'Fields',
        'Flag',
        'name aliases value usage category env_vars required hidden default_text',
      ) +
      entries(
        'Methods',
        'Method',
        'Flag',
        'names has_name takes_value is_slice',
      ) +
      entries(
        'FlagValue methods',
        'Method',
        'FlagValue',
        'type_name',
        intro('FlagValue'),
      ) +
      entries('Durations', 'Function', '', 'parse_duration format_duration'),
  },
  context: {
    title: 'Context',
    description: 'What an action or hook can ask about the current run.',
    body: () =>
      intro('Context') +
      '\nThe [flag types](/reference/flags#types) list the getter for each type.\n' +
      entries(
        'Command and arguments',
        'Method',
        'Context',
        'args command_path',
      ) +
      entries(
        'Flags',
        'Method',
        'Context',
        'is_set source count value has_type',
      ) +
      entries(
        'Source',
        'Variant',
        'Source',
        'Default Environment Argument',
        intro('Source'),
      ) +
      entries(
        'Args methods',
        'Method',
        'Args',
        'first get_view tail view_of len is_empty',
        intro('Args'),
      ),
  },
  run: {
    title: 'Run and resolve',
    description:
      'The functions that take a command line, and what they return.',
    body: () =>
      '\nBoth functions take the arguments without the program name, and the environment as name and value pairs.\n' +
      entries('Functions', 'Function', '', 'run resolve') +
      fields('Report', 'Report', 'stdout stderr code', intro('Report')) +
      entries(
        'Resolution',
        'Variant',
        'Resolution',
        'Run Print Invalid',
        intro('Resolution'),
      ) +
      entries(
        'Invocation',
        'Method',
        'Invocation',
        'execute',
        intro('Invocation'),
      ),
  },
  errors: {
    title: 'Errors',
    description:
      'The error an action returns, and the ones a bad command line causes.',
    body: () =>
      fields('ExitError', 'ExitError', 'code message', intro('ExitError')) +
      entries(
        'UsageError',
        'Variant',
        'UsageError',
        'UnknownFlag MalformedFlag MissingValue InvalidValue MissingRequired UnknownCommand Definition',
        intro('UsageError'),
      ) +
      entries('UsageError methods', 'Method', 'UsageError', 'message code') +
      entries(
        'ValueFault',
        'Variant',
        'ValueFault',
        'Syntax Range',
        intro('ValueFault'),
      ),
  },
}

for (const [name, { title, description, body }] of Object.entries(pages)) {
  const text = `---
title: ${title}
description: ${description}
---

{/* Generated by genref.ts from the Blood source. Run bun run gen. */}
${body()}`
  writeFileSync(
    join(import.meta.dirname, 'content/reference', name + '.mdx'),
    text,
  )
}

const missing = [...items.keys()].filter((name) => !listed.has(name))
if (missing.length) throw new Error('No page lists ' + missing.join(', '))
