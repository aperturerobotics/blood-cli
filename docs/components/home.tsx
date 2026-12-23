import {
  FileTerminal,
  Flag,
  type LucideIcon,
  Network,
  Rows3,
  Route,
} from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { repositoryUrl, siteName } from '@/lib/site'

import { FlagPatch } from './figures'

/** Hero opens the home page with what the package does and one line parsed. */
export function Hero() {
  return (
    <section className="hero not-prose" aria-labelledby="home-title">
      <div>
        <h1 id="home-title">
          <span>Blood command-line apps.</span>{' '}
          <em>Flags work after arguments.</em>
        </h1>
        <p>
          Define an App and a tree of Commands. The package parses flags and
          arguments, generates help text, and calls your command handler.
        </p>
        <Link href="/start/first-app" className="primary-action">
          Write your first app
        </Link>
      </div>
      <FlagPatch />
    </section>
  )
}

/** Pair sets code blocks two to a row, in reading order. */
export function Pair({ children }: { children: ReactNode }) {
  return <div className="pair">{children}</div>
}

const icons = {
  commands: Network,
  flags: Flag,
  order: Route,
  help: FileTerminal,
  typed: Rows3,
} satisfies Record<string, LucideIcon>

/** Topics is a numbered list of Topic rows. */
export function Topics({ children }: { children: ReactNode }) {
  return <div className="topics">{children}</div>
}

/** Topic is one row that opens to a short explanation and a link. */
export function Topic({
  icon,
  title,
  subtitle,
  children,
}: {
  icon: keyof typeof icons
  title: string
  subtitle: string
  children: ReactNode
}) {
  const Icon = icons[icon]
  return (
    <details className="topic">
      <summary>
        <Icon aria-hidden="true" strokeWidth={1.4} />
        <span>
          <strong>{title}</strong>
          <small>{subtitle}</small>
        </span>
        <span className="topic-plus" aria-hidden="true" />
      </summary>
      <div className="topic-body">{children}</div>
    </details>
  )
}

/** Foot closes the home page. */
export function Foot() {
  return (
    <footer className="foot not-prose">
      <span className="foot-name">{siteName}</span>
      <div>
        <p>
          Aperture Robotics maintains this MIT-licensed package for its own
          tools. It follows the design of aperturerobotics/cli and urfave/cli.
        </p>
        <p className="foot-links">
          <a href={repositoryUrl}>GitHub</a>
          <a href="https://github.com/anomalyco/blood">Blood</a>
          <a href="https://spacewave.app">Spacewave</a>
        </p>
      </div>
    </footer>
  )
}
