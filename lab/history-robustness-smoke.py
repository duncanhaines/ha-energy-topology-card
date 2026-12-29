"""Actual local browser checks for history fault controls and a 25-hour chart day.
Requires Playwright Chromium. Hosted HA preview remains a separate manual gate."""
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
    def ready():expect(status).to_contain_text('Ready',timeout=15000)
    def select(key,value):page.locator('#'+key).select_option(value);ready()
    ready()
    select('preset','minimal')
    card=page.frame_locator('#frame').locator('ha-energy-topology-card')
    for mode,case,label in [
        ('cumulative','normal','Cumulative energy history'),
        ('cumulative','counter-reset','Recorded power estimate'),
        ('cumulative','missing-baseline','Recorded power estimate'),
        ('cumulative','power-gap','Cumulative energy history'),
        ('cumulative','reset-and-gap','History unavailable'),
        ('both','stale-native','Cumulative energy history'),
        ('native','stale-native','Recorded power estimate'),
    ]:
        select('daily',mode);select('historyCase',case)
        card.locator('[data-view=today]').click();home=card.locator('[data-node=home]')
        expect(home).to_have_attribute('title',re.compile(label))
        val=home.locator('.power').inner_text()
        assert (val=='—')==(label=='History unavailable')
        assert val.startswith('≈')==(label=='Recorded power estimate')
        home.click();expect(card.locator('.details')).to_contain_text(val)
        card.locator('[data-close]').click();card.locator('[data-view=live]').click()
    select('historyCase','normal')
    # Set a deterministic one-kW load on the autumn clock-change day in
    # Helsinki, where 03:00 is repeated. Browser time zone is deliberately UTC.
    frame=page.locator('#frame').element_handle().content_frame()
    frame.evaluate("""()=>{
      const card=window.labCard,day=Date.parse('2026-10-24T21:00Z'),end=Date.parse('2026-10-25T22:00Z'),now=end-300000;
      Date.now=()=>now;
      const row=id=>({entity_id:id,state:'1000',attributes:{unit_of_measurement:'W'},last_changed:new Date(day).toISOString(),last_updated:new Date(day).toISOString()});
      const ids=['sensor.h','sensor.g'],hass={states:Object.fromEntries(ids.map(id=>[id,row(id)])),config:{time_zone:'Europe/Helsinki'},callApi:async(method,path)=>{
        const u=new URL(path,'https://fixture.invalid');return u.searchParams.get('filter_entity_id').split(',').map(id=>[row(id)]);
      }};
      card.h=null;card.setConfig({phases:1,entities:{house_load:'sensor.h',grid_power:'sensor.g'},predbat:false,octopus:false});
      card.view='live';card.hass=hass;card.q('[data-view=today]').click();
    }""")
    expect(card.locator('[data-node=home] .power')).to_have_text('≈ 24.92 kWh')
    card.locator('[data-node=home]').click()
    axis=card.locator('.power-chart .time-axis-label')
    expect(axis).to_have_count(8)
    assert axis.all_text_contents()==['00:00','03:00','06:00','09:00','12:00','15:00','18:00','21:00']
    assert not errors,errors
    b.close()
    print('PASS: history faults, actual detail parity, 25-hour local day energy, duplicate-free time axis.')
