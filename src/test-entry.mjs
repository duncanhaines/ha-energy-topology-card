import {chartInspector,captureChartFocus,restoreChartFocus,bindChartInteraction} from "./charts/interaction.mjs";
import {integrationSuggestions,integrationFingerprint,applyIntegrationSuggestion} from './discovery/integrations.mjs';
import {readSupplementary,supplementaryProposal,applySupplementary} from './discovery/supplementary.mjs';
import { resolveSetup,filterDashboard,mergeDashboardConfig,setupMode } from './discovery/overrides.mjs';
import { editField,switchMode,toggleExcluded,mappingRows } from './editor/model.mjs';
import {dashboardSources,dashboardMetadata,dashboardStatistic,dashboardValues,dashboardSnapshot,dashboardRefresh} from "./discovery/dashboard-data.mjs";
import {decodeSources,resolveEnergyDashboard,isTypeOnlyConfig} from "./discovery/energy-dashboard.mjs";
import { costChart, costGeometry } from "./charts/costs.mjs";
import { costTimeLabels, timeAxis, historyAxis, scheduleRangeLabel } from "./charts/time-axis.mjs";
import { capabilities, normalizeConfig } from "./core/config.mjs";
import { DEFAULT_PHASE_COLOURS, PHASES, PHASE_COLOURS, PHASE_COLOUR_SHADES, PHASE_NAMES, phaseColours } from "./core/constants.mjs";
import { costDelta } from "./core/series.mjs";
import { efmt, fmt, midnight } from "./core/time-format.mjs";
import { C } from "./core/visual-constants.mjs";
import { costCurrency, costRateFactor, moneyFactor, scaledCost } from "./costs/currency.mjs";
import { costActualDelta } from "./costs/model.mjs";
import { COST_COLOUR_STEPS, EXPORT_POSITIVE_COLOURS, costColor, costPresentation, exportCostColor, exportCostPresentation } from "./costs/presentation.mjs";
import { costComplete, costDayRows, costPeriod, costTimestamp, costWithin, normalizedRates } from "./costs/tariffs.mjs";
import { resolveDailyEnergy } from "./energy/daily.mjs";
import { counterTotals, historyTotals } from "./energy/history.mjs";
import { calculate, readings } from "./energy/live.mjs";
import { SOLAR_DAY_ICON, SOLAR_NIGHT_OUTLINE_PATH, paintSolarIcon, solarNightMarkup, solarPositionIcon } from "./topology/icons.mjs";
import { topologyLayout } from "./topology/layout.mjs";
import { motionMarkup, pvTrunkMarkup, pvTrunkParticle } from "./topology/markup.mjs";

// Test-only entry. Never imported by the production entry.
globalThis.testing={chartInspector,captureChartFocus,restoreChartFocus,bindChartInteraction,integrationSuggestions,integrationFingerprint,applyIntegrationSuggestion,readSupplementary,supplementaryProposal,applySupplementary,resolveSetup,filterDashboard,mergeDashboardConfig,setupMode,editField,switchMode,toggleExcluded,mappingRows,dashboardSources,dashboardMetadata,dashboardStatistic,dashboardValues,dashboardSnapshot,dashboardRefresh,decodeSources,resolveEnergyDashboard,isTypeOnlyConfig,capabilities,normalizeConfig,readings,calculate,historyTotals,counterTotals,midnight,timeAxis,historyAxis,scheduleRangeLabel,resolveDailyEnergy,topologyLayout,fmt,efmt,costCurrency,moneyFactor,costRateFactor,scaledCost,costColor,costPresentation,exportCostColor,exportCostPresentation,EXPORT_POSITIVE_COLOURS,COST_COLOUR_STEPS,normalizedRates,costWithin,costDayRows,costGeometry,costTimeLabels,costTimestamp,costComplete,costPeriod,costActualDelta,costDelta,costChart,PHASE_COLOURS,PHASE_COLOUR_SHADES,DEFAULT_PHASE_COLOURS,phaseColours,C,solarPositionIcon,paintSolarIcon,SOLAR_DAY_ICON,SOLAR_NIGHT_OUTLINE_PATH,solarNightMarkup,motionMarkup,pvTrunkMarkup,pvTrunkParticle,PHASE_NAMES,PHASES};
