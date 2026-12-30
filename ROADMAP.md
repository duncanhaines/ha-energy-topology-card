# Roadmap

The Energy Topology Card is designed to be simple at a glance, with more detail available when needed. This roadmap starts with the first public beta, **v1.0.0-beta.1**, and records the features being considered for future releases.

Items are grouped by theme, not by promised version or delivery date. Priorities will be informed by beta feedback, real Home Assistant installations and the availability of reliable test data. New features will remain optional; existing configurations should continue to work.

## v1.0 — Beta and stabilisation

The focus is validating the existing card rather than expanding its scope.

- Complete final live-installation checks and publish the beta and interactive demo.
- Collect feedback across hardware, tariff providers, Home Assistant versions, mobile and desktop, light and dark themes, and accessibility.
- Resolve reported regressions, improve compatibility and documentation, and broaden testing of the verified HACS custom-repository installation.
- Progress towards a stable v1.0 release and official HACS listing.

The following features are intentionally reserved for after v1.0. They are not release blockers.

## Post-v1.0 — Forecasts and integrations

| Feature | Proposed scope |
| --- | --- |
| **Independent solar forecasts** | Support Forecast.Solar, Solcast and other suitable HA forecast sources without requiring Predbat. Prefer configured Energy Dashboard forecast sources where accessible, with optional mappings and an unambiguous source selection. Reuse existing forecast displays without counting the same generation twice. |
| **Predbat manual SoC overrides** | Recognise an active manual battery state-of-charge target. Review the Battery detail/status and schedule inspector presentation; distinguish measured SoC, the manual target and predicted SoC, without changing the battery plan or forecast calculations. Validate real active, cleared and unavailable overrides. |
| **Additional tariff-provider adapters** | Extend the existing generic provider contract and UK Octopus reference adapter. Candidates include Tibber, Amber Electric, Nord Pool, Frank Energie, EnergyZero and ENGIE. Prioritise verified demand and compatible data; keep retail tariffs separate from wholesale market prices. |
| **Additional inverter discovery** | Extend the existing Energy Dashboard-first setup and SolaX Modbus reference discovery. Research candidates include Fronius, GoodWe, Huawei, Solarman, Sigenergy, SolarEdge, SMA, Growatt and Victron. Validate each supported integration/model using real registry and measurement data, including units, sign conventions and aggregate versus individual readings. |

## Post-v1.0 — Expanded equipment and topology

| Feature | Proposed scope |
| --- | --- |
| **EV charging and monitored appliances** | Explore a dedicated Appliances view as the preferred design direction, starting with one or more EV chargers. Review Live and Today information, phase allocation, and the relationship to aggregate Home usage. An EV node in the existing topology remains an alternative to assess, not an agreed design. Do not double-count charger consumption or invent phase data. Bidirectional charging requires separate design. |
| **Multiple batteries** | Explore separately monitored battery systems, individual SoC/power/energy and capacity, and a sensible aggregate view. Distinguish available site totals from individual measurements; agree a topology layout before implementation. |
| **Additional solar and inverter configurations** | Assess multiple inverters, more than three PV strings, microinverter or panel-level data, separate storage and generation equipment. Accurate site aggregates should remain usable without displaying every component. Consider additional regional phase-colour presets when supported by evidence. |

## Longer-term — Analysis and planning

- **Energy history and comparisons:** longer periods and historical energy analysis beyond the current views; meaningful comparisons with consistent time zones and data coverage.
- **Battery and system performance:** explore cycling, efficiency and other performance metrics using suitable measured energy data; avoid misleading estimates or unsupported source attribution.
- **Planning views:** consider richer forecast and schedule inspection, retaining clear distinctions between measured, forecast and planned values.
- **Advanced tariff and billing information:** explore country- and provider-specific billing structures where reliable information exists. Retain separate import/export rates and actual costs, explicit fees, and clear currency handling rather than inventing a full billing engine.

## Setup and usability follow-ups

Review whether the more advanced generic tariff schedule and individual forecast mappings can be offered progressively in the visual editor, without making ordinary setup more complicated. They can currently be configured in YAML within the supported contract. Additional phase-colour customization may be considered on evidence and user demand; the established equipment colours remain consistent across the card.

## Development principles

- Home Assistant remains the source of energy, device and tariff data; the card is read-only and does not control equipment or need provider credentials.
- Energy Dashboard discovery remains the generic starting point. Manual mappings must remain available wherever automatic discovery cannot be validated.
- Preserve measured totals, distinguish unknown from zero, and avoid double counting across batteries, solar, appliances and phases.
- Preserve the compact visual hierarchy and test new layouts before implementing them, with regression coverage for existing installations.

Feedback and anonymised real-world examples are welcome via [GitHub issues](https://github.com/duncanhaines/ha-energy-topology-card/issues). Please include the HA integration and relevant entity metadata, not private account details or credentials.
