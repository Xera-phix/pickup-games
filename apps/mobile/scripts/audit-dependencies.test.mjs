import assert from 'node:assert/strict';
import test from 'node:test';

import { findBlockingVulnerabilities, findExpiredExceptions } from './audit-dependencies.mjs';

const acceptedReport = {
  vulnerabilities: {
    'image-size': {
      severity: 'high',
      via: [
        { url: 'https://github.com/advisories/GHSA-w3rx-r6r6-pgpr' },
        { url: 'https://github.com/advisories/GHSA-5p2g-fcmc-qvqq' },
      ],
    },
    metro: { severity: 'high', via: ['image-size'] },
    uuid: { severity: 'moderate', via: [{ severity: 'moderate', url: 'https://github.com/advisories/GHSA-moderate' }] },
    expo: { severity: 'high', via: ['metro', 'uuid'] },
  },
};

test('accepts only dependency chains caused by reviewed advisories', () => {
  assert.deepEqual(findBlockingVulnerabilities(acceptedReport), []);
});

test('fails the full dependency chain when a new advisory appears', () => {
  const report = structuredClone(acceptedReport);
  report.vulnerabilities['image-size'].via.push({ url: 'https://github.com/advisories/GHSA-new-advisory' });

  assert.deepEqual(findBlockingVulnerabilities(report), ['expo', 'image-size', 'metro']);
});

test('fails closed on cycles or missing vulnerability causes', () => {
  const report = {
    vulnerabilities: {
      first: { severity: 'high', via: ['second'] },
      second: { severity: 'high', via: ['first'] },
      missing: { severity: 'critical', via: ['not-in-report'] },
    },
  };

  assert.deepEqual(findBlockingVulnerabilities(report), ['first', 'missing', 'second']);
});

test('requires exception review after the recorded date', () => {
  assert.deepEqual(findExpiredExceptions(new Date('2026-09-09T00:00:00Z')), [
    'https://github.com/advisories/GHSA-w3rx-r6r6-pgpr',
    'https://github.com/advisories/GHSA-5p2g-fcmc-qvqq',
  ]);
});