# Deployment runbook

## Release flow
1. Make changes in a feature branch; do not use Lovable AI chat.
2. Open a GitHub pull request against `main`.
3. Run CI and review the diff, generated proof log and manual QA checklist.
4. Merge the PR after required checks and review.
5. Lovable synchronises GitHub `main` and publishes the project.
6. Confirm the footer release marker and `/release.json` match the release files on `main`.

## Confirming the live release
Open the deployed site and fetch `/release.json`. Compare version, date and summary with `src/data/release.ts` and `public/release.json` on `main`. Run the live-check workflow. A successful deployment request alone is not proof the release is live.

## If the live site lags
Check Lovable's GitHub sync and publish/deployment status. Do not use Lovable AI chat to repair or apply code changes. Re-run live-check after sync completes.

## Rollback
Revert the offending commit or merge commit on GitHub with a new revert commit/PR. Allow Lovable to sync and publish the reverted `main` state, then verify `/release.json` and all routes.

## Secrets
Do not commit secrets, API keys, environment files, private keys or credentials. This project remains frontend-only and does not require a backend credential.
