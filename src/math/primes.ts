import type { PrimeInfo } from '../types/visualization';

export const MAX_SUPPORTED_N = 350000;

export interface SieveResult {
  maxN: number;
  isPrime: Uint8Array;
  primes: Int32Array;
  primeIndex: Int32Array; // 1-based index π(p), or 0 if composite
}

// Cache the largest sieve computed so resizing N is instantaneous.
let cachedMaxN = 0;
let cachedIsPrime = new Uint8Array(0);
let cachedPrimes = new Int32Array(0);
let cachedPrimeIndex = new Int32Array(0);

/**
 * Computes all primes up to maxN (up to 350,000) using a fast Sieve of Eratosthenes.
 * Pure number-theory module, completely decoupled from 3D geometry.
 */
export function computePrimeSieve(maxN: number): SieveResult {
  const clampedN = Math.max(10, Math.min(MAX_SUPPORTED_N, Math.floor(maxN)));

  if (clampedN > cachedMaxN) {
    const limit = clampedN > 40000 ? MAX_SUPPORTED_N : Math.max(clampedN, 10000);
    const isPrime = new Uint8Array(limit + 1);
    isPrime.fill(1, 2);

    const sqrtLimit = Math.floor(Math.sqrt(limit));
    for (let p = 2; p <= sqrtLimit; p++) {
      if (isPrime[p]) {
        for (let multiple = p * p; multiple <= limit; multiple += p) {
          isPrime[multiple] = 0;
        }
      }
    }

    let count = 0;
    for (let i = 2; i <= limit; i++) {
      if (isPrime[i]) count++;
    }

    const primes = new Int32Array(count);
    const primeIndex = new Int32Array(limit + 1);
    let idx = 0;
    for (let i = 2; i <= limit; i++) {
      if (isPrime[i]) {
        primes[idx] = i;
        primeIndex[i] = idx + 1;
        idx++;
      }
    }

    cachedMaxN = limit;
    cachedIsPrime = isPrime;
    cachedPrimes = primes;
    cachedPrimeIndex = primeIndex;
  }

  // Binary search for count of primes <= clampedN
  let lo = 0;
  let hi = cachedPrimes.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cachedPrimes[mid] <= clampedN) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  return {
    maxN: clampedN,
    isPrime: cachedIsPrime.subarray(0, clampedN + 1),
    primes: cachedPrimes.subarray(0, lo),
    primeIndex: cachedPrimeIndex.subarray(0, clampedN + 1),
  };
}

export function isPrimeNumber(n: number): boolean {
  if (n < 2) return false;
  if (n <= cachedMaxN) return cachedIsPrime[n] === 1;
  if (n % 2 === 0 || n % 3 === 0) return n === 2 || n === 3;
  for (let i = 5; i * i <= n; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) return false;
  }
  return true;
}

function isPowerOfTwo(n: number): boolean {
  return n > 0 && (n & (n - 1)) === 0;
}

export function inspectPrime(
  primeValue: number,
  sieve: SieveResult,
  coordinates: { x: number; y: number; z: number }
): PrimeInfo | null {
  if (primeValue < 2 || primeValue > sieve.maxN || sieve.isPrime[primeValue] !== 1) {
    return null;
  }
  const oneBasedIdx = sieve.primeIndex[primeValue];
  const arrIdx = oneBasedIdx - 1;
  const prevPrime = arrIdx > 0 ? sieve.primes[arrIdx - 1] : null;
  const nextPrime = arrIdx + 1 < sieve.primes.length ? sieve.primes[arrIdx + 1] : null;

  const isTwin = isPrimeNumber(primeValue - 2) || isPrimeNumber(primeValue + 2);
  const isCousin = isPrimeNumber(primeValue - 4) || isPrimeNumber(primeValue + 4);
  const isSexy = isPrimeNumber(primeValue - 6) || isPrimeNumber(primeValue + 6);
  const isSophieGermain = isPrimeNumber(2 * primeValue + 1);
  const isSafe =
    primeValue > 2 && (primeValue - 1) % 2 === 0 && isPrimeNumber((primeValue - 1) / 2);
  const isMersenne = isPowerOfTwo(primeValue + 1);

  return {
    value: primeValue,
    index: oneBasedIdx,
    prevPrime,
    nextPrime,
    gapBefore: prevPrime !== null ? primeValue - prevPrime : null,
    gapAfter: nextPrime !== null ? nextPrime - primeValue : null,
    isTwin,
    isCousin,
    isSexy,
    isSophieGermain,
    isSafe,
    isMersenne,
    mod6: primeValue % 6,
    mod30: primeValue % 30,
    coordinates,
  };
}
