import assert from 'node:assert/strict';
import test from 'node:test';

import { computePrimeSieve, inspectPrime, isPrimeNumber, MAX_SUPPORTED_N } from './primes.ts';

test('sieve up to 30 lists the 10 primes with 1-based indices', () => {
  const sieve = computePrimeSieve(30);
  assert.equal(sieve.maxN, 30);
  assert.deepEqual([...sieve.primes], [2, 3, 5, 7, 11, 13, 17, 19, 23, 29]);
  assert.equal(sieve.isPrime[2], 1);
  assert.equal(sieve.isPrime[1], 0);
  assert.equal(sieve.isPrime[27], 0);
  assert.equal(sieve.primeIndex[29], 10);
  assert.equal(sieve.primeIndex[28], 0);
});

test('sieve clamps N to the supported range and floors fractions', () => {
  assert.equal(computePrimeSieve(1).maxN, 10);
  assert.equal(computePrimeSieve(99.9).maxN, 99);
  const full = computePrimeSieve(MAX_SUPPORTED_N + 1);
  assert.equal(full.maxN, MAX_SUPPORTED_N);
  // pi(350000) = 29977, the count the visualizer advertises.
  assert.equal(full.primes.length, 29977);
  assert.equal(full.primes[full.primes.length - 1], 349981);
});

test('smaller N after a larger sieve returns only primes up to N', () => {
  computePrimeSieve(1000);
  const sieve = computePrimeSieve(20);
  assert.deepEqual([...sieve.primes], [2, 3, 5, 7, 11, 13, 17, 19]);
  assert.equal(sieve.isPrime.length, 21);
  assert.equal(sieve.primeIndex.length, 21);
});

test('isPrimeNumber handles edges and values beyond the cached sieve', () => {
  assert.equal(isPrimeNumber(0), false);
  assert.equal(isPrimeNumber(1), false);
  assert.equal(isPrimeNumber(2), true);
  assert.equal(isPrimeNumber(3), true);
  assert.equal(isPrimeNumber(4), false);
  assert.equal(isPrimeNumber(561), false); // Carmichael number, 3 * 11 * 17
  assert.equal(isPrimeNumber(999983), true); // largest prime below 10^6
  assert.equal(isPrimeNumber(999984), false);
});

test('inspectPrime reports neighbours, gaps and special classes', () => {
  const sieve = computePrimeSieve(100);
  const info = inspectPrime(11, sieve, { x: 1, y: 2, z: 3 });
  assert.ok(info);
  assert.equal(info.index, 5);
  assert.equal(info.prevPrime, 7);
  assert.equal(info.nextPrime, 13);
  assert.equal(info.gapBefore, 4);
  assert.equal(info.gapAfter, 2);
  assert.equal(info.isTwin, true); // 11 and 13
  assert.equal(info.isCousin, true); // 7 and 11
  assert.equal(info.isSophieGermain, true); // 2 * 11 + 1 = 23
  assert.equal(info.isSafe, true); // (11 - 1) / 2 = 5
  assert.equal(info.isMersenne, false);
  assert.deepEqual(info.coordinates, { x: 1, y: 2, z: 3 });

  const mersenne = inspectPrime(31, sieve, { x: 0, y: 0, z: 0 });
  assert.ok(mersenne);
  assert.equal(mersenne.isMersenne, true); // 2^5 - 1
});

test('inspectPrime rejects composites and out-of-range values', () => {
  const sieve = computePrimeSieve(50);
  assert.equal(inspectPrime(1, sieve, { x: 0, y: 0, z: 0 }), null);
  assert.equal(inspectPrime(49, sieve, { x: 0, y: 0, z: 0 }), null);
  assert.equal(inspectPrime(53, sieve, { x: 0, y: 0, z: 0 }), null);
});
