import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const acceptedAdvisories = new Map([
  ['https://github.com/advisories/GHSA-w3rx-r6r6-pgpr', { reviewBy: '2026-09-08' }],
  ['https://github.com/advisories/GHSA-5p2g-fcmc-qvqq', { reviewBy: '2026-09-08' }],
]);

const severityRank = { info: 0, low: 1, moderate: 2, high: 3, critical: 4 };

function assessVulnerability(name, vulnerabilities, minimumRank, trail = new Set()) {
  const vulnerability = vulnerabilities[name];
  if (!vulnerability || !Array.isArray(vulnerability.via) || vulnerability.via.length === 0) {
    return { valid: false, reachesAcceptedAdvisory: false };
  }
  if (trail.has(name)) return { valid: true, reachesAcceptedAdvisory: false };

  const nextTrail = new Set(trail).add(name);
  const causes = vulnerability.via.map((cause) => {
    if (typeof cause !== 'string') {
      if ((severityRank[cause.severity] ?? Number.POSITIVE_INFINITY) < minimumRank) {
        return { valid: true, reachesAcceptedAdvisory: false };
      }
      const accepted = acceptedAdvisories.has(cause.url);
      return { valid: accepted, reachesAcceptedAdvisory: accepted };
    }

    const dependency = vulnerabilities[cause];
    if (!dependency) return { valid: false, reachesAcceptedAdvisory: false };
    if ((severityRank[dependency.severity] ?? Number.POSITIVE_INFINITY) < minimumRank) {
      return { valid: true, reachesAcceptedAdvisory: false };
    }
    return assessVulnerability(cause, vulnerabilities, minimumRank, nextTrail);
  });

  return {
    valid: causes.every((cause) => cause.valid),
    reachesAcceptedAdvisory: causes.some((cause) => cause.reachesAcceptedAdvisory),
  };
}

function isAcceptedVulnerability(name, vulnerabilities, minimumRank) {
  const assessment = assessVulnerability(name, vulnerabilities, minimumRank);
  return assessment.valid && assessment.reachesAcceptedAdvisory;
}

export function findBlockingVulnerabilities(report, minimumSeverity = 'high') {
  const vulnerabilities = report.vulnerabilities ?? {};
  const minimumRank = severityRank[minimumSeverity];
  return Object.entries(vulnerabilities)
    .filter(([, vulnerability]) => (severityRank[vulnerability.severity] ?? Number.POSITIVE_INFINITY) >= minimumRank)
    .filter(([name]) => !isAcceptedVulnerability(name, vulnerabilities, minimumRank))
    .map(([name]) => name)
    .sort();
}

export function findExpiredExceptions(today = new Date()) {
  const date = today.toISOString().slice(0, 10);
  return [...acceptedAdvisories.entries()]
    .filter(([, exception]) => exception.reviewBy < date)
    .map(([url]) => url);
}

function main() {
  const expired = findExpiredExceptions();
  if (expired.length > 0) {
    console.error(`Dependency audit exceptions require review:\n${expired.join('\n')}`);
    return 1;
  }

  const command = process.platform === 'win32' ? (process.env.ComSpec ?? 'cmd.exe') : 'npm';
  const args = process.platform === 'win32' ? ['/d', '/s', '/c', 'npm audit --json'] : ['audit', '--json'];
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.error || !result.stdout) {
    console.error(result.error?.message ?? result.stderr ?? 'npm audit returned no report.');
    return 1;
  }

  let report;
  try {
    report = JSON.parse(result.stdout);
  } catch {
    console.error('npm audit returned an invalid JSON report.');
    return 1;
  }
  if (report.error) {
    console.error(`npm audit failed: ${report.error.summary ?? report.error.message ?? 'unknown error'}`);
    return 1;
  }

  const blocking = findBlockingVulnerabilities(report);
  if (blocking.length > 0) {
    console.error(`Unaccepted High/Critical dependency vulnerabilities:\n${blocking.join('\n')}`);
    return 1;
  }

  console.log(`Dependency audit passed with ${acceptedAdvisories.size} reviewed image-size advisories accepted until 2026-09-08.`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main();
}