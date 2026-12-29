"""v0.7.4c real-browser validation of the production Lab, when Chromium is available."""
from pathlib import Path
import shutil,re
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    page=b.new_page(viewport={'width':1600,'height':1050},timezone_id='UTC')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'test-lab.html').read_text())
    status=page.locator('#status')
    card=page.frame_locator('#frame').locator('ha-energy-topology-card')
    node=card.locator('[data-node=grid_import]')
    label=node.locator('small')
    def ready(): expect(status).to_contain_text('Ready',timeout=15000)
    def select(id,v):
        page.locator('#'+id).select_option(v)
        ready()
    ready()
    for width,theme in [('1100','light'),('390','dark')]:
        select('width',width);select('theme',theme)
        select('integrationCase','generic-fixed');select('currency','GBP');select('scenario','day')
        card.locator('[data-view=live]').click()
        expect(label).to_have_text('25.00p/kWh')
        # Equal to battery SOC size in ordinary cases and safely within the node.
        soc=card.locator('[data-node=battery] small')
        expect(label).to_have_css('font-size','10px')
        expect(soc).to_have_css('font-size','10px')
        assert label.evaluate('(el)=>el.scrollWidth<=el.closest(".mapcircle").clientWidth')
        expect(node.locator('.power')).to_have_text('↓ 250 W')
        select('scenario','export')
        expect(label).to_have_text('12.00p/kWh')
        expect(node.locator('.power')).to_contain_text('↑')
        select('scenario','grid-idle')
        expect(label).to_have_text('')
        expect(label).not_to_be_visible()
        select('scenario','day')
        select('availability','unavailable')
        expect(label).to_have_text('')
        select('availability','normal')
        select('integrationCase','generic-current-unavailable')
        expect(label).to_have_text('')
        select('scenario','export')
        expect(label).to_contain_text('/kWh')
        select('scenario','day');select('integrationCase','generic-fixed');select('currency','DKK')
        expect(label).to_contain_text('DKK/kWh')
        card.locator('[data-view=today]').click()
        expect(label).not_to_contain_text('/kWh')
        expect(label).to_contain_text('kWh')
        card.locator('[data-view=costs]').click()
        expect(card.locator('.costs')).to_contain_text('Current import')
        card.locator('[data-view=live]').click()
        expect(label).to_contain_text('DKK/kWh')
        page.locator('#reset').click();ready()
    assert not errors,errors
    b.close()
    print('PASS v0.7.4c direction, typography, width, theme, idle, unavailable and navigation')
