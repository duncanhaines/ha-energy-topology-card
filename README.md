# Energy Topology Card

A Home Assistant dashboard card that shows where your household electricity is coming from and where it is going — live power, today's energy and electricity costs, in one place.

It adapts to your installation, from Grid and Home only to solar, a battery and monitored two- or three-phase supplies. It can use your existing Home Assistant Energy Dashboard settings, and you can supplement those with your own sensors.

> **v1.0.0-beta.1** is the first public beta. Tested primarily with Home Assistant 2026.12.x. Feedback from different setups and HA versions is welcome.

![Energy Topology Card — Live view with solar, battery and three-phase monitoring (example data)](docs/images/energy-topology-card-live.webp)

## What it shows

- **Live:** power in W/kW, import/export and charge/discharge, battery state of charge, up to three PV strings and phase loads when monitored.
- **Today:** daily energy in kWh, including separate import/export and charge/discharge totals.
- **Costs:** actual costs and export credit, current or published tariffs, interval inspection, historical costs, and supported forecasts when sources are available.
- **Details:** select Grid, Solar, Battery or Home for more information. Optional Predbat adds forecasts and a battery plan timeline; optional Octopus Energy supports UK tariffs. Neither integration is required.

The diagram is a logical energy topology, not an electrical wiring diagram. The Home source ring shows the **share of gross incoming energy/power**, not a precise attribution of household consumption. Storage can be counted twice in daily incoming energy.

## Try the card

**[Launch the interactive demo](https://duncanhaines.github.io/ha-energy-topology-card/)** — explore the card using example households in Home Assistant’s embedded frontend, without installing anything or connecting to your own Home Assistant.

[About the demo](docs/demo.md)

## Getting started

### Install using HACS (recommended)

The card is available as a **custom repository** in HACS; it is not yet in the default HACS catalogue.

1. Open **HACS → three-dot menu → Custom repositories**.
2. Add `https://github.com/duncanhaines/ha-energy-topology-card` and select **Dashboard** as the category.
3. Open **Energy Topology Card**, select **Download** and choose the published beta release. Enable pre-release updates if you want to receive subsequent beta versions.
4. Refresh your dashboard. HACS manages the JavaScript resource and future downloads.

If you have an existing manual installation, remove its old `/local/ha-energy-topology-card.js` resource before switching to HACS. Keep your card configuration.

### Manual installation

Download [ha-energy-topology-card.js from a release](https://github.com/duncanhaines/ha-energy-topology-card/releases) (or [dist/](dist/)), copy it to your HA configuration directory under `www/`, and register it as a JavaScript module in **Settings → Dashboards → Resources**. See [installation and updates](docs/installation.md) for the full steps.

### Add the card

Edit your dashboard, add **Energy Topology Card**, and save. Alternatively, add a manual card with:

```yaml
type: custom:ha-energy-topology-card
```

The card reads the Energy Dashboard configuration, including compatible **live power** mappings. If discovery cannot identify aggregate Grid and Home readings, open the card editor to complete the mapping. Energy-only sensors are not live power sensors.

### Manual setup

If you prefer to supply your own sensors, start with these two:

```yaml
type: custom:ha-energy-topology-card
entities:
  grid_power: sensor.grid_power
  house_load: sensor.house_power
```

Replace the example entity IDs with yours. Power sensors must report W or kW; the default grid convention is positive for import. The optional equipment and features can be added in the visual editor without hand-editing YAML.

For automatic discovery **with extra settings**, set `setup_mode: energy_dashboard` explicitly; type-only YAML is the automatic shortcut, whereas YAML with your own mappings defaults to manual setup.

## Documentation

- [Installation, updates and removal](docs/installation.md)
- [Configuration reference](docs/configuration.md)
- [Reading the card and troubleshooting](docs/troubleshooting.md)
- [Example configurations](examples/)
- [Development and tests](docs/development.md)
- [Changelog](CHANGELOG.md)
- [Roadmap](ROADMAP.md)

## Compatibility and privacy

No mandatory inverter integration, Predbat, Octopus Energy, helper or cloud service is required. Generic/manual mappings support compatible sensors; supplementary automated inverter discovery is limited to the verified SolaX Modbus X3-Hybrid-8kW profile.

The card reads HA state, Energy Dashboard preferences and Recorder data through the existing HA frontend session. The optional installer/editor discovery actions read supported HA entity/device registry data. The card does not control equipment, adjust schedules, send telemetry or contact energy suppliers. It remembers the selected view in the browser's local storage.

## Support

When reporting a problem, include card version, HA version, selected view, the expected behaviour, anonymised YAML and relevant units/states. Do not include account or meter numbers, addresses, tokens, serial numbers or unredacted registry data.

## Licence

[MIT](LICENSE) — Copyright © 2026 Duncan Haines.
