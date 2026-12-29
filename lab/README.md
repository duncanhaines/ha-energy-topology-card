# Energy Topology Card Lab

A development-only interactive preview with synthetic Home Assistant states and test fixtures. Do not install the Lab as a HA module.

From the repository root, run `npm run build`, `node scripts/prepare-lab.cjs`, and `python3 lab/build-standalone.py`, then open `lab/test-lab.html`. Alternatively, run `python3 -m http.server 8000 --directory lab` from the root and open `http://localhost:8000/`.

The local frontend is a simulation. Optional official-preview mode can load third-party/HA frontend assets over the network. Do not use it as evidence of live HA data, exact icon rendering or full browser compatibility. Keep the included MDI attribution in `MDI-ICON-LICENSE.txt`; the production card uses Home Assistant's icons and its independently drawn crescent, not Lab icon assets.

See [development](../docs/development.md) for deterministic regression and browser smoke tests.
