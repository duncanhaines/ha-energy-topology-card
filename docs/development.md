# Development

The source is split into focused modules. The minified standalone distribution has no runtime package dependencies; the build uses lockfile-pinned esbuild.

## Build and deterministic testing

Use Node 24.24.0 (see `.node-version`) and npm 11.21.3. Python 3 is needed for the optional Lab builder and crescent verification.

```sh
npm ci --ignore-scripts
npm run verify:source
npm run build
npm test
python3 scripts/verify-crescent.py
node scripts/run-regression.cjs native
node scripts/run-regression.cjs minified
node scripts/run-regression.cjs debug
```

- `src/`: application, adapters, configuration, discovery, history/forecast logic, renderers and editor modules.
- `dist/ha-energy-topology-card.js`: only this minified production resource should be installed.
- `scripts/`: deterministic build, accepted-source fingerprints and test orchestration.
- `test-support/`, `tests/`, `lab/`: test-only helpers, synthetic fixtures, regression suites and interactive development Lab.
- `examples/`: complete sample card YAML.

The accepted-source verifier is a release-baseline guard, not a general rule that prevents intentional future source edits. Update the fingerprints and release baselines only after reviewing an intentional change.

A build creates ignored debug/helper files and a duplicate root resource for the existing tests; do not distribute these as installation assets. The regression runner copies fixture files into ignored `.work/<mode>/`. Each mode runs the 35-suite list in an isolated directory. Native mode exercises source modules, while the two bundle modes exercise the actual standalone production class with separate test-only exports.

## Interactive Lab

```sh
node scripts/prepare-lab.cjs
python3 lab/build-standalone.py
```

Open `lab/test-lab.html` locally, or serve the Lab with a static HTTP server (see [Lab notes](../lab/README.md)). The local preview simulates HA with synthetic data and locally supplied icon rendering. The optional official-preview mode uses external frontend assets and needs network access. Neither substitutes for checking the actual HA frontend, Recorder or provider integration.

Browser smoke tests use Python Playwright and Chromium separately from the deterministic suite. Install Playwright/Chromium in a suitable dev environment, build the standalone Lab, and run `python3 lab/ui-final-review-smoke.py`. Review any additional `*-smoke.py` scripts for their scenario requirements. Test physical touch, keyboard, actual screen readers, theme changes and HA visual editor separately.

The supplied GitHub Actions workflow builds and checks the committed production JS plus deterministic tests in all three modes. It does not publish releases or run real-browser smoke tests. CI must be green on the public repository before publishing.

## Publish a versioned release

HACS uses the tag of a published GitHub Release as its version, not the package version alone. The default branch is useful for development, but its commit hash is not a release version. The production resource must always be named `ha-energy-topology-card.js`.

For each release:

1. Agree and stamp the new version in `package.json`, `package-lock.json` and `src/core/constants.mjs`; update the release references in the documentation and add a matching `## vX.Y.Z` section to `CHANGELOG.md`.
2. Review the source fingerprints, rebuild the production file, test in a clean checkout and commit on a feature branch. Wait for the commit checks, then open a PR. Merge after the required PR checks pass.
3. Wait for the successful **Build and regression tests** run for that exact commit on the default branch.
4. In GitHub Actions, open **Publish versioned release**, select the default branch and run it with the exact version from `package.json` (for example `1.0.0-beta.1`, without the leading `v`).
5. The workflow verifies the version, changelog, successful CI and reproducible distribution, then publishes the matching `v`-prefixed release and attaches the standalone production JS. Versions with a pre-release suffix are marked as pre-releases. No development/debug files or test assets are attached.
6. Verify the published tag, release asset and HACS download/version in a real Home Assistant install.

The release action is manual: ordinary commits, pull requests and Pages deployments never publish a new release. Existing release tags must not be overwritten. If a release attempt leaves a tag or draft behind, inspect it in GitHub before retrying; publish or repair the incomplete release only after verifying it targets the intended tested commit.

## Public demo

Run `node scripts/build-demo.cjs` and `node scripts/test-demo.cjs` after a production build. Serve the generated `.work/pages/` directory locally to try the same static files intended for GitHub Pages. See [demo](demo.md). The Pages publishing workflow is manual; it does not publish on each development push.
