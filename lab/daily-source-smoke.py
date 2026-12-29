"""Real-browser validation of v0.7.2a source selection using the standalone Lab.
The actual HA hosted embed remains a separate manual test."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import shutil

root=Path(__file__).resolve().parent
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    page=b.new_page(viewport={'width':1600,'height':1050},timezone_id='UTC')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'test-lab.html').read_text())
    status=page.locator('#status')
    def ready():
        expect(status).to_contain_text('Ready',timeout=15000)
    def select(key,value):
        page.locator('#'+key).select_option(value)
        ready()
    ready()
    card=page.frame_locator('#frame').locator('ha-energy-topology-card')
    for preset in ['full','threephase-threepv','split-totalbattery','minimal']:
        select('preset',preset)
        if page.locator('#predbat').is_checked():
            page.locator('#predbat').uncheck()
            ready()
        for daily,condition,source in [
            ('native','normal','Daily energy counter'),
            ('both','daily-unavailable','Cumulative energy history'),
            ('cumulative','normal','Cumulative energy history'),
            ('cumulative','cumulative-unavailable','Recorded power estimate'),
            ('history','normal','Recorded power estimate'),
            ('mixed','normal','Daily energy counter')
        ]:
            select('daily',daily)
            select('availability',condition)
            card.locator('[data-view=today]').click()
            home=card.locator('[data-node=home]')
            expect(home).to_have_attribute('title',__import__('re').compile(source))
            expect(home.locator('.power')).to_contain_text('kWh')
            val=home.locator('.power').inner_text()
            assert val.startswith('≈')==(source=='Recorded power estimate')
            home.click()
            expect(card.locator('.details')).to_contain_text('Consumption today')
            expect(card.locator('.details')).to_contain_text(val)
            card.locator('[data-close]').click()
            card.locator('[data-view=live]').click()
    select('preset','threephase-threepv')
    select('daily','cumulative')
    select('availability','normal')
    select('width','390')
    select('theme','dark')
    card.locator('[data-view=today]').click()
    battery=card.locator('[data-node=battery]')
    expect(battery.locator('.power')).to_contain_text('kWh')
    expect(battery).to_have_attribute('title',__import__('re').compile('Cumulative energy history'))
    battery.click()
    expect(card.locator('.battery-daily-summary')).to_contain_text('Charged today')
    expect(card.locator('.battery-daily-summary')).to_contain_text('Discharged today')
    assert not errors,errors
    b.close()
    print('PASS: native/cumulative/mixed/recorded sources, fallback, reference full, actual source labels, detail parity and mobile battery summary.')
