# Contributing to PrimeGalaxy

Thanks for your interest in PrimeGalaxy, an interactive 3D visualization of prime numbers built with React, TypeScript, Three.js, and Vite.

## Local setup

Prerequisites: Node.js (a current LTS release) and npm, bun, or pnpm.

```bash
npm install   # or: bun install
npm run dev   # or: bun run dev
```

Open the URL shown in the terminal (by default http://localhost:3000).

## Before opening a pull request

Run the checks and make sure they pass:

```bash
npm run lint    # Type-check with TypeScript
npm run build   # Production build
```

## Pull request guidelines

- Keep each pull request focused on one change.
- Describe what changed and why, and note how you tested it.
- For visual changes, include a screenshot or short recording if you can.
- Match the existing code style and project structure (`src/components`, `src/math`, `src/scene`, `src/types`).

## License note

This project is private unless otherwise stated by the repository owner (see the License section in the README). Please do not redistribute the code or assets without the owner's permission.
