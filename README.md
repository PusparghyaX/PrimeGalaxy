# PrimeGalaxy

Interactive 3D visualization of prime numbers.

PrimeGalaxy turns the sequence of primes into living geometry — sieve waves, spirals, radial patterns, and cosmic “prime galaxies” — rendered in real time with Three.js.

**Live demo:** https://primegalaxy.cloud.run

**🎬 Introduction to PrimeGalaxy**

https://github.com/user-attachments/assets/1d8a5542-ea7c-436f-923f-902db11e8f53

## Features

- Multiple visualization modes: number line, prime connections, spiral, radial, galaxy, and combined views
- Connection rules based on the Sieve of Eratosthenes, consecutive primes, modular relations, and more
- Configurable themes (celestial, solar, nebula, blueprint)
- Story mode that walks through geometric chapters automatically
- Performance controls and quality presets for smooth interaction on a wide range of devices
- Support for primes up to 350,000

## Tech stack

- React 19 + TypeScript
- Three.js for 3D rendering
- Vite
- Tailwind CSS
- Motion (animations)
- Lucide React (icons)

## Getting started

Prerequisites: Node.js (a current LTS release) and npm, bun, or pnpm.

```bash
# Install dependencies (npm, bun, or pnpm)
npm install
# or
bun install

# Start the development server
npm run dev
# or
bun run dev
```

Open the URL shown in the terminal (by default http://localhost:3000).

## Scripts

| Command          | Description                  |
|------------------|------------------------------|
| `npm run dev`    | Start development server     |
| `npm run build`  | Production build             |
| `npm run preview`| Preview the production build |
| `npm run lint`   | Type-check with TypeScript   |
| `npm run clean`  | Remove build output          |

## Project structure

```
src/
  App.tsx                 # Main application shell and state
  components/             # UI overlays (HUD, control dock)
  math/                   # Sieve, geometry engine, color themes
  scene/                  # Three.js scene controller and shaders
  types/                  # Shared TypeScript types
public/                   # Static assets
media/                    # Intro video
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, checks to run, and pull request guidelines.

## License

This project is private unless otherwise stated by the repository owner.
