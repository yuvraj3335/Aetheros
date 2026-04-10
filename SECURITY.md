# Security Policy

## Supported Versions

Aetheros is currently maintained on the latest `main` branch and the latest published release only. There are no long-lived support branches yet, so security fixes land in the current development line first.

## Reporting A Vulnerability

Please do not open public GitHub issues for suspected security vulnerabilities.

Preferred reporting path:

1. Use GitHub Security Advisories or the repository host's private vulnerability reporting flow for this repository.
2. Include the affected version or commit, the impacted surface, reproduction steps, and any proof-of-concept material needed to confirm the issue.
3. Sanitize secrets, API keys, certificates, and customer data before sharing logs, configs, or payload samples.

If private reporting is not available in your deployment environment, contact the repository owner or maintainer through an existing private channel before any public disclosure.

What to expect after a report:

- We will acknowledge receipt, reproduce the issue, and confirm severity as quickly as possible.
- We will coordinate a fix and disclosure timeline with the reporter before public release when the finding is valid.
- We may ask for additional environment details if the issue depends on proxy, admin-auth, transport, or browser-specific configuration.

## Supply-Chain Artifacts

Aetheros now publishes two supply-chain artifacts from the repository root:

- `sbom/aetheros.cyclonedx.json` is the tracked CycloneDX SBOM for the npm dependency graph.
- `reports/npm-audit.json` is the CI-generated npm audit report artifact for each pull request and push run.

Local commands:

```bash
npm run sbom:generate
npm run audit:report
```

The SBOM generator uses `npm sbom --package-lock-only --sbom-format cyclonedx --sbom-type application` and normalizes the output so the checked-in artifact changes only when the dependency graph changes.

## Dependency Update Strategy

Dependency updates follow a small, explicit cycle instead of ad hoc version churn:

1. Prefer targeted patch and minor upgrades for security fixes.
2. Review major-version upgrades separately when they change runtime behavior, build tooling, or generated output.
3. Regenerate the SBOM every time `package.json` or `package-lock.json` changes.
4. Re-run the full validation stack for dependency updates:

```bash
npm run lint
npm run build
npm test
```

5. Treat build-time and test-time dependencies as part of the supply chain, not just production dependencies, because the UI build, OpenAPI generation, tests, and packaging all run in CI.

Current CI posture:

- CI always captures an `npm audit` report artifact so dependency drift is visible on every PR and push.
- The audit step is intentionally reporting-only right now because dependency remediation is tracked separately; once high and critical findings are cleared, CI should tighten to a blocking `npm audit --audit-level=high` gate.

## SBOM Refresh Checklist

When dependencies change:

1. Run `npm install` or the minimal update command needed for the change.
2. Run `npm run sbom:generate`.
3. Review the generated SBOM diff to confirm the expected package additions, removals, and version changes.
4. Run `npm run audit:report` locally if the update was security-motivated or changed the toolchain.
5. Run `npm run lint`, `npm run build`, and `npm test` before merging.
