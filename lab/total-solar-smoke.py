from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import shutil
root=Path(__file__).resolve().parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1500,'height':1000},timezone_id='UTC'); errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content((root/'test-lab.html').read_text()); status=page.locator('#status'); expect(status).to_contain_text('Ready',timeout=15000)
 page.locator('#preset').select_option('total');expect(status).to_contain_text('Ready');card=page.frame_locator('#frame').locator('ha-energy-topology-card')
 expect(card.locator('[data-node]')).to_have_count(3);expect(card.locator('[data-source="2"]')).not_to_be_visible();expect(card.locator('[data-view=costs]')).not_to_be_visible()
 assert card.evaluate("e=>e._topologyLayout.nodes.grid_import[0]<e._topologyLayout.nodes.home[0]&&e._topologyLayout.nodes.solar[0]===e._topologyLayout.nodes.home[0]")
 assert card.evaluate("e=>e.q('[data-flow=solar] .edge').getAttribute('d')==='M180 110 V165'")
 expect(card.locator('[data-node=solar] .power')).not_to_have_text('—');page.wait_for_timeout(300);page.screenshot(path=str(root/'total-solar-live.png'))
 card.locator('[data-node=home]').click();expect(card.locator('.details')).to_contain_text('Incoming power now');expect(card.locator('.details')).not_to_contain_text('Battery');expect(card.locator('.details')).to_contain_text('≈');card.locator('[data-close]').click()
 card.locator('[data-view=today]').click();expect(card.locator('[data-node=solar] .power')).to_contain_text('≈');page.wait_for_timeout(300);page.screenshot(path=str(root/'total-solar-today.png'))
 card.locator('[data-node=solar]').click();expect(card.locator('.details')).to_contain_text('Generation today');expect(card.locator('.details')).to_contain_text('≈');expect(card.locator('.power-chart')).to_be_visible();assert card.evaluate("e=>e.powerSpec('solar').ids.join(',')==='sensor.demo_solar_power'");card.locator('[data-close]').click()
 page.locator('#daily').select_option('native');expect(status).to_contain_text('Ready');card.locator('[data-view=today]').click();expect(card.locator('[data-node=solar] .power')).to_contain_text('kWh');assert '≈' not in card.locator('[data-node=solar] .power').inner_text()
 page.locator('#scenario').select_option('export');expect(status).to_contain_text('Ready');card.locator('[data-view=live]').click();expect(card.locator('[data-node=grid_import] .power')).to_contain_text('↑');expect(card.locator('[data-flow=grid_export]')).to_be_visible()
 page.locator('#scenario').select_option('night');expect(status).to_contain_text('Ready');card.locator('[data-view=live]').click();expect(card.locator('[data-node=solar] .power')).to_have_text('0 W');expect(card.locator('[data-node]')).to_have_count(3)
 page.locator('#width').select_option('390');expect(status).to_contain_text('Ready');expect(card.locator('[data-node=solar]')).to_be_visible();page.wait_for_timeout(300);page.screenshot(path=str(root/'total-solar-mobile.png'))
 page.locator('#predbatInstalled').check();page.locator('#predbat').check();expect(status).to_contain_text('Ready');card.locator('[data-node=solar]').click();expect(card.locator('.details')).to_contain_text('Forecast');card.locator('[data-close]').click()
 assert not errors,errors
 print('PASS: total solar live, today, native and history energy, Home source mix, Solar chart, export, night, mobile, Predbat enabled.')
 b.close()
