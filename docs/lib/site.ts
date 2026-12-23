/** siteName is the product's name, shown in the navigation and page titles. */
export const siteName = 'blood-cli'

/** homeTitle is the home page title shown in search results and browser tabs. */
export const homeTitle = 'blood-cli | Command-line apps in Blood'

/** basePath is the folder GitHub Pages serves this repository's site from. */
export const basePath = '/blood-cli'

/** siteUrl is the canonical address of the home page, without a final slash. */
export const siteUrl = `https://aperturerobotics.github.io${basePath}`

/** siteDescription is the one-line summary search engines show. */
export const siteDescription =
  'Build command-line programs in Blood with subcommands, generated help, and flags that work after arguments or subcommands.'

/** repositoryUrl is the repository's page on GitHub. */
export const repositoryUrl = 'https://github.com/aperturerobotics/blood-cli'

/** sourceUrl returns where a page's MDX lives on GitHub. */
export function sourceUrl(page: { path: string }): string {
  return `${repositoryUrl}/blob/master/docs/content/${encodeURI(page.path)}`
}

/** markdownRoute is where each page's Markdown source is served. */
export const markdownRoute = '/llms.mdx'

/** markdownSegments returns the path of a page's Markdown under markdownRoute. */
export function markdownSegments(page: { slugs: string[] }): string[] {
  return [...page.slugs, 'content.md']
}

/**
 * absoluteLinks points the Markdown links that start at the site's root at its
 * public address. Next.js adds basePath to Link and to its own assets, but the
 * text files for language models are served as written.
 */
export function absoluteLinks(markdown: string): string {
  return markdown.replaceAll('](/', `](${siteUrl}/`)
}
