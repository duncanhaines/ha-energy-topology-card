"""Browser acceptance: v0.15 new provider scenarios; requires Chromium executable."""
from pathlib import Path
import shutil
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
    def ready(): expect(status).to_contain_text('Ready',timeout=15000)
    ready()
    for width,theme in [('1100','light'),('390','dark')]:
        page.locator('#width').select_option(width);ready()
        page.locator('#theme').select_option(theme);ready()
        for scenario,chart,label in [
            ('normal',True,'Fixed rate today'),
            ('octopus-fixed-export',True,'Fixed rate'),
            ('octopus-dynamic-export',True,'Export'),
            ('generic-current',False,'Current import'),
            ('generic-fixed',False,'Fixed rate'),
            ('generic-dynamic',True,'Current import'),
            ('generic-cost-only',False,'Last 30 days'),
            ('generic-partial',True,'gaps in published rates'),
            ('octopus-ambiguous',False,'Export')]:
            if scenario=='normal':
                page.locator('#reset').click();ready()
                page.locator('#width').select_option(width);ready()
                page.locator('#theme').select_option(theme);ready()
            page.locator('#integrationCase').select_option(scenario);ready()
            card.locator('[data-view=live]').click()
            expect(card.locator('[data-node=home] .power')).to_have_text('2.05 kW')
            card.locator('[data-view=costs]').click()
            costs=card.locator('.costs')
            expect(costs).to_contain_text(label)
            expect(costs).to_contain_text('Last 30 days')
            if chart: expect(card.locator('[data-chart=tariff]')).to_be_visible()
            else: expect(card.locator('[data-chart=tariff]')).to_have_count(0)
            if scenario=='generic-cost-only': expect(costs).not_to_contain_text('Tariffs')
            if scenario=='generic-fixed': expect(costs).not_to_contain_text('Next import')
            if scenario=='octopus-dynamic-export': expect(costs).not_to_contain_text('Fixed rate')
    assert not errors, errors
    b.close()
    print('PASS provider adapter browser scenarios in desktop light/mobile dark')
