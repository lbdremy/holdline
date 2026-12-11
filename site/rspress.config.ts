// The docs site: Rspress renders the pages under docs/ as they are, and leaves out the briefs, specs and
// plans, which are the repository's working notes, and the maintainer's release process and notes.
// `pnpm site:build` writes it to site/doc_build; `pnpm site:dev` serves it while the pages are edited.
// Local search only; no analytics, edit links or remote resource.
import path from "node:path";
import { defineConfig } from "@rspress/core";
import { terminal } from "./terminal.js";

const REPOSITORY = "https://github.com/lbdremy/holdline";

/** Where the site is served (ROADMAP, the docs site's hosting). */
const ORIGIN = "https://holdline.lesecretairedefernand.co";

const DESCRIPTION =
  "Hold a linter's or a dead-code finder's accepted findings in a committed file, each with its reason, and fail when the code goes past it.";

export default defineConfig({
  root: path.resolve(import.meta.dirname, "../docs"),
  outDir: path.resolve(import.meta.dirname, "doc_build"),
  title: "holdline",
  description: DESCRIPTION,
  siteOrigin: ORIGIN,
  // The card a link to the site shows in a chat or a feed: docs/public/og.png, the giant and his pipe.
  head: [
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:site_name", content: "holdline" }],
    ["meta", { property: "og:title", content: "holdline — a baseline an agent cannot grow" }],
    ["meta", { property: "og:description", content: DESCRIPTION }],
    ["meta", { property: "og:image", content: `${ORIGIN}/og.png` }],
    ["meta", { property: "og:image:width", content: "1200" }],
    ["meta", { property: "og:image:height", content: "630" }],
    ["meta", { name: "twitter:card", content: "summary_large_image" }],
    ["meta", { name: "twitter:image", content: `${ORIGIN}/og.png` }],
  ],
  lang: "en",
  // holdline's pixel mark (docs/public): a giant, his back to the pipe the report comes through, holding it.
  logo: { light: "/logo-light.svg", dark: "/logo-dark.svg" },
  logoText: "holdline",
  icon: "/favicon.svg",
  // The design of Le secrétaire de Fernand, the blog whose domain serves the site: site/theme.css.
  globalStyles: path.resolve(import.meta.dirname, "theme.css"),
  // One URL per page: /oxlint, never /oxlint.html.
  route: {
    cleanUrls: true,
    exclude: ["briefs/**", "specs/**", "plans/**", "releases/**", "release.md"],
  },
  search: { codeBlocks: true },
  markdown: {
    link: { checkDeadLinks: true },
    // Commands with a `$`, holdline's `✓` and `✗` marked: site/terminal.ts.
    shiki: { transformers: [terminal] },
  },
  themeConfig: {
    // The navigation follows Diátaxis's four types of documentation: a tutorial to learn, how-to guides for a goal
    // the reader already has, an explanation of why, and the reference to look things up.
    nav: [
      { text: "Why", link: "/why" },
      { text: "Get started", link: "/get-started" },
      { text: "Guides", link: "/oxlint" },
      { text: "Reference", link: "/cli/reference" },
    ],
    sidebar: {
      "/": [
        {
          text: "Tutorial",
          items: [{ text: "Get started", link: "/get-started" }],
        },
        {
          text: "How-to guides",
          items: [
            { text: "Oxlint", link: "/oxlint" },
            { text: "Type escapes", link: "/type-escapes" },
            { text: "Knip", link: "/knip" },
            { text: "TypeScript configuration", link: "/tsconfig" },
            { text: "Against the base", link: "/against-the-base" },
          ],
        },
        {
          text: "Explanation",
          items: [{ text: "Why holdline", link: "/why" }],
        },
        {
          text: "Reference",
          items: [
            { text: "Command line", link: "/cli/reference" },
            { text: "Formats", link: "/formats" },
            { text: "no-type-predicate", link: "/type-escapes/no-type-predicate" },
            { text: "no-assertion-function", link: "/type-escapes/no-assertion-function" },
            { text: "no-ambient-value", link: "/type-escapes/no-ambient-value" },
            { text: "no-definite-assignment", link: "/type-escapes/no-definite-assignment" },
          ],
        },
      ],
    },
    socialLinks: [{ icon: "github", mode: "link", content: REPOSITORY }],
    lastUpdated: false,
  },
});
