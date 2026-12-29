"""Real browser verification of Predbat blank plan state; Chromium required."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1600,'height':1080},timezone_id='UTC')
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'test-lab.html').read_text())
    card=page.frame_locator('#frame').locator('ha-energy-topology-card')
    def ready():expect(page.locator('#status')).to_contain_text('Ready',timeout=15000)
    def select(id,value):page.locator('#'+id).select_option(value);ready()
    ready()
    for width,theme in [('1100','light'),('390','dark')]:
        select('width',width);select('theme',theme);select('panelCase','predbat-plan-blank')
        card.locator('[data-view=live]').click();card.locator('[data-node=battery]').click()
        details=card.locator('.details')
        expect(details).to_contain_text('Predbat schedule')
        expect(details).to_contain_text('Next scheduled charge')
        expect(details).not_to_contain_text('Next planned export')
        expect(details.locator('.schedule-chart')).to_be_visible()
        details.locator('[data-schedule-hours="48"]').click()
        expect(details.locator('.schedule-chart')).to_be_visible()
        details.locator('[data-schedule-hours="24"]').click()
        expect(details.locator('.schedule-chart')).to_be_visible()
        card.locator('[data-close]').click()
        page.locator('#reset').click();ready()
    assert not errors,errors
    browser.close()
print('PASS: real Lab blank-state schedule, charge-only mode, 24/48h, desktop/mobile light/dark.')
