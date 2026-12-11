# PrimeGalaxy

Interactive 3D visualization of prime numbers.

PrimeGalaxy turns the sequence of primes into living geometry — sieve waves, spirals, radial patterns, and cosmic “prime galaxies” — rendered in real time with Three.js.

https://github.com/PusparghyaX/PrimeGalaxy/releases/download/v1.0.0/intro.mp4

<video 
  src="https://github.com/PusparghyaX/PrimeGalaxy/releases/download/v1.0.0/intro.mp4" 
  controls 
  autoplay 
  muted 
  loop 
  playsinline
  width="100%"
  style="max-width: 900px; border-radius: 12px; margin: 1rem 0;">
</video>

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

## License

This project is private unless otherwise stated by the repository owner.
