"""v0.9d-r1a real browser smoke: run when Chromium is available."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    for width,theme,touch in [('1100','light',False),('390','dark',True)]:
        context=browser.new_context(viewport={'width':390 if touch else 1600,'height':1080},timezone_id='UTC',has_touch=touch)
        page=context.new_page()
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content((root/'test-lab.html').read_text())
        card=page.frame_locator('#frame').locator('ha-energy-topology-card')
        def ready():expect(page.locator('#status')).to_contain_text('Ready',timeout=15000)
        def select(key,value):page.locator('#'+key).select_option(value);ready()
        def nav(kind,dir):return card.locator(f'[data-chart-step="{kind}-{dir}"]')
        def advance(kind,inspect):
            before=inspect.inner_text()
            control=nav(kind,'next');expect(control).to_be_visible()
            if control.get_attribute('aria-disabled')=='true':control=nav(kind,'prev')
            control.focus();control.press('Enter')
            assert inspect.inner_text()!=before
            key=control.get_attribute('data-chart-step')
            card.evaluate('(el)=>el.update()')
            assert card.evaluate('(el)=>el.shadowRoot.activeElement?.dataset?.chartStep')==key
        ready();select('width',width);select('theme',theme);select('integrationCase','generic-quarter-hour')
        card.locator('[data-view=costs]').click()
        # Check actual CSSOM and computed styles, not just the presence of CSS text.
        assert card.evaluate("""el=>{const root=el.shadowRoot;
            const directText=[...root.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).filter(Boolean);
            const stepper=root.querySelector('.chart-stepper'),button=stepper?.querySelector('button');
            return directText.length===0 && root.querySelector('style').textContent.includes('.chart-stepper{') &&
                getComputedStyle(stepper).position==='absolute' && getComputedStyle(stepper).display==='flex' &&
                parseFloat(getComputedStyle(button).minWidth)>=40;
        }"""),'Chart interaction stylesheet missing or leaked outside style element'
        tariff=card.locator('[data-chart=tariff]')
        expect(tariff).to_have_attribute('data-count','96')
        marker=tariff.locator('.tariff-selection-marker');expect(marker).to_be_visible()
        pos=marker.get_attribute('x');advance('tariff',card.locator('[data-inspect=tariff]'))
        assert marker.get_attribute('x')!=pos
        before=marker.get_attribute('x')
        box=tariff.bounding_box();point={'x':box['width']*.72,'y':box['height']*.43}
        if touch:tariff.tap(position=point)
        else:tariff.hover(position=point)
        assert marker.get_attribute('x')!=before
        # Native vertical scrolling / pinch and long drag must additionally be
        # observed on a touch device, not inferred from scripted pointer events.
        select('integrationCase','generic-export-quarter-hour')
        card.locator('[data-view=costs]').click()
        expect(card.locator('[data-chart=export]')).to_be_visible()
        advance('export',card.locator('[data-inspect=export]'))
        select('integrationCase','normal');select('panelCase','schedule-rates')
        card.locator('[data-view=live]').click();card.locator('[data-node=battery]').click()
        advance('power',card.locator('.power-inspect'))
        advance('schedule',card.locator('.schedule-inspect'))
        assert not errors,errors
        context.close()
    browser.close()
print('PASS: chart step controls, keyboard/tap and marker, focus retention in actual Lab.')
