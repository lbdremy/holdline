// The docs site: Rspress renders the pages under docs/ as they are, and leaves out the briefs, specs and plans, which
// are the repository's working notes, not the user's documentation. `pnpm site:build` writes it to site/doc_build;
// `pnpm site:dev` serves it while the pages are edited. Local search only; no analytics, edit links or remote resource.
import path from "node:path";
import { defineConfig } from "@rspress/core";
import { terminal } from "./terminal.js";

const REPOSITORY = "https://github.com/lbdremy/holdline";

export default defineConfig({
  root: path.resolve(import.meta.dirname, "../docs"),
  outDir: path.resolve(import.meta.dirname, "doc_build"),
  title: "holdline",
  description:
    "Hold a linter's or a dead-code finder's accepted findings in a committed file, each with its reason, and fail when the code goes past it.",
  lang: "en",
  // holdline's pixel mark (docs/public): a giant braced against a door, holding it shut, as the baseline holds the line.
  logo: { light: "/logo-light.svg", dark: "/logo-dark.svg" },
  logoText: "holdline",
  icon: "/favicon.svg",
  // The design of Le secrétaire de Fernand, the blog whose domain serves the site: site/theme.css.
  globalStyles: path.resolve(import.meta.dirname, "theme.css"),
  // One URL per page: /oxlint, never /oxlint.html.
  route: {
    cleanUrls: true,
    exclude: ["briefs/**", "specs/**", "plans/**"],
  },
  search: { codeBlocks: true },
  markdown: {
    link: { checkDeadLinks: true },
    // Commands with a `$`, holdline's `✓` and `✗` marked: site/terminal.ts.
    shiki: { transformers: [terminal] },
  },
  themeConfig: {
    nav: [
      { text: "Guide", link: "/oxlint" },
      { text: "Reference", link: "/cli/reference" },
    ],
    sidebar: {
      "/": [
        {
          text: "The tools",
          items: [
            { text: "Oxlint", link: "/oxlint" },
            { text: "Knip", link: "/knip" },
            { text: "TypeScript configuration", link: "/tsconfig" },
          ],
        },
        {
          text: "Concepts",
          items: [
            { text: "Against the base", link: "/against-the-base" },
            { text: "Formats", link: "/formats" },
          ],
        },
        {
          text: "Reference",
          items: [{ text: "Command line", link: "/cli/reference" }],
        },
      ],
    },
    socialLinks: [{ icon: "github", mode: "link", content: REPOSITORY }],
    lastUpdated: false,
  },
});
