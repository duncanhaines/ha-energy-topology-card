"""Real browser visual and interaction checks for v0.17; requires Chromium."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1600,'height':1050},timezone_id='UTC')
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
        for mode,n in [('generic-quarter-hour',96),('generic-hourly',24),('generic-mixed-intervals',48),('generic-dst-spring',92),('generic-dst-autumn',100),('generic-dst-half-hour',94),('generic-offset',96)]:
            page.locator('#integrationCase').select_option(mode);ready()
            card.locator('[data-view=costs]').click()
            chart=card.locator('[data-chart=tariff]')
            expect(chart).to_be_visible()
            expect(chart).to_have_attribute('data-count',str(n))
            chart.focus();chart.press('ArrowLeft')
            expect(card.locator('[data-inspect=tariff]')).to_contain_text('Unit rate')
            chart.hover(position={'x':max(10,chart.bounding_box()['width']*.6),'y':50})
            expect(card.locator('[data-inspect=tariff]')).to_contain_text('Unit rate')
    assert not errors,errors
    browser.close()
    print('PASS interval browser scenarios, light/dark and narrow/desktop')
