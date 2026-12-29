"""Independent battery detail visual and request regressions using the real Lab.
Requires a working Playwright Chromium. Official hosted preview is separate."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import re, shutil
root=Path(__file__).resolve().parent
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    page=b.new_page(viewport={'width':1440,'height':1000},timezone_id='UTC')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'test-lab.html').read_text())
    status=page.locator('#status')
    def ready(): expect(status).to_contain_text('Ready',timeout=15000)
    def select(key,value): page.locator('#'+key).select_option(value);ready()
    ready()
    card=page.frame_locator('#frame').locator('ha-energy-topology-card')
    select('preset','batteryonly')
    page.locator('#predbat').uncheck();ready()
    for scenario,soc,energy in [
        ('sensors','60%','4.00 kWh'),('fixed','60%','4.00 kWh'),
        ('at-reserve','20%','0.00 kWh'),('below-reserve','10%','0.00 kWh'),
        ('aggregate','40%','3.00 kWh'),
        ('missing-reserve','60%',None),('invalid-reserve','60%',None),
        ('capacity-unavailable','60%',None),('existing',None,None)
    ]:
        select('batteryCase',scenario)
        battery=card.locator('[data-node=battery]')
        if soc: expect(battery.locator('small')).to_have_text(soc)
        battery.click()
        detail=card.locator('.details')
        expect(detail.locator('.power-chart')).to_be_visible()
        expect(detail).to_contain_text('Charged today')
        assert 'Predicted empty' not in detail.inner_text()
        assert 'Predbat schedule' not in detail.inner_text()
        if energy is not None:
            expect(detail.locator('.fctotal.available b')).to_have_text(energy)
            expect(detail.locator('.fcsegments>div')).to_have_count(3)
            runtime=detail.locator('.fcmetrics>div').filter(has_text='Battery-only runtime').locator('b')
            if energy=='0.00 kWh':expect(runtime).to_have_text('0m')
            else:expect(runtime).not_to_have_text('—',timeout=10000)
        else:expect(detail.locator('.fctotal.available')).to_have_count(0)
        card.locator('[data-close]').click()
    select('batteryCase','sensors')
    page.locator('#recorder').uncheck();ready()
    card.locator('[data-node=battery]').click()
    expect(card.locator('.fctotal.available b')).to_have_text('4.00 kWh')
    expect(card.locator('.fcmetrics>div').filter(has_text='Battery-only runtime').locator('b')).to_have_text('—')
    card.locator('[data-close]').click()
    select('width','390');page.locator('#recorder').check();ready()
    card.locator('[data-node=battery]').click()
    expect(card.locator('.fctotal.available b')).to_have_text('4.00 kWh')
    assert card.locator('.details').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    assert not errors,errors
    b.close()
    print('PASS: independent capacity/reserve, forecast separation, compact missing inputs, runtime and mobile battery layout.')
