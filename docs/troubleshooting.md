# Reading the card and troubleshooting

## What the figures mean

| Display | Meaning |
|---|---|
| Live | Instantaneous power (W/kW), not accumulated energy. Arrows show direction; coloured connections identify the source or destination. |
| Today | Energy since local midnight (kWh). A value marked ≈ is estimated from recorded power. |
| — / grey | A required value is unknown or unavailable. A valid zero is not missing data. Equipment deliberately excluded from setup is not shown. |
| Home source percentages | Gross incoming source mix: grid import, solar generation and battery discharge. Not measured attribution of household consumption. Charging the battery and discharging it later can count the same energy twice. |
| Costs | Import cost less export compensation. Negative import prices can reduce net costs; negative export compensation increases them. |
| Forecast | A prediction, not a measured total. Where available, the daily expected total uses actual energy plus the remaining forecast. The end-of-day variance compares the expected total to the original daily forecast. |
| Battery available energy | Estimated energy above the configured minimum SOC. Capacity, reserve and forecast inputs may be missing. |

## Common problems

- **Custom element does not exist:** check the JS resource URL, JavaScript module type and browser console. If upgrading, update the URL version parameter and refresh. Remove duplicate resources.
- **Automatic setup cannot complete:** inspect Settings → Dashboards → Energy and check that Grid and Home have appropriate live power in W/kW, not only cumulative kWh. Use the card editor for missing or ambiguous mappings. With additional YAML settings, explicitly set `setup_mode: energy_dashboard`.
- **Unexpected arrows:** inspect the raw sensor sign during known import/export or charge/discharge. Set the matching sign convention in the card. For calculated phase load, also check the independent phase grid sign; avoid using inverter output as grid import.
- **Live works but Today is missing:** verify the recorder includes those sensors, that mapped counters report energy and reset as expected, and that midnight history or HA long-term statistics exist. If the live sensor was overridden, the card may have deliberately suppressed mismatched Dashboard totals. Only retain those totals if they measure the same meter.
- **HA Energy Dashboard and the card differ:** compare raw directional totals, local midnight boundaries and statistics cut-off. Check whether the displayed card value is estimated. The Home ring is not a household source-attribution calculation; differences from HA's energy distribution are possible even with the same raw totals.
- **PV strings or phases are missing:** confirm individual sensors are mapped and report power. Their daily values require separate counters or usable recorded history. Per-phase loads require complete direct measurements or appropriate inverter/grid pairs; never assume an unmonitored phase is zero.
- **A battery schedule or forecast is missing:** check Predbat is enabled for this card, its prefix matches the instance, and the relevant plan/forecast entities are populated. A forecast that does not reach empty within its horizon is not evidence the battery will never empty.
- **Tariff chart or cost values are missing:** fixed and snapshot-only rates need not have a published chart. Check daily cost counters or compensation statistics, tariff attribute fields, timestamp offsets and unit currency. Gaps cannot be filled by inventing rates or extrapolating actual costs. Generic schedules currently use YAML.
- **Tariffs appear grey:** check HA currency and the rate unit. Some currencies lack a default positive band width; set the import/export colour steps in Appearance to a meaningful local size. Values are major currency per kWh, e.g. GBP 0.05 is 5p/kWh.
- **Negative expected cost:** the forecast can include future import credits during negative-priced slots. Compare actual and expected costs, and inspect the tariff and credit breakdown; a forecast is not a guaranteed bill.

## Reporting a problem

Include the card version (shown in the browser console), Home Assistant version, browser and device, selected view, installation type and expected/observed behaviour. Include only relevant anonymised YAML, entity units, sample values, timestamps with offsets and screenshots. Redact addresses, tokens, supplier account and meter identifiers, device serials and personal entity prefixes. Use a synthetic sample if possible.

See [configuration](configuration.md) and [installation](installation.md).
