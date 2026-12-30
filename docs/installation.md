# Install, update or remove

## Requirements

A working Home Assistant dashboard and compatible electricity power sensors (W or kW). Daily/long-term energy and cost history uses HA Recorder or configured counters. A single aggregate Grid source and Home consumption source are needed, with complete direct phase loads as an alternative to an aggregate Home sensor in manual mode.

Automatic configuration is intended for Energy Dashboards that also have compatible **live power** measurements. An Energy Dashboard with only accumulated kWh statistics may need manual mappings. No inverter brand is required.

The first public beta, v1.0.0-beta.1, has primarily been tested with HA 2026.12.x; a minimum supported HA version has not yet been established. Automatic setup recognises the supported existing and newer Energy Dashboard preference schemas, not every possible source arrangement.

## Install with HACS (recommended)

Install and configure [HACS](https://www.hacs.dev/) first if needed. The card has been tested using a custom repository; it is not yet listed in the default catalogue.

1. Open **HACS** in Home Assistant and choose **Custom repositories** from the three-dot menu.
2. Enter `https://github.com/duncanhaines/ha-energy-topology-card` as the repository, select **Dashboard** as the category, and choose **Add**.
3. Find **Energy Topology Card** in HACS, open it and select **Download**. Select `v1.0.0-beta.1` (or the desired published release) in the version picker if needed. Beta releases are deliberately marked as pre-releases.
4. HACS installs the production JS under `www/community/ha-energy-topology-card/` and normally registers the resource automatically. Refresh the dashboard. If you manage resources in YAML, add the following module entry yourself:

```yaml
lovelace:
  resource_mode: yaml
  resources:
    - url: /hacsfiles/ha-energy-topology-card/ha-energy-topology-card.js
      type: module
```

Merge with the existing resources list; do not create duplicate resources.

5. Edit a dashboard, add **Energy Topology Card** from the card picker, or use `type: custom:ha-energy-topology-card` in a manual card. Check the configuration status in the visual editor and save.

### Switching from a manual installation

Remove the old `/local/ha-energy-topology-card.js` dashboard resource (including its version query string) before switching to HACS. Remove the obsolete manual JS after confirming the HACS installation works. The existing card YAML can stay as it is. Do not load both resources simultaneously.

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

### HACS

Use HACS or the Home Assistant update entity to install new published releases. While testing the beta, enable **Include pre-releases** in the repository menu (or enable its pre-release switch, depending on your HACS version) so future beta updates are offered. If the update is not visible yet, use **Update information** in the repository menu and reopen it.

If you previously installed directly from the default branch, HACS may show a seven-character commit hash instead of a version. Open the repository menu, select **Redownload**, choose **Need a different version?** if offered, and select the desired versioned release rather than the default branch. After downloading, HACS should show its release tag.

HACS manages downloads and the resource URL; do not manually overwrite its files or add a second resource. Refresh the dashboard after updating. To return to an earlier release, use the version picker when redownloading.

### Manual installation

Back up the existing JS file and card YAML. Replace the JS with the new production file, edit the existing module URL's version query parameter to match the installed release, and reload the dashboard. A change to the query string avoids stale JavaScript. Confirm the card version in the browser console and verify Live and Today. Do not load the old and new resources simultaneously.

If an update fails, restore the old JS and previous YAML if it was edited, adjust the cache-busting query and reload.

## Remove

Remove the card from affected dashboards. For a HACS installation, open the repository in HACS and select **Remove**. If you maintain dashboard resources manually, remove the HACS module resource once no dashboard uses it. For a manual installation, remove the module resource and its JS file from `www`.

The card does not create HA sensors, change Energy Dashboard settings or configure your inverter; removing it does not remove your actual energy data.
