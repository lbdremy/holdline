---
pageType: home

hero:
  name: holdline
  text: A baseline an agent cannot grow
  tagline: >-
    Hold a linter's or a dead-code finder's accepted findings in a committed file, each with its reason, and fail when
    the code goes past it. Checked against the git base, an agent may remove an entry and never add one.
  actions:
    - theme: brand
      text: Start with Oxlint
      link: /oxlint
    - theme: alt
      text: Against the base
      link: /against-the-base

features:
  - title: Oxlint
    details: >-
      Every diagnostic and every disable comment the code has, by file, rule and kind, held in oxlint-baseline.json.
    link: /oxlint
  - title: Knip
    details: >-
      Dead code and unused dependencies, in default and production mode, held in knip-baseline.json.
    link: /knip
  - title: TypeScript configuration
    details: >-
      Every compiler option of the strictest set on, or an exception in tsconfig-baseline.json.
    link: /tsconfig
  - title: A reason per entry
    details: >-
      An accepted exception names why it is there. Debt is written as debt, to be paid off by a later change.
  - title: Only shrinks
    details: >-
      check --base fails when the baseline grew since the base: a new entry, a higher count, debt relabelled.
    link: /against-the-base
  - title: Never runs the tool
    details: >-
      holdline reads the tool's JSON report on stdin. You run Oxlint, Knip or tsc; holdline judges what they found.
---
