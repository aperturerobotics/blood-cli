import { defineConfig } from 'fumadocs-mdx/config'
import type { LanguageRegistration } from 'shiki'

import blood from './lib/blood.tmLanguage.json' with { type: 'json' }
import { codeTheme } from './lib/code-theme'
import { remarkExamples } from './lib/remark-examples'
import { remarkTables } from './lib/remark-tables'

// The grammar comes unchanged from editors/textmate in the Blood repository.
const bloodLanguage = {
  ...blood,
  name: 'blood',
} as unknown as LanguageRegistration

export default defineConfig({
  mdxOptions: {
    remarkPlugins: [remarkExamples, remarkTables],
    rehypeCodeOptions: {
      themes: { light: codeTheme, dark: codeTheme },
      icon: false,
      langs: [bloodLanguage],
    },
  },
})
