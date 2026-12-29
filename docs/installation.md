# Install, update or remove

## Requirements

A working Home Assistant dashboard and compatible electricity power sensors (W or kW). Daily/long-term energy and cost history uses HA Recorder or configured counters. A single aggregate Grid source and Home consumption source are needed, with complete direct phase loads as an alternative to an aggregate Home sensor in manual mode.

Automatic configuration is intended for Energy Dashboards that also have compatible **live power** measurements. An Energy Dashboard with only accumulated kWh statistics may need manual mappings. No inverter brand is required.

The first public beta, v1.0.0-beta.1, has primarily been tested with HA 2026.12.x; a minimum supported HA version has not yet been established. Automatic setup recognises the supported existing and newer Energy Dashboard preference schemas, not every possible source arrangement.

## Manual installation

1. Obtain the single production `ha-energy-topology-card.js` file from the release assets, or `dist/` in the repository. Do not use the debug or test helper files.
2. Place it in the HA configuration folder under `www/ha-energy-topology-card.js`. If you have just created `www`, restart HA once. Only put public static resources here; never store credentials or private YAML in `www`.
3. In **Settings → Dashboards → Resources** (top-right menu), add `/local/ha-energy-topology-card.js?v=1.0.0-beta.1` as a JavaScript module. If you manage resources in YAML, use the existing `lovelace` section with `resource_mode: yaml` and add this entry under `resources`:

```yaml
lovelace:
  resource_mode: yaml
  resources:
    - url: /local/ha-energy-topology-card.js?v=1.0.0-beta.1
      type: module
```

Merge with your existing resource list. Reload YAML resources or restart HA as appropriate and refresh the browser. Do not create a second resource for the same card.

4. Edit a dashboard, add **Energy Topology Card** from the card picker, or add a manual card using the type-only example in the README. Check the configuration status in the visual editor, then use the HA Save button.

The HA [custom resource documentation](https://contributors.home-assistant.io/frontend/custom-ui/resources/) explains `www`, resource registration and browser caching.

## Update

Back up the existing JS file and card YAML. Replace the JS with the new production file, edit the existing module URL's version query parameter to match the installed release, and reload the dashboard. A change to the query string avoids stale JavaScript. Confirm the card version in the browser console and verify Live and Today. Do not load the old and new resources simultaneously.

If an update fails, restore the old JS and previous YAML if it was edited, adjust the cache-busting query and reload.

## HACS

Manual installation is recommended for the initial beta. The card is not yet listed in HACS, and custom-repository installation is awaiting verification.

## Remove

Remove the card from affected dashboards, remove its module resource once no dashboard uses it, then remove the JS file from `www`. The card does not create HA sensors, change Energy Dashboard settings or configure your inverter; removing it does not remove your actual energy data.
