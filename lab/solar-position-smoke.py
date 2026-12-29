"""Real browser validation of exact v0.9c production resource; Chromium required."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent
stages={'day':'white-balance-sunny','sunrise':'weather-sunset','sunset':'weather-sunset','dusk':'weather-night','night':'moon-waning-crescent','unknown-direction':'weather-sunset','unavailable':'white-balance-sunny','missing':'white-balance-sunny'}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1600,'height':1080},timezone_id='UTC')
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'test-lab.html').read_text())
    card=page.frame_locator('#frame').locator('ha-energy-topology-card')
    def ready():expect(page.locator('#status')).to_contain_text('Ready',timeout=15000)
    def select(id,value):page.locator('#'+id).select_option(value);ready()
    def view(v):card.locator('[data-view='+v+']').click()
    solar=card.locator('[data-node=solar]')
    native=solar.locator('ha-icon');outline=solar.locator('.solar-night-icon')
    def visible_icon(stage):
        if stage=='night':
            expect(native).to_be_hidden()
            expect(outline).to_be_visible()
            expect(outline).to_have_css('position','static')
            expect(outline).to_have_css('width','22px')
            expect(outline).to_have_css('height','22px')
            expect(outline.locator('path')).to_have_count(1)
            expect(outline.locator('path')).to_have_attribute('d','M9.41 3.07 A9.15 9.15 0 1 0 20.93 14.59 A8.8 8.8 0 0 1 9.41 3.07Z')
            expect(outline.locator('path')).to_have_attribute('fill','none')
            expect(outline.locator('path')).to_have_attribute('stroke-width','1.8')
        else:
            expect(native).to_be_visible()
            expect(outline).to_be_hidden()
    # Compare glyph and reading placement relative to the Solar node; width scales with the card.
    def relative_box(locator):
        b=locator.bounding_box(); n=solar.bounding_box()
        assert b and n
        return [(b['x']-n['x'])/n['width'],(b['y']-n['y'])/n['height'],b['width']/n['width'],b['height']/n['height']]
    def same_box(first,second):
        assert all(abs(a-b)<0.015 for a,b in zip(first,second)),(first,second)
    ready()
    for width,theme in [('1100','light'),('390','dark')]:
        select('width',width);select('theme',theme)
        view('live')
        select('sunStage','day');view('live')
        reading=solar.locator('.power').inner_text()
        original_icon_box=relative_box(native)
        original_power_box=relative_box(solar.locator('.power'))
        colour=solar.locator('ha-icon').evaluate('(e)=>getComputedStyle(e).color')
        yaml=page.locator('#yaml').inner_text()
        for stage,icon in stages.items():
            select('sunStage',stage);view('live')
            expect(solar.locator('ha-icon')).to_have_attribute('icon','mdi:'+icon)
            visible_icon(stage)
            same_box(original_icon_box,relative_box(outline if stage=='night' else native))
            same_box(original_power_box,relative_box(solar.locator('.power')))
            expect(solar.locator('ha-icon')).to_have_css('color',colour)
            expect(solar.locator('.power')).to_have_text(reading)
            expect(page.locator('#yaml')).to_have_text(yaml)
            view('today');expect(solar.locator('ha-icon')).to_have_attribute('icon','mdi:white-balance-sunny')
            visible_icon('day')
            view('live');expect(solar.locator('ha-icon')).to_have_attribute('icon','mdi:'+icon)
            visible_icon(stage)
        select('scenario','night');select('sunStage','night');view('live')
        expect(solar.locator('ha-icon')).to_have_attribute('icon','mdi:moon-waning-crescent')
        visible_icon('night')
        expect(outline).to_have_css('color',native.evaluate('(e)=>getComputedStyle(e).color'))
        page.locator('#reset').click();ready()
    select('preset','minimal');expect(solar).to_have_count(0)
    select('preset','total');select('sunStage','dusk');view('live')
    expect(solar.locator('ha-icon')).to_have_attribute('icon','mdi:weather-night')
    select('preset','threepv');select('sunStage','sunrise');view('live')
    for i in [1,2,3]:expect(card.locator('[data-node=pv'+str(i)+'] ha-icon')).to_have_attribute('icon','mdi:solar-panel')
    assert not errors,errors
    browser.close()
print('PASS: exact Lab browser solar progression, colours, unchanged reading/YAML, Today, light/dark, mobile, PV and grid-only.')
