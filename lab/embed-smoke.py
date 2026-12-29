"""Exercise the embedded adapter with a fake provider, not the hosted HA frontend."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import html, shutil
root=Path(__file__).resolve().parent
source=(root/'test-lab.html').read_text()
needle=html.escape("import('https://demo.home-assistant.io/embed.js')",quote=True)
stub="""Promise.resolve().then(()=>{customElements.define('ha-embed-provider',class extends HTMLElement{});customElements.define('ha-embed-card',class extends HTMLElement{connectedCallback(){this.style.height='calc(100vh - 74px)';this.style.overflow='auto';setTimeout(()=>{if(!this.isConnected)return;const config=JSON.parse(this.querySelector('script').textContent),c=document.createElement(config.type.slice(7));c.setConfig(config);c.layout={};this.append(c);const h={states:{},config:{time_zone:'America/New_York',currency:'USD'},themes:{darkMode:false},callApi:()=>Promise.reject(Error('Wrong backend')),callWS:()=>Promise.reject(Error('Wrong backend'))};c.hass=h;c.hass={...h};},100);}});})"""
assert needle in source
source=source.replace(needle,html.escape(stub,quote=True))
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1600,'height':1000},timezone_id='UTC');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(source);status=page.locator('#status');expect(status).to_contain_text('Ready');page.locator('#engine').select_option('official');expect(status).to_contain_text('deterministic fixture adapter',timeout=15000)
 card=page.frame_locator('#frame').locator('lab-energy-topology-card');expect(card.locator('[data-node=home]')).to_be_visible()
 assert card.evaluate('e=>e.h.config.time_zone')=='UTC'
 expect(page.locator('#frame')).not_to_have_css('height','360px')
 for node in ['grid_import','solar','battery','home']:
  card.locator('[data-node='+node+']').click();expect(card.locator('.power-chart')).to_be_visible();page.wait_for_timeout(450)
  if node=='home': assert card.evaluate("e=>e.benchmark('home_power_forecast',e.gridPlanDay+86400000)>0")
  card.locator('[data-close]').click()
 card.locator('[data-view=costs]').click();page.wait_for_timeout(500);expect(card.locator('.costs')).to_be_visible();expect(page.locator('#log')).to_contain_text('recorder/statistics_during_period');expect(page.locator('#log')).to_contain_text('history/period/')
 page.locator('#scenario').select_option('eastwest');expect(status).to_contain_text('deterministic fixture adapter');expect(page.locator('#time')).to_have_value('09:30')
 assert card.evaluate("e=>+e.h.states['sensor.demo_pv1'].state > +e.h.states['sensor.demo_pv2'].state")
 page.locator('#time').fill('16:30');page.locator('#time').dispatch_event('change');expect(status).to_contain_text('deterministic fixture adapter')
 assert card.evaluate("e=>+e.h.states['sensor.demo_pv2'].state > +e.h.states['sensor.demo_pv1'].state")
 card.locator('[data-node=solar]').click();expect(card.locator('.power-chart')).to_be_visible();page.wait_for_timeout(400);card.locator('[data-close]').click()
 print('PASS: East–West scenario and solar chart in simulated embed.')
 page.locator('#recorder').uncheck();expect(status).to_contain_text('deterministic fixture adapter');card.locator('[data-node=home]').click();page.wait_for_timeout(500);assert card.evaluate("e=>!(e.benchmark('home_power_forecast',e.gridPlanDay+86400000)>0)")
 page.locator('#preset').select_option('minimal');expect(status).to_contain_text('deterministic fixture adapter');expect(card.locator('[data-node]')).to_have_count(2);expect(card.locator('[data-view=costs]')).not_to_be_visible();card.locator('[data-view=today]').click();expect(card.locator('[data-node=home] .power')).to_contain_text('kWh');card.locator('[data-node=home]').click();expect(card.locator('.details')).to_contain_text('Consumption today');expect(card.locator('.details')).to_contain_text('≈');card.locator('[data-close]').click();print('PASS: Grid-only preset and historical totals in simulated embed.')
 page.locator('#preset').select_option('total');expect(status).to_contain_text('deterministic fixture adapter');expect(card.locator('[data-node]')).to_have_count(3);expect(page.locator('#frame')).not_to_have_css('height','360px');card.locator('[data-view=today]').click();expect(card.locator('[data-node=solar] .power')).to_contain_text('≈');card.locator('[data-node=solar]').click();expect(card.locator('.details')).to_contain_text('Generation today');expect(card.locator('.power-chart')).to_be_visible();card.locator('[data-close]').click();print('PASS: total-solar preset and historical generation in simulated embed.')
 for count,preset in enumerate(['solar','twopv','threepv'],1):
  page.locator('#preset').select_option(preset);expect(status).to_contain_text('deterministic fixture adapter');expect(card.locator('[data-node]')).to_have_count((count if count>1 else 0)+3);expect(card.locator('[data-node=solar] .power')).to_have_text('1.48 kW');assert card.evaluate('e=>e._topologyLayout.nodes.solar[0]===180');card.locator('[data-view=today]').click();expect(card.locator(f'[data-node={"pv"+str(count) if count>1 else "solar"}] .power')).to_contain_text('kWh')
 print('PASS: one, two and three PV presets in simulated embed.')
 for preset,count in [('batteryonly',3),('totalbattery',4),('onebattery',4),('storage',6),('threebattery',7)]:
  page.locator('#preset').select_option(preset);expect(status).to_contain_text('deterministic fixture adapter');expect(card.locator('[data-node]')).to_have_count(count);expect(card.locator('[data-node=battery] .power')).to_have_text('↓ 320 W');page.locator('#soc').uncheck();expect(status).to_contain_text('deterministic fixture adapter');card.locator('[data-node=battery]').click();expect(card.locator('.power-chart')).to_be_visible();assert 'SOC' not in card.locator('.power-inspect').inner_text();card.locator('[data-close]').click()
 print('PASS: all five reduced battery presets and optional SOC in simulated embed.')
 page.locator('#preset').select_option('full');expect(status).to_contain_text('deterministic fixture adapter');expect(card.locator('[data-node]')).to_have_count(9)
 for preset,count in [('split',2),('threephase',3),('partialphase',3),('aggregatephase',0)]:
  page.locator('#preset').select_option(preset);expect(status).to_contain_text('deterministic fixture adapter');expect(card.locator('[data-node^=load_]')).to_have_count(count);expect(card.locator('[data-node=home]')).to_be_visible()
  if preset=='partialphase':expect(card.locator('[data-node=load_l2] .power')).to_have_text('N/A')
  if count:
   card.locator('[data-view=today]').click();expect(card.locator('[data-node=load_l1] .power')).to_contain_text('kWh')
 print('PASS: split, three, partial and aggregate-phase configurations in simulated embed.')
 page.locator('#engine').select_option('local');expect(status).to_contain_text('Ready');assert not errors,errors
 print('PASS: simulated official provider, repeated hass assignment, UTC fixture, four charts, Home midnight baseline, REST/WS diagnostics, Recorder disabled, switch back to local.')
 b.close()
