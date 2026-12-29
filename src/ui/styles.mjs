import { W } from "../core/constants.mjs";

function renderCardStyles(){return `<style>
:host{display:block;min-width:0;max-width:100%}ha-card{display:block;box-sizing:border-box;padding:18px;color:var(--primary-text-color);overflow:hidden}h2{margin:0;font-size:22px;font-weight:600}.muted{color:var(--secondary-text-color);font-size:11px}.top{display:flex;align-items:center;justify-content:space-between;gap:8px}.viewport{position:relative;overflow:hidden;touch-action:none;height:clamp(310px,75vw,600px);min-width:0;cursor:grab}.viewport:active{cursor:grabbing}.canvas{position:absolute;width:${W}px;height:${this._topologyLayout.height}px;transform-origin:0 0}.canvas svg{position:absolute;inset:0;overflow:visible;pointer-events:none}.mapcircle{position:absolute;width:100px;height:100px;box-sizing:border-box;border:1.8px solid var(--circle-quality,var(--divider-color));border-radius:50%;padding:8px 10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;background:var(--card-background-color,var(--primary-background-color));color:var(--primary-text-color);text-align:center;overflow:hidden;cursor:pointer;font:inherit}.mapcircle ha-icon{width:22px;height:22px;--mdc-icon-size:22px;color:var(--circle-quality,var(--primary-text-color));flex:none}.mapcircle[data-node=solar]>.solar-night-icon{display:none;position:static;inset:auto;width:22px;height:22px;color:var(--circle-quality,var(--primary-text-color));flex:none;pointer-events:none}.mapcircle[data-node=solar].solar-night-outline>ha-icon{display:none}.mapcircle[data-node=solar].solar-night-outline>.solar-night-icon{display:block}.mapcircle[data-node=home],.mapcircle[data-node=home] ha-icon{color:var(--energy-topology-home-color,#555555)}.mapcircle[data-node=home] .home-sources{color:var(--primary-text-color)}.mapcircle[data-node=battery]{gap:1px}.mapcircle[data-node=battery] small{font-size:8px}.pv-symbol{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:22px;flex:none;color:var(--circle-quality);font-size:13px;font-weight:500;line-height:22px}.mapcircle b{font-size:11px;font-weight:500;line-height:12px;width:100%}.mapcircle .power{font-size:13px;font-weight:600;line-height:14px;white-space:nowrap;font-variant-numeric:tabular-nums}.mapcircle small{font-size:9px;line-height:10px;white-space:nowrap;color:var(--secondary-text-color)}.mapcircle.selected{outline:2px solid var(--primary-color);outline-offset:2px}.mapcircle.circleoffline{opacity:.65}.edge-label{font:500 11px sans-serif;paint-order:stroke;stroke:var(--card-background-color,var(--primary-background-color,#fff));stroke-width:5;stroke-linejoin:round;text-anchor:middle}.footer{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.controls{display:flex;gap:4px;flex-wrap:wrap}button.control{display:inline-flex;align-items:center;justify-content:center;min-width:34px;height:34px;border:1px solid var(--divider-color);border-radius:7px;background:var(--card-background-color,var(--primary-background-color));color:var(--primary-text-color);cursor:pointer;padding:5px}button.control ha-icon{--mdc-icon-size:19px}.details{border-top:1px solid var(--divider-color);padding-top:10px;margin-top:10px;font-size:12px}.details .row{display:flex;justify-content:space-between;gap:8px;margin:6px 0;align-items:center}.details .row span{overflow-wrap:anywhere}.details button{font-size:12px}.notice{font-size:11px;color:var(--secondary-text-color);margin:4px 0 8px;min-height:14px}[hidden]{display:none!important}@media(prefers-reduced-motion:reduce){.particle{display:none}}
 .mapcircle[data-node=home]{width:200px;height:200px;border:0;padding:24px 30px;gap:1px;overflow:visible;isolation:isolate}.mapcircle[data-node=home] .home-rings{position:absolute;inset:0;width:200px;height:200px;z-index:-1;pointer-events:none}.home-rings circle{transition:stroke-dasharray .3s ease,stroke-dashoffset .3s ease}.mapcircle[data-node=home] ha-icon{--mdc-icon-size:22px;width:22px;height:22px}.mapcircle[data-node=home] b{font-size:13px;line-height:13px}.mapcircle[data-node=home] .power{font-size:21px;line-height:23px;max-width:120px;overflow:hidden;text-overflow:ellipsis}.mapcircle[data-node=home] small:empty{display:none}.home-sources{width:88px;border-top:1px solid var(--divider-color,#ddd);padding-top:3px;margin-top:2px;display:flex;flex-direction:column;gap:2px}.source-row{display:grid;grid-template-columns:7px 1fr auto;align-items:center;gap:3px;font-size:11px;line-height:12px;text-align:left;white-space:nowrap}.source-row i{width:6px;height:6px;border-radius:50%;background:var(--source)}.source-row strong{color:var(--source);font-variant-numeric:tabular-nums}.source-row.zero{opacity:.55}.mapcircle[data-node=home]:hover,.mapcircle[data-node=home]:focus-within{z-index:3}@media(prefers-reduced-motion:reduce){.home-rings circle{transition:none}}
 .view-toggle{display:flex;gap:2px;border:1px solid var(--divider-color);border-radius:8px;padding:2px}.view-toggle button{font:inherit;font-size:12px;border:0;border-radius:5px;padding:6px 10px;color:var(--primary-text-color);background:transparent;cursor:pointer}.view-toggle button[aria-pressed=true]{background:var(--primary-color);color:var(--text-primary-color,#fff)}.top{flex-wrap:wrap}.today .mapcircle:not([data-node=home]) .power{font-size:11px;line-height:12px}.today .mapcircle[data-node=grid] small,.today .mapcircle[data-node=battery] small{font-size:10px;line-height:12px;font-weight:600;color:var(--daily-secondary)}.today .mapcircle[data-node=home] .power{font-size:18px}.today .mapcircle[data-node=grid] .power,.today .mapcircle[data-node=battery] .power{color:var(--daily-primary)}.today .mapcircle[data-node=grid],.today .mapcircle[data-node=battery]{gap:2px}.today .mapcircle[data-node=grid] ha-icon,.today .mapcircle[data-node=battery] ha-icon{--mdc-icon-size:18px;width:18px;height:18px}
.footer{justify-content:flex-end}.top{flex-wrap:nowrap}.top h2{min-width:0;font-size:20px}.view-toggle{flex-shrink:0}.mapcircle{transition:border-color .25s}.mapcircle .power{color:var(--reading-color,var(--primary-text-color))}.mapcircle[data-node=battery],.mapcircle[data-node^=load_],.today .mapcircle[data-node=grid]{border:0;isolation:isolate;overflow:visible}.canvas .node-gauge{width:100px;height:100px;position:absolute;inset:auto;left:50%;top:50%;transform:translate(-50%,-50%);z-index:-1;pointer-events:none;overflow:visible}.mapcircle[data-node=grid] .node-gauge{display:none}.today .mapcircle[data-node=grid] .node-gauge{display:block}.node-gauge circle{transition:stroke .25s,stroke-dasharray .25s}.mapcircle[data-node=home]{padding:17px 30px}.home-sources{gap:3px}.source-row{line-height:13px}.mapcircle[data-node=battery] small{font-size:10px;line-height:11px}.mapcircle small:empty{display:none}.today .mapcircle[data-node=grid] small,.today .mapcircle[data-node=battery] small{color:var(--daily-secondary)}.edge{transition:stroke .25s,stroke-width .25s}.mapcircle.selected{outline:2px solid var(--primary-color)}@media(prefers-reduced-motion:reduce){.edge,.node-gauge circle,.mapcircle{transition:none}}
.today .mapcircle[data-node=battery],.today .mapcircle[data-node=grid]{gap:2px;padding:6px}.today .mapcircle[data-node=battery] ha-icon,.today .mapcircle[data-node=grid] ha-icon{width:22px;height:22px;--mdc-icon-size:22px}.today .mapcircle[data-node=battery] b,.today .mapcircle[data-node=grid] b{line-height:11px}.today .mapcircle[data-node=battery] small,.today .mapcircle[data-node=grid] small,.today .mapcircle[data-node=battery] .power,.today .mapcircle[data-node=grid] .power{font-size:13px;line-height:14px}.today .mapcircle .power,.today .mapcircle[data-node=grid] small,.today .mapcircle[data-node=battery] small{flex:none;max-width:none;overflow:visible;text-overflow:clip}.today .mapcircle[data-node=home] .power{max-width:120px}
/* Portrait panel: controls are outside the transformed canvas. */
ha-card{padding:4px 4px max(8px,env(safe-area-inset-bottom));overflow:visible;position:relative}.top{position:sticky;top:0;z-index:10;justify-content:space-between;pointer-events:none;padding:3px max(4px,env(safe-area-inset-right)) 3px 4px}.view-toggle{pointer-events:auto;background:var(--card-background-color,var(--primary-background-color,#fff))}.view-toggle button{min-height:44px;min-width:54px;padding:6px 12px}.viewport{touch-action:pan-y;cursor:default;height:660px;overflow:hidden}.viewport:active{cursor:default}.canvas{will-change:transform}.footer{display:none}.notice{padding:0 6px;min-height:0}.notice:empty{display:none}.details{position:absolute;z-index:12;box-sizing:border-box;width:min(320px,calc(100% - 16px));max-height:260px;overflow:auto;margin:0;padding:10px;background:var(--card-background-color,var(--primary-background-color,#fff));border:1px solid var(--divider-color,#ddd);border-radius:9px;box-shadow:0 4px 16px #0003}.details .control{min-height:44px}.mapcircle:focus-visible,.view-toggle button:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}.viewport .canvas{touch-action:pan-y}.paused .particle{visibility:hidden}
/* Network Map navigation: sticky footer reserves its own space on mobile. */
.top{justify-content:flex-end}
/* v0.3.4: centre the visible stack; activity and percentage rings have distinct weights. */
.mapcircle[data-node=grid],.mapcircle[data-node=solar],.mapcircle[data-node=battery]{padding:0;gap:4px}.today .mapcircle[data-node=grid],.today .mapcircle[data-node=battery]{padding:0;gap:3px}.mapcircle[data-node=home]{padding:0;gap:4px}.mapcircle[data-node=home] .home-sources{margin-top:2px}.mapcircle ha-icon,.mapcircle .power,.mapcircle small,.mapcircle b,.home-sources{flex-shrink:0}.mapcircle[data-node=home] small{display:none}
/* Common typography in both views; only exceptionally long values shrink. */
.mapcircle .power,.mapcircle small{font-variant-numeric:tabular-nums;text-align:center}
.mapcircle:not([data-node=home]) .power,.today .mapcircle:not([data-node=home]) .power,.today .mapcircle[data-node=grid] small,.today .mapcircle[data-node=battery] small{font-size:13px;line-height:14px}.mapcircle[data-node=home] .power,.today .mapcircle[data-node=home] .power{font-size:21px;line-height:23px}.mapcircle small,.mapcircle[data-node=battery] small{font-size:10px;line-height:11px}
.fcbar{height:9px;border-radius:4px;overflow:hidden;background:var(--divider-color,#ddd)}.fcbar i{display:block;height:100%;border-radius:4px}.fcsection{margin:10px 0;padding-bottom:9px;border-bottom:1px solid var(--divider-color,#ddd)}.fcweek{display:flex;align-items:flex-end;height:90px;gap:5px;margin-top:8px}.fcweek>div{flex:1;min-width:0;display:flex;align-items:center;justify-content:flex-end;flex-direction:column;font-size:10px}.fcweek i{display:block;width:65%;background:var(--energy-solar-color,#ff9800);border-radius:2px}
.details{position:static;box-sizing:border-box;width:auto;max-height:none;overflow:visible;margin:12px 8px 8px;padding:16px 4px 8px;border:0;border-top:1px solid var(--divider-color,#ddd);border-radius:0;box-shadow:none;font-size:14px}.details .row{margin:9px 0;gap:12px}.details .row>strong{font-size:17px}.details .muted{font-size:12px;line-height:1.5}.details .control{min-height:36px}.fcbar{height:12px}.fcsection{margin:16px 0;padding-bottom:16px}.fcends{display:flex;justify-content:space-between;gap:10px;margin-top:8px}.fcends>div:last-child{text-align:right}.fcends small{display:block;color:var(--secondary-text-color);font-size:12px}.fcweek{height:145px;gap:8px}.fcweek>div{font-size:12px}.fcmix{display:flex;height:12px;border-radius:4px;overflow:hidden;background:var(--divider-color,#ddd)}
.viewport,.viewport .canvas{touch-action:auto;cursor:default}.mapcircle.selected{outline:1px dashed var(--secondary-text-color,#888);outline-offset:3px}.details{margin:6px 8px 8px;padding:10px 4px 8px}.details .row{margin:7px 0}.fcsection{margin:12px 0;padding-bottom:12px}.fcbar,.fcmix{height:12px}.fcgood{color:var(--success-color,#27843b)}.fcbad{color:var(--error-color,#c62828)}.fctotal b{font-size:18px}.fcweek{height:auto;margin:8px 0 0;display:block}.fcweek svg{display:block;width:100%;height:auto}.fclegend{display:flex;flex-wrap:wrap;gap:10px;font-size:11px;color:var(--secondary-text-color)}.fclegend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:4px}.fcschedule{display:flex;align-items:center;gap:10px;margin:12px 0}.fcschedule ha-icon{flex:none}.fcschedule div{flex:1}.fcschedule small{display:block;color:var(--secondary-text-color)}
/* Shared summary bar and capacity/mix key */
.fcbar,.fcmix{display:flex;gap:2px;height:14px;border-radius:4px;overflow:hidden;background:var(--card-background-color,var(--primary-background-color,#fff))}.fcbar i,.fcmix i{display:block;height:100%;border-radius:0;min-width:1px}.fcmix i:first-child,.fcbar i:first-child{border-radius:4px 0 0 4px}.fcmix i:last-child,.fcbar i:last-child{border-radius:0 4px 4px 0}.fcmix i:only-child,.fcbar i:only-child{border-radius:4px}.fcsegments{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin:8px 0 12px;text-align:center}.fcsegments>div{min-width:0;display:flex;flex-direction:column;align-items:center;gap:4px}.fcsegments small{display:flex;align-items:center;gap:4px;color:var(--secondary-text-color);font-size:12px}.fcsegments i{display:inline-block;width:9px;height:9px;flex:none;border-radius:2px}.fcsegments b{font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap}.fcweek{width:100%;max-width:405px;margin:8px auto 0}.fcweek svg{width:100%;height:auto;max-height:220px}.fctotal.available b{font-size:22px}.details .summary-heading{display:flex;align-items:center;gap:8px;font-size:17px;font-weight:600}.summary-heading ha-icon{--mdc-icon-size:22px;flex:none}.battery-heading-soc{font-size:17px;font-variant-numeric:tabular-nums;white-space:nowrap}.battery-heading-soc[hidden]{display:none}.battery-heading-status{margin-left:auto;min-width:0;overflow-wrap:anywhere}.battery-heading-status[hidden]{display:none}.battery-heading{flex:none}.detail-heading:has(.battery-heading-status:not([hidden])){gap:6px}.battery-daily-summary:not(:last-child){border-bottom:1px solid var(--divider-color,#ddd);padding-bottom:12px}.battery-daily-summary{margin:10px 0 12px}.battery-daily-summary small{font-size:12px;color:var(--secondary-text-color)}.battery-daily-summary b{font-size:16px}.details [data-close]{border-color:transparent;background:transparent;color:var(--secondary-text-color);flex:none}.viewport:active{cursor:default}.fcbar:empty,.fcmix:empty{background:var(--energy-topology-track-color,color-mix(in srgb, var(--primary-text-color,#000) 10%, var(--card-background-color,var(--primary-background-color,#fff))))}

.mapcircle[data-node^=grid_] ha-icon:not(.grid-arrow){transform:translateX(-7px)}.mapcircle .grid-arrow{position:absolute;top:19px;left:56px;width:14px;height:14px;--mdc-icon-size:14px}.mapcircle[data-node^=grid_] .node-gauge,.mapcircle[data-node=solar] .node-gauge{display:none}.today .mapcircle:not([data-node=home]) .power{font-size:13px;line-height:14px}.mapcircle[data-node^=grid_] .power{font-size:13px}
.grid-symbol{display:flex;align-items:center;justify-content:center;gap:0;flex:none;height:22px}.mapcircle[data-node^=grid_] .grid-symbol ha-icon:not(.grid-arrow){transform:none}.mapcircle[data-node^=grid_] .grid-symbol .grid-arrow{position:static;width:14px;height:14px;--mdc-icon-size:14px}


/* Shared equipment nodes. */

.mapcircle[data-node=grid_import],.mapcircle[data-node=battery]{z-index:2;padding:0;gap:3px;background:var(--card-background-color,var(--primary-background-color,#fff));}
.mapcircle[data-node=grid_import] ha-icon{transform:none!important;color:var(--circle-quality)!important;}







.today .mapcircle[data-node=battery],.today .mapcircle[data-node=grid_import]{border:0;isolation:isolate;overflow:visible;}
.today .mapcircle[data-node=battery] .node-gauge,.today .mapcircle[data-node=grid_import] .node-gauge{display:block;}
.today .mapcircle[data-node=battery] ha-icon{width:22px;height:22px;--mdc-icon-size:22px;}
.today .mapcircle[data-node=battery] .power,.today .mapcircle[data-node=grid_import] .power{color:var(--reading-color);}
.today .mapcircle[data-node=battery] small,.today .mapcircle[data-node=grid_import] small{color:var(--daily-secondary);font-size:13px;font-weight:600;line-height:14px;}
.today .mapcircle[data-node=battery] small:empty{display:none;}
.mapcircle:not(button){cursor:default}.fcsource-pct{font-size:12px;color:var(--secondary-text-color)}


.top{position:static;justify-content:flex-start;pointer-events:auto;padding:8px 8px 10px;z-index:auto}.view-toggle{border:0;background:var(--secondary-background-color,#eee);padding:2px;gap:2px}.view-toggle button{min-height:36px;min-width:54px}.costs{max-width:720px;margin:auto;padding:0 10px 12px;box-sizing:border-box;font-size:13px}.costs section{padding:12px 0;border-bottom:1px solid var(--divider-color,#ddd)}.costs section:last-child{border:0}.costs h3{font-size:15px;font-weight:600;margin:0 0 12px}.cost-grid{display:grid;gap:8px;margin:8px 0;grid-template-columns:repeat(2,minmax(0,1fr));text-align:center}.cost-grid.three{grid-template-columns:repeat(3,minmax(0,1fr))}.cost-grid.one{grid-template-columns:1fr}.cost-grid>div{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}.cost-grid b{font-size:clamp(15px,4vw,21px);font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}.cost-grid.hero b{font-size:clamp(23px,6vw,31px)}.costs small,.cost-note{font-size:11px;color:var(--secondary-text-color,#666);line-height:1.4}.cost-note{text-align:center;margin:5px 0 10px}.cost-day{display:flex;max-width:250px;margin:12px auto 4px;gap:2px;padding:2px;border-radius:8px;background:var(--secondary-background-color,#eee)}.cost-day button{flex:1;min-height:32px;border:0;border-radius:6px;background:transparent;color:inherit;font:inherit;cursor:pointer}.cost-day button[aria-pressed=true]{background:var(--card-background-color,#fff);font-weight:600}.power-detail{margin:8px 0 12px;padding-bottom:10px;border-bottom:1px solid var(--divider-color,#ddd)}.power-inspect{min-height:64px}.power-detail .cost-grid{text-align:center}.cost-chart{display:block;width:100%;height:auto;touch-action:pan-y;outline-offset:2px;cursor:crosshair}.cost-chart text{font-size:10px}.cost-chart text:not([fill]){fill:currentColor}.cost-date-range{text-align:left;margin:-8px 0 10px}.cost-inspect{border-top:1px solid var(--divider-color,#ddd);padding-top:8px;min-height:75px}.cost-inspect-title{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px}.cost-inspect .cost-grid b{font-size:14px}.costs button:focus-visible,.cost-chart:focus-visible{outline:2px solid var(--primary-color)}.details{width:100%;max-width:720px;margin:6px auto 8px;padding:10px 10px 8px}.fcweek{max-width:none;width:100%}.fcweek svg{max-height:none}.power-detail .cost-grid b{font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}.power-detail .cost-grid>div{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}.power-detail small{font-size:11px;color:var(--secondary-text-color,#666)}.cost-chart{-webkit-tap-highlight-color:transparent}.cost-chart[data-pointer-focus]:focus,.cost-chart[data-pointer-focus]:focus-visible{outline:none}
.mapcircle[data-node=battery] .predbat-badge{position:absolute;left:calc(50% + 41.72px);top:calc(50% + 41.72px);transform:translate(-50%,-50%);width:22px;height:22px;border-radius:50%;display:grid;place-items:center;box-shadow:0 0 0 1.5px var(--card-background-color,#fff);z-index:4;pointer-events:none}.mapcircle[data-node=battery].soc-unavailable .predbat-badge{left:calc(50% + 38.5px);top:calc(50% + 38.5px)}.mapcircle[data-node=battery] .predbat-badge ha-icon{width:15px;height:15px;--mdc-icon-size:15px;color:white!important;display:block;line-height:0;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);margin:0;padding:0}.predbat-badge[hidden],.today .predbat-badge{display:none!important}.fcfuture{margin:4px 0 10px 32px;font-size:12px;color:var(--secondary-text-color)}.fcfuture .row{margin:4px 0}
.fcmetrics b{font-size:14px;white-space:normal;overflow-wrap:anywhere}.fcmetrics small,.fc-capacity-labels small{font-size:11px;color:var(--secondary-text-color,#666);line-height:1.3}.fc-capacity-labels{display:flex;justify-content:space-between;gap:8px;margin:4px 0}.schedule-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.schedule-range{margin:0;max-width:112px}.schedule-range button{min-width:44px}.schedule-inspect{min-height:46px;padding-top:3px;container-type:inline-size;container-name:schedule-inspector}.schedule-inspect .schedule-inspect-grid{grid-template-columns:repeat(4,minmax(0,1fr))}@container schedule-inspector (max-width:420px){.schedule-inspect .schedule-inspect-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}.schedule-chart text{font-size:10px;font-weight:400}.schedule-chart .schedule-day{fill:var(--secondary-text-color,#666)}.schedule-action-charge{color:#df6498}.schedule-action-export{color:#9264bf}.schedule-timeline{margin:6px 0}.schedule-chart{touch-action:pan-y}.schedule-countdown{white-space:nowrap;text-align:right}.schedule-countdown-prefix{font-weight:400;color:var(--secondary-text-color,#666)}
.fc-status{display:inline-flex;align-items:center;gap:6px}.fc-status-icon{position:relative;display:inline-block;width:22px;height:22px;flex:none;border-radius:50%}.fc-status-icon ha-icon{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;width:15px;height:15px;--mdc-icon-size:15px;line-height:0;color:white}

.details[hidden]{display:none!important}.details:not([hidden]){position:static;box-sizing:border-box;width:auto;max-width:720px;margin:0 auto;padding:0 10px 12px;overflow:visible;color:var(--primary-text-color);border:0;background:transparent}.details>.detail-heading{margin:0;padding:6px 0;border-bottom:1px solid var(--divider-color,#ddd)}.detail-heading [data-close]{min-width:40px;min-height:40px}.fc-status-icon{display:grid;place-items:center}.fc-status-icon ha-icon{position:static;transform:none;display:flex;align-items:center;justify-content:center;line-height:1;margin:0;padding:0;--mdc-icon-size:15px}.power-inspect{min-height:110px}.power-inspect.actual-only{min-height:0}.power-inspect .forecast-comparison{font-size:11px;color:var(--secondary-text-color);line-height:1.4;white-space:normal}.power-inspect .cost-grid>div{min-width:0}
.details > .fcsection:last-child,.details > .fcsection:has(+ .muted:last-child){border-bottom:0;padding-bottom:0}.details > .fcsection:last-child{margin-bottom:0}
@media(min-width:768px){.details:not([hidden]){border:1px solid var(--divider-color,#ddd);border-radius:8px;padding:0 10px 12px}}
[hidden]{display:none!important}.grid-only .source-row:not([data-source="1"]){display:none}.total-solar .source-row[data-source="2"],.battery-only .source-row[data-source="0"]{display:none}.battery-only .fcsegments{grid-template-columns:repeat(2,minmax(0,1fr))}.total-solar .fcsegments{grid-template-columns:repeat(2,minmax(0,1fr))}.grid-only .fcsegments{grid-template-columns:1fr}.grid-only .mapcircle[data-node=grid_import] small:empty{display:none}

/* r4: Cost-panel typography and section rhythm, scoped to Battery. */
.cost-chart .time-axis-label{font-size:9px;font-weight:400;fill:var(--secondary-text-color,#666)}.tariff-direction{font-size:13px;font-weight:600;margin:12px 0 2px}.tariff-direction.chart-separator{border-top:1px solid var(--divider-color,#ddd);padding-top:10px;margin-top:6px}
.details[data-detail="battery"] .battery-heading-soc{font-weight:500}
.details[data-detail="battery"] .battery-heading-status{font-size:14px;font-weight:500}
.details[data-detail="battery"] .power-inspect{padding-top:8px;padding-bottom:0}
.details[data-detail="battery"] .battery-daily-summary{margin:0 0 16px;padding-top:0}
.details[data-detail="battery"] .battery-daily-summary b{font-size:16px;font-weight:600}
.details[data-detail="battery"] .fctotal.available b{font-size:20px;font-weight:600}
.details[data-detail="battery"] .fcsegments{grid-template-columns:repeat(3,minmax(0,1fr))}
.details[data-detail="battery"] .fcsegments b,.details[data-detail="battery"] .fcmetrics b{font-size:14px;font-weight:500}
.details[data-detail="battery"] .fcsection{border-top:1px solid var(--divider-color,#ddd);padding-top:14px;margin-top:16px}
.details[data-detail="battery"] .schedule-head strong{font-size:14px;font-weight:600}
.details[data-detail="battery"] .schedule-label{font-size:12px;font-weight:400;color:var(--secondary-text-color,#666)}
.details[data-detail="battery"] .schedule-time{display:block;font-size:14px;font-weight:500;margin-top:3px}
.details[data-detail="battery"] .schedule-countdown b{font-size:13px;font-weight:600}
.details[data-detail="battery"] .fcschedule{margin:14px 0;gap:8px}
.mapcircle.phase-unconfigured{opacity:.48}.phase-unconfigured small{display:none}

/* v0.9a REVIEW ONLY: presentation proposal scoped to the three older panels.
   Existing Battery, Costs, topology and chart geometry remain unchanged. */
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) {
  font-size:14px;
}
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) > .fcsection{
  margin:0;padding:14px 0;border-top:0;border-bottom:1px solid var(--divider-color,#ddd);
}
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) > .fcsection:last-child,
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) > .fcsection:has(+ .muted:last-child){
  border-bottom:0;padding-bottom:4px;
}
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) .power-detail{margin-bottom:0}
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) .power-inspect{padding-top:8px;padding-bottom:0}
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) .fcsection>strong{
 display:block;font-size:14px;font-weight:600;line-height:1.4;color:var(--primary-text-color);margin:0 0 10px
}
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) .fctotal{margin:0 0 9px}
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) .fctotal span{font-size:14px;font-weight:400}
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) .fctotal b{font-size:20px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) :is(.fcsegments,.fcmetrics,.fcends) b{font-size:14px;font-weight:500;font-variant-numeric:tabular-nums}
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) :is(.fcends,.fcsegments,.fcmetrics) small{font-size:11px;line-height:1.4;color:var(--secondary-text-color)}
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) .fcmetrics{margin:12px 0 0}
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) .muted{font-size:11px;line-height:1.4}
.details:is([data-detail="grid"],[data-detail="grid_import"],[data-detail="grid_export"],[data-detail="solar"],[data-detail="home"]) > .muted:last-child{margin:7px 0 0}
.details .review-actual>.row{margin:0}
.details .review-actual>.row>b{font-size:16px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right}
.details .review-tone-import>.row>b{color:var(--energy-grid-consumption-color,#488fc2)}
.details .review-tone-export>.row>b{color:var(--energy-grid-return-color,#8359bb)}
.details .review-tone-solar>.row>b{color:var(--energy-solar-color,#ff9800)}
.details .review-tone-home>.row>b{color:var(--energy-topology-home-color,#555)}


/* v0.9b approved r6 Costs presentation start */
.costs .cost-negative-credit{margin:14px 0 0;text-align:center}
.credit-main{display:flex;flex-wrap:wrap;justify-content:center;align-items:baseline;gap:5px 9px}
.credit-main b{font-size:16px;font-weight:600;color:var(--negative-credit-color,#285b9e);font-variant-numeric:tabular-nums}
.cost-negative-credit .cost-note{margin:4px 0 0}.cost-negative-credit strong{font-weight:600;color:var(--primary-text-color)}
/* r4: components -> net, with a separator that follows the card's available width. */
.costs-today-grouped{container-name:cost-grouped;container-type:inline-size}
.costs-today-grouped .daily-groups{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;align-items:stretch}
.costs-today-grouped .daily-components,.costs-today-grouped .daily-net{min-width:0}
.costs-today-grouped .daily-groups .cost-grid{margin:0 0 6px;align-items:start}
.costs-today-grouped .daily-groups .cost-grid b{white-space:normal;overflow-wrap:anywhere;text-align:center}
.costs-today-grouped .daily-net .cost-note{margin:8px 0 0}
.costs-today-grouped .daily-components .cost-negative-credit{margin:10px 0 0}
.costs-today-grouped .daily-groups.has-pair>.daily-net{border-top:1px solid var(--divider-color,#ddd);padding-top:12px}
@container cost-grouped (min-width:560px){
 .costs-today-grouped .daily-groups.has-pair{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0}
 .costs-today-grouped .daily-groups.has-pair>.daily-components{padding-right:14px}
 .costs-today-grouped .daily-groups.has-pair>.daily-net{border-top:0;border-left:1px solid var(--divider-color,#ddd);padding-top:0;padding-left:14px}
}
/* r5: breathing room for the components; distinguish net figures by hierarchy, not a new colour. */
.costs-today-hierarchy .daily-groups{gap:14px}
.costs-today-hierarchy .daily-components{padding:5px 6px 4px}
.costs-today-hierarchy .daily-components .cost-grid{margin:0 0 12px;gap:16px}
.costs-today-hierarchy .daily-components .cost-grid>div{gap:6px}
.costs-today-hierarchy .daily-components .cost-negative-credit{margin:12px 0 0}
.costs-today-hierarchy .daily-net{padding-top:5px}
.costs-today-hierarchy .daily-net .cost-grid>div{gap:5px}
.costs-today-hierarchy .daily-net .cost-grid.hero b{display:flex;justify-content:center;align-items:center;min-height:1.3em;line-height:1.3}
.costs-today-hierarchy .daily-net .cost-grid.emphasize-actual>div:nth-child(2)>b,
.costs-today-hierarchy .daily-net .cost-grid.emphasize-expected>div:first-child>b{font-size:clamp(19px,4vw,23px);min-height:clamp(30px,7.8vw,40.3px)}
@container cost-grouped (min-width:560px){
 .costs-today-hierarchy .daily-groups.has-pair{gap:0}
 .costs-today-hierarchy .daily-groups.has-pair>.daily-components{padding:5px 20px 4px 8px}
 .costs-today-hierarchy .daily-groups.has-pair>.daily-net{padding:5px 7px 4px 20px}
}
/* r6: restore the original panel's relaxed vertical rhythm. Use the theme's
   secondary neutral tone, subtly blended towards primary, on the smaller forecast. */
.costs section.costs-today-spacious{padding:18px 0 21px}
.costs-today-spacious h3{margin-bottom:20px}
.costs-today-spacious .daily-groups{gap:18px}
.costs-today-spacious .daily-components{padding:8px 8px 7px}
.costs-today-spacious .daily-components .cost-grid{margin:0 0 15px;gap:18px}
.costs-today-spacious .daily-components .cost-grid>div{gap:8px}
.costs-today-spacious .daily-components .cost-negative-credit{margin:15px 0 0}
.costs-today-spacious .daily-components .cost-negative-credit .cost-note{margin:7px 0 0}
.costs-today-spacious .daily-net .cost-grid>div{gap:8px}
.costs-today-spacious .daily-net .cost-note{margin:14px 0 0}
.costs-today-spacious .daily-groups.has-pair>.daily-net{padding:17px 8px 7px}
.costs-today-spacious .daily-net .cost-grid.emphasize-actual>div:nth-child(2){
 color:var(--secondary-text-color,#626262);
 color:color-mix(in srgb,var(--primary-text-color,#171717) 25%,var(--secondary-text-color,#626262));
}
@container cost-grouped (min-width:560px){
 .costs-today-spacious .daily-groups.has-pair{gap:0}
 .costs-today-spacious .daily-groups.has-pair>.daily-components{padding:8px 23px 7px 10px}
 .costs-today-spacious .daily-groups.has-pair>.daily-net{padding:8px 10px 7px 23px}
}
/* v0.9b approved r6 Costs presentation end */
/* v0.9d-r1 chart interaction start */
.cost-chart,.schedule-chart{touch-action:pan-y pinch-zoom}
.chart-inspector-shell{position:relative;min-width:0}
.chart-stepper{display:flex;gap:2px;position:absolute;top:2px;right:0;align-items:center;z-index:1}
.chart-stepper button{box-sizing:border-box;min-width:40px;min-height:36px;border:0;border-radius:5px;background:transparent;color:var(--secondary-text-color,#666);font-weight:400;font-family:inherit;font-size:25px;line-height:1;cursor:pointer;padding:0;display:grid;place-items:center}
.chart-stepper button:hover:not([aria-disabled=true]){background:var(--secondary-background-color,#eee);color:var(--primary-text-color)}
.chart-stepper button:focus-visible{outline:2px solid var(--primary-color);outline-offset:1px}
.chart-stepper button[aria-disabled=true]{opacity:.38;cursor:default}
.chart-inspector-shell .cost-inspect-title{padding-right:86px;min-height:28px;overflow-wrap:anywhere}
.chart-inspector-shell .cost-inspect-title>*{min-width:0}
.chart-inspector-schedule .schedule-inspect{padding-right:86px}
@media (pointer:coarse){.chart-stepper button{min-width:44px;min-height:44px}.chart-inspector-shell .cost-inspect-title{padding-right:94px;min-height:36px}.chart-inspector-schedule .schedule-inspect{padding-right:94px;min-height:44px}}
/* v0.9d-r1 chart interaction end */
/* v0.9d-r2 chart readability start */
.chart-selection-status{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
.chart-inspector-shell .cost-inspect-title{flex-wrap:wrap;column-gap:8px;row-gap:3px}
.chart-inspector-shell .cost-inspect-title b,.chart-inspector-shell .cost-inspect-title small{overflow-wrap:anywhere}
.cost-inspect .cost-grid b{white-space:normal;overflow-wrap:anywhere}
.costs .cost-grid:not(.hero) b{white-space:normal;overflow-wrap:anywhere}
/* v0.9d-r2 chart readability end */
</style>`;}

export { renderCardStyles };
