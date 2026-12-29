"""Run with python smoke.py (requires Playwright and Chromium)."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import shutil
root=Path(__file__).resolve().parent
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    page=b.new_page(viewport={'width':1600,'height':1000}, timezone_id='UTC'); errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    # Use the exact standalone HTML via set_content: Chromium navigation is restricted here.
    page.set_content((root/'test-lab.html').read_text())
    status=page.locator('#status'); expect(status).to_contain_text('Ready',timeout=10000)
    f=page.frame_locator('#frame'); card=f.locator('ha-energy-topology-card')
    expect(card.locator('[data-node=home]')).to_be_visible(); print('Default Live:',card.locator('[data-node=home]').inner_text())
    for view in ['today','live']:
        card.locator('[data-view='+view+']').click();expect(card.locator('[data-node=home]')).to_be_visible()
    for node in ['grid_import','solar','battery','home']:
        card.locator('[data-node='+node+']').click();expect(card.locator('.power-chart')).to_be_visible();page.wait_for_timeout(400)
        print(node,card.locator('.details').inner_text()[:300].replace('\n',' | '))
        if node=='home': expect(card.locator('.details')).to_contain_text('Incoming power now')
        if node=='home': assert card.evaluate("e=>e.benchmark('home_power_forecast',e.gridPlanDay+86400000)>0")
        card.locator('[data-close]').click()
    card.locator('[data-view=costs]').click();page.wait_for_timeout(400);expect(card.locator('.costs')).to_be_visible();print('Costs:',card.locator('.costs').inner_text()[:240].replace('\n',' | '))
    # All four enable combinations, with underlying integration entities still present.
    for pred,octo in [(True,True),(True,False),(False,True),(False,False)]:
        page.locator('#predbat').set_checked(pred);page.locator('#octopus').set_checked(octo);expect(status).to_contain_text('Ready')
        assert card.evaluate('e=>[e.capabilities.predbat,e.capabilities.octopus]')==[pred,octo]
        assert card.evaluate('e=>!!e.h.states["predbat.status"] && !!e.h.states["sensor.octopus_energy_electricity_demo_import_current_rate"]')
    card.locator('[data-view=live]').click();card.locator('[data-node=home]').click();expect(card.locator('.details')).not_to_contain_text('Forecast');page.wait_for_timeout(450);assert 'predbat.' not in page.locator('#log').inner_text();card.locator('[data-close]').click()
    page.locator('#preset').select_option('minimal');expect(status).to_contain_text('Ready');expect(card.locator('[data-node]')).to_have_count(2);expect(card.locator('[data-view=costs]')).not_to_be_visible();print('Grid-only preset:',status.inner_text());card.locator('[data-view=live]').click();expect(card.locator('[data-source="1"] strong')).to_have_text('100%');page.wait_for_timeout(450);page.screenshot(path=str(root/'grid-only-live.png'),full_page=False);card.locator('[data-view=today]').click();expect(card.locator('[data-node=home] .power')).to_contain_text('kWh');page.wait_for_timeout(450);page.screenshot(path=str(root/'grid-only-today.png'),full_page=False);card.locator('[data-node=home]').click();expect(card.locator('.details')).to_contain_text('Consumption today');expect(card.locator('.details')).not_to_contain_text('Incoming energy today');expect(card.locator('.details')).to_contain_text('≈');card.locator('[data-close]').click();page.locator('#daily').select_option('native');expect(status).to_contain_text('Ready');card.locator('[data-view=today]').click();expect(card.locator('[data-node=home] .power')).to_contain_text('kWh');assert '≈' not in card.locator('[data-node=home] .power').inner_text();page.locator('#width').select_option('390');expect(status).to_contain_text('Ready');card.locator('[data-view=live]').click();expect(card.locator('[data-node=home]')).to_be_visible();page.wait_for_timeout(450);page.screenshot(path=str(root/'grid-only-mobile.png'),full_page=False)
    page.locator('#reset').click();expect(status).to_contain_text('Ready');page.locator('#phaseMode').select_option('calculated');expect(status).to_contain_text('Ready');page.locator('#gridSign').select_option('export');expect(status).to_contain_text('Ready');page.locator('#batSign').select_option('discharge');expect(status).to_contain_text('Ready');assert card.evaluate('e=>e.h.states[e.cfg.entities.grid_power].state')=='-250';assert card.evaluate('e=>e.h.states[e.cfg.entities.battery_power].state')=='320';
    page.locator('#availability').select_option('missing');expect(status).to_contain_text('Ready');assert card.evaluate('e=>!e.h.states[e.cfg.entities.grid_power]');page.locator('#availability').select_option('unavailable');expect(status).to_contain_text('Ready');assert card.evaluate('e=>e.h.states[e.cfg.entities.grid_power].state')=='unavailable';
    page.locator('#reset').click();expect(status).to_contain_text('Ready');page.locator('#width').select_option('390');expect(status).to_contain_text('Ready');expect(page.locator('#frame')).to_have_css('width','390px');page.locator('#theme').select_option('dark');expect(status).to_contain_text('Ready');expect(f.locator('body')).to_have_class('dark');page.locator('#scenario').select_option('charge');expect(status).to_contain_text('Ready');assert card.evaluate('e=>e.h.states[e.cfg.entities.battery_power].state')=='3400'
    page.locator('#overrides').fill('{"animate":false,"entities":{"pv1":null}}');page.locator('#apply').click();expect(status).to_contain_text('pv1');page.locator('#clear').click();expect(status).to_contain_text('Ready');page.locator('#capture').click();expect(page.locator('#controls')).not_to_be_visible();page.locator('#exit').click();expect(page.locator('#controls')).to_be_visible()
    page.locator('#reset').click();expect(status).to_contain_text('Ready');card.locator('[data-view=live]').click();page.wait_for_timeout(350);page.screenshot(path=str(root/'lab-desktop.png'),full_page=False)
    page.locator('#scenario').select_option('eastwest');expect(status).to_contain_text('Ready');expect(page.locator('#time')).to_have_value('09:30')
    assert card.evaluate("e=>+e.h.states['sensor.demo_pv1'].state > +e.h.states['sensor.demo_pv2'].state")
    page.wait_for_timeout(350);page.screenshot(path=str(root/'east-west-morning.png'),full_page=False)
    page.locator('#time').fill('16:30');page.locator('#time').dispatch_event('change');expect(status).to_contain_text('Ready')
    assert card.evaluate("e=>+e.h.states['sensor.demo_pv2'].state > +e.h.states['sensor.demo_pv1'].state")
    card.locator('[data-node=solar]').click();expect(card.locator('.power-chart')).to_be_visible();page.wait_for_timeout(400);page.screenshot(path=str(root/'east-west-solar.png'),full_page=False)
    print('PASS: East–West scenario, time selection and solar chart in local mode.')
    assert not errors,errors
    print('PASS: Live, Today, four detail charts, Home midnight forecast, Costs, integration switches, expected validation errors, mobile/dark, scenario, override and screenshot mode.')
    b.close()
