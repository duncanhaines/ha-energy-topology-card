"""Targeted real-browser verification of in-progress Predbat schedule rates."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    for width, theme, touch, columns in [('1100','light',False,4),('390','dark',True,2)]:
        context=browser.new_context(viewport={'width':1600 if not touch else 390,'height':1080},timezone_id='UTC',has_touch=touch)
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content((root/'test-lab.html').read_text())
        card=page.frame_locator('#frame').locator('ha-energy-topology-card')
        def ready():
            expect(page.locator('#status')).to_contain_text('Ready',timeout=15000)
        def select(id,value):
            page.locator('#'+id).select_option(value)
            ready()
        ready()
        select('width',width)
        select('theme',theme)
        for kind,price in [('charge','7.50p/kWh'),('export','12.00p/kWh')]:
            select('panelCase','schedule-rate-active-'+kind)
            card.locator('[data-view=live]').click()
            card.locator('[data-node=battery]').click()
            details=card.locator('.details')
            inspector=details.locator('.schedule-inspect')
            expect(inspector).to_contain_text('13:00–13:30')
            expect(inspector).to_contain_text(price)
            expect(inspector.locator('.schedule-rate-value')).to_have_count(1)
            expect(details.locator('.fcschedule').filter(has_text='Next scheduled charge' if kind=='charge' else 'Next planned export')).to_contain_text('In progress')
            card.locator('[data-close]').click()
        select('panelCase','schedule-rates')
        card.locator('[data-view=live]').click()
        card.locator('[data-node=battery]').click()
        details=card.locator('.details')
        inspector=details.locator('.schedule-inspect')
        chart=details.locator('.schedule-chart')
        expect(inspector).to_contain_text('7.50–9.25p/kWh')
        grid=inspector.locator('.schedule-inspect-grid')
        assert grid.evaluate("(e)=>getComputedStyle(e).gridTemplateColumns.split(' ').length")==columns
        windows=chart.locator('g[clip-path] rect')
        if touch: windows.nth(1).tap()
        else: windows.nth(1).hover()
        expect(inspector).to_contain_text('12.00–18.00p/kWh')
        endpoints=inspector.locator('.schedule-rate-value')
        expect(endpoints).to_have_count(2)
        assert endpoints.nth(0).evaluate('(e)=>e.style.color')!=endpoints.nth(1).evaluate('(e)=>e.style.color')
        chart.press('ArrowRight')
        expect(inspector).to_contain_text('-2.50–0.00p/kWh')
        expect(endpoints).to_have_count(2)
        assert endpoints.nth(0).evaluate('(e)=>e.style.color')!=endpoints.nth(1).evaluate('(e)=>e.style.color')
        chart.press('ArrowRight')
        expect(inspector).to_contain_text('8.00p/kWh')
        expect(endpoints).to_have_count(1)
        details.locator('[data-schedule-hours="48"]').click()
        expect(inspector).to_contain_text('7.50–9.25p/kWh')
        details.locator('[data-schedule-hours="24"]').click()
        expect(inspector).to_contain_text('7.50–9.25p/kWh')
        card.locator('[data-close]').click()
        select('panelCase','schedule-rate-missing')
        card.locator('[data-node=battery]').click()
        expect(inspector).to_contain_text('Import rate')
        expect(inspector.locator('.schedule-inspect-grid > div').last.locator('b')).to_have_text('—')
        assert not errors,errors
        context.close()
    browser.close()
print('PASS: active charge/export price and time, future rate layout, pointer/touch/keyboard and missing-rate inspection.')
