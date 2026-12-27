# WebChucK IDE Developer Guide

How to contribute to WebChucK IDE development!

**NOTE**: All development is done on the `dev` branch. `main` is reserved for release.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for codebase design, coding conventions, and PR review expectations.

## Table of Contents

- [Setup](#setup)
- [Development](#development)
- [Linting & Formatting](#linting--formatting)
- [Accessibility Testing](#accessibility-testing)
- [Building](#building)
- [Deploy and Release](#deploy-and-release)

## Setup

Make sure you have [Git](https://git-scm.com) and [Node](https://nodejs.org) (20.11+; CI uses Node 22) installed.

Testing **WebChuGL** requires a WebGPU-capable browser. Vite serves the required COOP/COEP headers automatically during local development and preview.

Clone the repository if you haven't already:

```bash
git clone https://github.com/ccrma/webchuck-ide.git
```

In the `webchuck-ide` repo, install npm dependencies:

```bash
npm install
```

## Development

To run WebChucK IDE on a local development server for testing:

```bash
npm run dev
```

To preview a production build locally (after `npm run build`):

```bash
npm run preview
```

## Linting & Formatting

Run ESLint (auto-fixes issues in `src/`):

```bash
npm run lint
```

Format `src/` with Prettier, or verify formatting without modifying files:

```bash
npm run format
npx prettier --check src
```

## Accessibility Testing

To run local accessibility testing, make sure the local development server is running (`npm run dev`), then:

```bash
npm run a11y
```

Before opening a PR or deploying, make sure `npm run a11y` passes and check your changes in both light and dark themes and in both WebChucK and WebChuGL modes.

## Building

Build WebChucK IDE to a static site by running:

```bash
npm run build
```

This runs TypeScript type-checking (`tsc`) and places the production static files in `./dist`.

## Deploy and Release

To release a new version of WebChucK IDE:

1. **On the `dev` branch**, bump the version number (without creating a tag yet):

```bash
npm version patch --no-git-tag-version    # or minor/major as appropriate
git add package.json package-lock.json
git commit -m "Bump version to X.X.X"
git push origin dev
```

2. **Create a pull request** merging `dev` into `main` with the version bump.

3. **Once merged to `main`**, build and deploy:

```bash
npm run clean
npm install
npm run build
```

Copy the `./dist/` folder to hosting destination.

4. **Tag the release** on the `main` merge commit:

```bash
git tag -a vX.X.X -m "Release version X.X.X"
git push origin vX.X.X
```

Then publish the GitHub Release for vX.X.X on GitHub. Talk to **@gewang** to update the [WebChucK IDE](https://chuck.stanford.edu/ide) site.
