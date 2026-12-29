# Configuration examples

These YAML files are complete card configurations, with fictional entity IDs. Replace mapped IDs with your own and use sign conventions and rates that match your installation. Optional integrations must already exist in HA.

- [Automatic](automatic.yaml): no manual mappings.
- [Automatic with options](automatic-with-options.yaml): existing Energy Dashboard plus two PV strings, UK Octopus and Predbat (optional).
- [Manual grid and home](manual-grid-home.yaml): minimum manual example.
- [Manual three-phase hybrid](manual-three-phase.yaml): complete direct phase loads replace the aggregate Home power sensor; two PV strings, battery and daily counters.
- [Calculated two-phase](calculated-two-phase.yaml): paired grid/inverter readings plus aggregate Home power; verify sensor scope and independent phase sign.
- [Fixed tariffs](fixed-tariffs.yaml): illustrative GBP fixed import/export rates; change to your own prices and HA currency.
- [Scheduled tariff](scheduled-tariff.yaml): illustrative EUR published import schedule; adapt the list fields and currency to your integration.

See [the configuration reference](../docs/configuration.md) for units, discovery rules and optional features.
