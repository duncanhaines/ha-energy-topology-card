"""Real browser validation for v0.16, once Chromium is available."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent
colours=['#285b9e','#488fc2','#369b75','#65ad64','#a5bd52','#e0c545','#edb32c','#ef9900','#e97632','#df5555','#e35179','#df6498','#9264bf']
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
        page.locator('#integrationCase').select_option('generic-colour-range');ready()
        for currency in ['GBP','EUR','USD','JPY','SEK']:
            page.locator('#currency').select_option(currency);ready()
            card.locator('[data-view=live]').click()
            expect(card.locator('[data-node=home] .power')).to_have_text('2.05 kW')
            card.locator('[data-view=costs]').click()
            chart=card.locator('[data-chart=tariff]')
            expect(chart).to_be_visible()
            for c in colours: assert chart.locator('rect[fill="'+c+'"]').count()>0,c
            expect(card.locator('[data-chart=history]')).to_be_visible(timeout=10000)
            chart.focus();chart.press('ArrowLeft')
            expect(card.locator('[data-inspect=tariff]')).to_contain_text('Unit rate')
            cost=card.locator('.costs')
            if currency!='GBP': expect(cost).not_to_contain_text('£')
        page.locator('#integrationCase').select_option('generic-unit-mixed');ready()
        page.locator('#currency').select_option('EUR');ready()
        card.locator('[data-view=costs]').click()
        expect(card.locator('.costs')).to_contain_text('Current import')
        page.locator('#integrationCase').select_option('generic-mixed-currency');ready()
        card.locator('[data-view=costs]').click()
        expect(card.locator('.costs')).to_contain_text('Export tariff unavailable')
        expect(card.locator('.costs')).not_to_contain_text('£')
        page.locator('#reset').click();ready()
    assert not errors,errors
    b.close()
    print('PASS currency + palette browser scenes, light/dark and narrow/desktop')
