"""Validate the exact standalone production artifact in a real browser."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent
colours=['#c9b7e5','#aa87d5','#8359bb','#7445ae','#57278a','#38125f','#d76b65','#b0a7ba']
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    page=b.new_page(viewport={'width':1600,'height':1050},timezone_id='UTC')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'test-lab.html').read_text())
    card=page.frame_locator('#frame').locator('ha-energy-topology-card')
    def ready(): expect(page.locator('#status')).to_contain_text('Ready',timeout=15000)
    def scene(mode):
        page.locator('#integrationCase').select_option(mode);ready()
        card.locator('[data-view=costs]').click()
    ready()
    for width,theme,trace in [('1100','light','#ae8bdc'),('390','dark','#cfb7f6')]:
        page.locator('#width').select_option(width);ready()
        page.locator('#theme').select_option(theme);ready()
        page.locator('#currency').select_option('GBP');ready()
        scene('generic-export-colour-range')
        chart=card.locator('[data-chart=export]')
        expect(chart).to_be_visible()
        expect(card.locator('[data-chart=tariff]')).to_be_visible()
        for c in colours: assert chart.locator('rect[fill="'+c+'"]').count()>0,c
        assert chart.locator('[stroke="'+trace+'"][stroke-width="1.8"]').count()>0
        chart.focus();chart.press('ArrowLeft')
        expect(card.locator('[data-inspect=export]')).to_contain_text('Unit rate')
        card.locator('[data-cost-day=tomorrow]').click()
        expect(chart).to_be_visible()
        chart.focus();chart.press('ArrowRight')
        expect(card.locator('[data-inspect=export]')).to_contain_text('Forecast')
        scene('generic-export-only')
        expect(chart).to_be_visible()
        expect(card.locator('[data-chart=tariff]')).to_have_count(0)
        for mode in ['generic-export-quarter-hour','generic-export-mixed','octopus-export-days']:
            scene(mode)
            expect(chart).to_be_visible()
            chart.focus();chart.press('ArrowRight')
            expect(card.locator('[data-inspect=export]')).to_contain_text('Unit rate')
        page.locator('#reset').click();ready()
        card.locator('[data-view=costs]').click()
        expect(card.locator('[data-chart=export]')).to_have_count(0)
    assert not errors,errors
    b.close()
    print('PASS dynamic export, fixed export, both themes, mobile and desktop, shared day selector and inspection')
