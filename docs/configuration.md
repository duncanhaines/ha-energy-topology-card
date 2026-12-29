# Configuration reference

Start with the visual editor if possible. Entity IDs below illustrate roles, not real entities. The settings are for v1.0.0-beta.1.

## Setup source

| Setting | Default / permitted value | Purpose |
|---|---|---|
| `type` | `custom:ha-energy-topology-card` | Required card type. |
| `setup_mode` | Type-only card: automatic; otherwise manual. Explicit `energy_dashboard` or `manual`. | Use Energy Dashboard mappings or select them manually. |
| `exclude_equipment` | Omitted; list containing `solar` and/or `battery`. | Automatic mode only: exclude those optional devices; existing explicit mappings are retained in YAML when excluded. |
| `dashboard_totals` | Omitted; mapping of `grid`, `home`, `solar`, `battery` to true or false. | Automatic mode only: explicitly keep or suppress corresponding Energy Dashboard totals after a live meter override. |

**Automatic:** type-only works without authoring a list of entities. For additional settings, use `setup_mode: energy_dashboard`. The card uses compatible mapped Grid, Home, Solar and Battery live entities; HA-normalised net power/signs are used where appropriate. If the source is missing, ambiguous or incompatible, select the correct aggregate entity in the editor. It will not silently choose one of several independent sources or synthesise an arbitrary net sensor.

Overriding a whole-meter live source (or its relevant sign) automatically suppresses mismatched associated dashboard statistics and metadata. Only set the corresponding `dashboard_totals` role to true if the replacement sensor measures the same physical meter/installation; false explicitly disables that role's totals. Explicit daily, cumulative and tariff mappings have priority. This protection avoids combining unrelated power and energy readings.

The visual editor supports equipment mapping, progressive energy counter choices, costs and appearance settings, optional integration discovery and restoration of Energy Dashboard defaults. Use the HA Save button. Integration suggestions are reviewed and only applied when selected; there is no background registry scan.

## Live entity mapping

All power sensors use W or kW. Solar, Home and direct phase load measurements must represent non-negative power. SOC is 0–100 percent; use a % sensor (manual YAML also accepts a unitless percentage).

| Key under `entities` | Purpose |
|---|---|
| `grid_power` | Required signed whole-installation grid power (import/export). |
| `house_load` | Whole-home consumption; required unless complete direct load mappings for the selected 2/3-phase supply are present. |
| `solar_power` | Optional total solar power; authoritative if explicitly configured, even when unavailable. |
| `pv1`, `pv2`, `pv3` | Optional PV string powers. Two or three mapped strings produce branch nodes. With one string, the aggregate Solar node displays it rather than an extra node. Without a configured total sensor, the card requires the complete configured PV sum. |
| `battery_power` | Optional signed net aggregate battery power (charge/discharge). |
| `battery_soc` | Optional state of charge; requires `battery_power`. |
| `load_l1`, `load_l2`, `load_l3` | Direct per-phase household loads. |
| `inverter_l1`, `inverter_l2`, `inverter_l3` | Inverter power per phase, paired with the corresponding grid sensor in calculated mode. |
| `grid_l1`, `grid_l2`, `grid_l3` | Signed grid power per phase, paired with inverter phase power. |

```yaml
type: custom:ha-energy-topology-card
grid_positive_is: export
battery_positive_is: charge
entities:
  grid_power: sensor.grid_net_power
  house_load: sensor.house_power
  solar_power: sensor.pv_total_power
  pv1: sensor.pv_string_1_power
  pv2: sensor.pv_string_2_power
  battery_power: sensor.battery_net_power
  battery_soc: sensor.battery_soc
```

Set the sign conventions to match your sensor, not the arrows you want to see. For example, positive grid reading when exporting requires `grid_positive_is: export`. Negative battery readings during charging require `battery_positive_is: discharge`.

## Phase and presentation settings

| Setting | Default | Accepted values / notes |
|---|---|---|
| `phases` | `1` | 1, 2, 3. Use explicit 2 or 3 whenever individual phase mappings exist. |
| `phase_load_mode` | `direct` | `direct` or `calculated`. Valid direct phase readings take precedence in calculated mode. |
| `phase_naming` | `iec` | `iec` (L1/L2/L3), `abc`, `rst`, `ryb`, `numeric`. |
| `phase_colours` | `brown_black_grey` | Also `red_yellow_blue`, `black_red_blue`, `red_black_blue`, `red_white_blue`, `yellow_green_red`. Display only. |
| `grid_positive_is` | `import` in manual mode | `import`, `export`. Automatic mode derives sign from HA where available. |
| `battery_positive_is` | `charge` in manual mode | `charge`, `discharge`. Automatic mode derives sign from HA where available. |
| `phase_grid_positive_is` | Same as aggregate grid | Independent `import` or `export` convention for calculated phase inputs. |
| `animate` | `true` | Boolean, motion in Live only; reduced-motion preference is respected. |
| `show_inactive_connections` | `true` | Boolean, whether to display inactive connections. |
| `deadband_w` | `5` | Non-negative number; grid/battery power within this absolute threshold is rendered as zero in Live. |
| `stale_after_seconds` | `900` | Non-negative number; warning threshold. In the current runtime 0 falls back to 900, rather than disabling warnings. |

In calculated mode, a phase load is inverter power plus signed grid import (subtract export-positive grid readings) when a valid direct reading is absent. This equation must match your actual sensor definitions and system scope. Each calculated phase needs both inverter and grid sensors. A two-phase supply cannot map L3. With partial monitoring, unmonitored phases are N/A; aggregate-only setups omit the phase row. Home uses the complete sum of direct phase loads if `house_load` is omitted, never a partial sum or inferred phase substitution. If a configured aggregate Home sensor is unavailable, that does not silently change its measurement basis.

## Today's energy and history

All daily and cumulative counters must be non-negative Wh, kWh or MWh, separately mapped by direction rather than as a signed net value. They accept:

- `home`, `solar`, `pv1`, `pv2`, `pv3`
- `grid_import`, `grid_export`
- `battery_charge`, `battery_discharge`
- `load_l1`, `load_l2`, `load_l3`

```yaml
daily_entities:
  home: sensor.house_energy_today
  solar: sensor.solar_energy_today
  grid_import: sensor.grid_import_today
  grid_export: sensor.grid_export_today
  battery_charge: sensor.battery_input_today
  battery_discharge: sensor.battery_output_today
cumulative_entities:
  pv1: sensor.pv1_energy_total
  pv2: sensor.pv2_energy_total
actual_entities:
  solar_hour: sensor.solar_energy_this_hour
```

These examples are fragments to add to a complete card configuration. Native current-day counters take priority, then usable Energy Dashboard statistics (automatic mode with the corresponding source retained), cumulative counter deltas, then recorded power estimates (≈). Explicit counter mappings replace corresponding automatic statistics. Unknown values display —, not zero. Native day counters should reset at HA local midnight; cumulative counters need a valid midnight baseline and continuous valid samples. Recording estimates require adequate history coverage; missing intervals are not interpolated or extrapolated. Statistics can have a recorded cut-off earlier than the current time.

The home ring is calculated from **gross incoming generation + grid import + battery discharge**, not exact household supply attribution. Over a day stored energy can be counted twice, and HA Energy Dashboard may use different attribution and statistical cut-offs. Compare the raw directional totals and sensor scope before comparing ring percentages.

## Battery capacity and available energy

Optional aggregate battery metadata:

```yaml
battery:
  capacity_kwh: 11.6
  reserve_percent: 10
```

Use at most one capacity setting (`capacity_kwh` positive kWh or `capacity_entity` positive energy unit) and at most one reserve setting (`reserve_kwh`, `reserve_percent` 0–100, or `reserve_entity` with energy/% unit). Reserve cannot exceed known capacity. Explicit values override derived metadata; a nonempty independent block takes priority over Predbat metadata. HA's mapped battery capacity may be discovered in automatic setup. A missing reserve is not assumed to be zero. Stored energy is estimated using SOC and capacity; available energy excludes the reserve. Battery-only runtime is a historic load-based estimate, not a guarantee. Multiple independent battery nodes are not supported yet.

## Costs and tariff inputs

Costs appears when applicable explicit or discovered tariff/cost data exists. It is not a full electricity-billing system. Import and export are independent, and costs/credit may be unavailable even when energy is reported.

| Key under `cost_entities` | Expected data |
|---|---|
| `import_rate`, `next_rate`, `export_rate` | Snapshot sensors in a supported rate unit, such as GBP/kWh. A snapshot is not an assumed fixed or published tariff. |
| `standing` | Daily standing charge in HA currency, only map separately if excluded from actual costs. |
| `import_cost`, `export_credit` | Actual cost/compensation counters in HA currency. Positive export compensation is displayed as a credit reducing net cost; negative compensation is a cost to export. |
| `import_energy`, `export_energy` | Recorded directional daily/resetting energy counters for tariff inspection. The corresponding daily energy mapping can be used where available. |
| `yesterday`, `today`, `tomorrow` | Explicit legacy Octopus GBP rate events, with entries `start`, `end`, `value_inc_vat`. |
| `export_yesterday`, `export_today`, `export_tomorrow` | Corresponding export rate events. |

Energy Dashboard may supply actual cost statistics, rate sensors or fixed rate values automatically when available. It does not automatically provide a generic published schedule or standing charge. All rate inputs must use the configured HA currency; the card doesn't convert currencies. Major ISO codes with /kWh, /Wh or /MWh are preferred; GBP p/kWh and unambiguous local minor-unit aliases are supported.

For fixed rates, use **one** choice per direction:

```yaml
tariffs:
  import:
    fixed_rate: 0.25
    unit: GBP/kWh
  export:
    fixed_rate_entity: sensor.fixed_export_rate
```

An entity supplies its own unit. A fixed value or entity is the declared current/forward tariff, not evidence of earlier rates; no invented next tariff or historical schedule is shown.

For genuinely variable rates, map a list attribute on one or more entities:

```yaml
tariffs:
  import:
    schedule:
      - entity: sensor.utility_rates
        attribute: rates
        start_field: from
        end_field: to
        rate_field: price
        unit: EUR/kWh
```

Example list item: `{"from":"2026-12-29T10:00:00+01:00","to":"2026-12-29T10:15:00+01:00","price":0.22}`. Timestamps need explicit time-zone offsets or epoch milliseconds. Choose a currency consistent with HA. The editor configures simple/fixed/current rates; generic schedules remain YAML mappings. Each direction permits exactly one fixed value, fixed entity or schedule. Do not combine it with conflicting legacy rate events; a published schedule can coexist with explicit current/next snapshots for the headline, but conflicting rates are not used for actual-cost arithmetic. Genuine 15-, 30- and 60-minute intervals and mixed supported durations render by actual timestamps, including DST. Gaps and conflicting overlaps stay unavailable. No automatic aggregation of adjacent equal prices.

### Tariff colours

`tariff_colour_step` (import) and `export_tariff_colour_step` (export) are optional positive major-currency/kWh band widths. Defaults for both: GBP/EUR/AUD/NZD/CHF 0.05; USD/CAD 0.025; SEK 0.5; NOK/DKK/PLN 0.25; CZK 1.25; JPY 5. Unknown currencies use neutral positive colours unless a custom step is provided. Import uses ten positive bands plus the highest overflow colour; export uses five plus overflow in a purple gradient. Negative and zero rates have separate colours. The absolute scale is not a daily min/max normalisation. Configure separate band widths if necessary; equipment colours are unaffected.

## Optional integrations

| Setting | Default | Purpose |
|---|---|---|
| `octopus` | `false` | UK Octopus Energy tariff discovery; opt in. Explicit compatible tariff inputs take precedence. |
| `predbat` | `false` | Enable optional Predbat status, forecast and schedule reads. |
| `predbat_prefix` | `predbat` | Override the Predbat prefix when needed. |
| `forecast_entities` | Defaults from enabled Predbat | Explicit overrides on a role-by-role basis. Null or empty value suppresses a default. Ignored when Predbat is disabled. |

Select **Find available integrations** in the editor's Integrations section to review detected supplies and/or Predbat instances. Ambiguous Octopus meters require an explicit selection; import and export are matched independently. No additional supplier API is contacted by this card. A single Predbat prefix can be reviewed; multiple instances require manual selection. Predbat is read-only and never changes charge schedules.

Supplementary SolaX Modbus discovery uses **Find additional equipment** in Integrations. The verified profile is SolaX Power X3-Hybrid-8kW, SolaX Modbus 2026.12.02. Review detected native PV strings, suitable phase pairs and available daily counters; confirm physical supply/correct meter signs. It will not guess across unrelated device/registry entries. Other inverter integrations can use generic manual mappings.

### Predbat override roles

| Role | Default entity |
|---|---|
| `cost_metric` | `predbat.best_metric` |
| `cost_import_rates` | `predbat.rates` |
| `cost_export_rates` | `predbat.rates_export` |
| `cost_plan` | `predbat.plan_html` |
| `battery_soc_forecast` | `predbat.soc_kw_best` |
| `solar_power_forecast` | `predbat.best_pv_energy` |
| `home_power_forecast` | `predbat.best_load_energy` |
| `grid_import` | `predbat.best_import_energy` |
| `grid_export` | `predbat.best_export_energy` |
| `home` | `predbat.load_energy_adjusted` |
| `battery_power` | `predbat.battery_power_best` |
| `planned_charge` | `predbat.best_charge_limit` |
| `planned_export` | `predbat.best_export_limit` |
| `solar_daily` | `sensor.predbat_pv_today` |
| `solar_hour_predbat` | `sensor.predbat_pv_forecast_h0` |
| `battery_capacity` | `sensor.predbat_soc_max_calculated` |
| `battery_reserve` | `predbat.soc_min_kwh` |
| `status` | `predbat.status` |
| `week_today` | `predbat.best_pv_energy` |
| `week_d1` | `sensor.predbat_pv_tomorrow` |
| `week_d2` | `sensor.predbat_pv_d2` |
| `week_d3` | `sensor.predbat_pv_d3` |
| `week_d4` | `sensor.predbat_pv_d4` |
| `week_d5` | `sensor.predbat_pv_d5` |
| `week_d6` | `sensor.predbat_pv_d6` |

Actual hourly solar is independent of Predbat: use `actual_entities.solar_hour`. Forecast role/entity compatibility depends on the installed Predbat version and attributes; missing data does not invent predictions. Predbat plans and historical/forecast cost estimates can differ from actual results.
