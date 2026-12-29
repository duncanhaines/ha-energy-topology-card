from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import shutil
root=Path(__file__).resolve().parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1500,'height':1100},timezone_id='UTC');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content((root/'test-lab.html').read_text()); status=page.locator('#status');expect(status).to_contain_text('Ready',timeout=15000)
 card=page.frame_locator('#frame').locator('ha-energy-topology-card')
 for count,preset in enumerate(['solar','twopv','threepv'],1):
  page.locator('#preset').select_option(preset);expect(status).to_contain_text('Ready');expect(card.locator('[data-node]')).to_have_count((count if count>1 else 0)+3)
  assert card.evaluate('e=>e._topologyLayout.nodes.solar[0]===e._topologyLayout.nodes.home[0]&&e._topologyLayout.nodes.grid_import[0]===55')
  assert card.evaluate('e=>e.capabilities.pv.every(k=>e.capabilities.pv.length===1?!e.q(`[data-node=${k}]`):e.q(`[data-node=${k}]`).tagName==="DIV"&&e.q(`[data-node=${k}] .pv-symbol span`).textContent===k.slice(2))')
  if count==1:
   expect(card.locator('#pv-trunk')).to_have_count(0)
  else:
   expect(card.locator('#pv-trunk')).to_have_attribute('d','M180 150 V190')
   assert card.evaluate('e=>e.capabilities.pv.every(k=>{const n=e._topologyLayout.nodes[k][0],p="M"+n+" 110 V150"+(n===180?"":" H180");return e.q("[data-flow="+k+"] .edge").getAttribute("d")===p&&e.q("[data-flow="+k+"] animateMotion").getAttribute("keyTimes")==="0;0.75;1"})')
   expect(card.locator('#pv-particle animateMotion')).to_have_attribute('keyPoints','0;0;1')
  assert card.evaluate('e=>e.powerSpec("solar").ids.length')==count
  expect(card.locator('[data-node=solar] .power')).to_have_text('1.48 kW')
  page.wait_for_timeout(400);card.screenshot(path=str(root/f'pv{count}-live.png'),animations='disabled')
  card.locator('[data-view=today]').click();expect(card.locator('[data-node=solar] .power')).to_contain_text('kWh');expect(card.locator(f'[data-node={"pv"+str(count) if count>1 else "solar"}] .power')).to_contain_text('kWh')
  if count>1: assert card.locator('#pv-particle').evaluate('e=>e.style.display')=='none'
  assert '≈' not in card.locator(f'[data-node={"pv"+str(count) if count>1 else "solar"}] .power').inner_text()
  page.locator('#daily').select_option('history');expect(status).to_contain_text('Ready');card.locator('[data-view=today]').click();expect(card.locator(f'[data-node={"pv"+str(count) if count>1 else "solar"}] .power')).to_contain_text('≈');expect(card.locator('[data-node=solar] .power')).to_contain_text('≈')
  card.locator('[data-node=solar]').click();expect(card.locator('.power-chart')).to_be_visible();card.locator('[data-close]').click()
  page.locator('#scenario').select_option('night');expect(status).to_contain_text('Ready');card.locator('[data-view=live]').click();expect(card.locator('[data-node=solar] .power')).to_have_text('0 W');expect(card.locator('[data-node]')).to_have_count((count if count>1 else 0)+3)
  if count>1: assert card.locator('#pv-particle').evaluate('e=>e.style.display')=='none'
  page.locator('#scenario').select_option('export');expect(status).to_contain_text('Ready');expect(card.locator('[data-node=grid_import] .power')).to_contain_text('↑')
  page.locator('#solar').check();expect(status).to_contain_text('Ready');assert card.evaluate('e=>e.powerSpec("solar").ids.join(",")==="sensor.demo_solar_power"')
  page.locator('#width').select_option('390');expect(status).to_contain_text('Ready');expect(page.locator('#frame')).to_have_css('width','390px');page.wait_for_timeout(400);assert card.evaluate('e=>e.ownerDocument.defaultView.innerWidth')==390;card.screenshot(path=str(root/f'pv{count}-mobile.png'),animations='disabled');page.locator('#width').select_option('1100');expect(status).to_contain_text('Ready')
  print(f'PASS {count} PV: geometry, sum, native/history daily, detail, night, export, explicit total, mobile',flush=True)
 assert not errors,errors
 b.close()
