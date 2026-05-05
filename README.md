# Sugar Cube

Terminal-first AI coding agent repository.

This repository contains the Sugar Cube application in the `sugar-cube/` folder. The `sugar-cube` package is the production-ready core project and includes build, test, lint, and packaging support.

## Repository Contents

- `sugar-cube/` - primary Sugar Cube application and CLI
- `openclaw/` - separate project workspace included in the repository
- `README-dev.md` - local developer setup notes for the repo
- `PRODUCTION_READY_VERIFICATION.md` - production readiness checklist for Sugar Cube

## Quick Start

```bash
cd sugar-cube
npm install
npm run build
npm test
```

To run the interactive CLI:

```bash
cd sugar-cube
npm run dev:cli
```

## GitHub CI

A GitHub Actions workflow is provided at `.github/workflows/ci.yml` and will:

- install dependencies in `sugar-cube`
- run lint
- run tests
- compile the package
- create an npm package bundle via `npm pack`

## Production Readiness Improvements

The following fixes are now applied:

- Added ESLint configuration and ignore rules for `sugar-cube`
- Added a smoke test file to ensure `npm test` succeeds
- Added root-level GitHub Actions workflow for `sugar-cube`
- Updated root `.gitignore` to support Node and Python projects
- Replaced the root README with a repository-focused summary for Sugar Cube

## Hosting on GitHub

This workspace is not currently a Git repository. To publish it as a private GitHub repository named `sugar-cube`, use:

```bash
git init
git add .
git commit -m "Initial Sugar Cube repository"
```

Then create a private GitHub repo and push:

```bash
gh repo create sugar-cube --private --source . --remote origin --push
```

If `gh` is not installed, create the repo in GitHub web and then run:

```bash
git remote add origin https://github.com/<your-user>/sugar-cube.git
git push -u origin main
```

## Notes

The sugar-cube package is now configured for automated CI and a basic test pass. For full production readiness, you should still validate deployment in a staging environment, confirm database/service credentials, and complete end-to-end runtime integration tests.
