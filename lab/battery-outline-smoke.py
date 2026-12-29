"""Real browser smoke for r2 outline, badge geometry and SOC recovery."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import shutil
root=Path(__file__).resolve().parent
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    page=b.new_page(viewport={'width':1440,'height':1000},timezone_id='UTC')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'test-lab.html').read_text())
    def ready(): expect(page.locator('#status')).to_contain_text('Ready',timeout=15000)
    def select(key,value): page.locator('#'+key).select_option(value);ready()
    ready()
    card=page.frame_locator('#frame').locator('ha-energy-topology-card')
    bat=card.locator('[data-node=battery]')
    track=bat.locator('.node-gauge circle').first
    badge=bat.locator('.predbat-badge')
    def offset():
        return bat.evaluate("""e=>{const b=e.querySelector('.predbat-badge'),r=e.getBoundingClientRect(),q=b.getBoundingClientRect();return ((q.left+q.width/2)-(r.left+r.width/2))*100/r.width}""")
    for w in ['1100','390']:
        select('width',w)
        select('availability','normal')
        expect(track).to_have_attribute('stroke-width','6')
        expect(badge).to_be_visible()
        assert abs(offset()-41.72)<.3
        for scenario,flow,color in [
            ('day','battery_discharge','var(--energy-battery-out-color,#4db6ac)'),
            ('charge','battery_charge','var(--energy-battery-in-color,#df6498)'),
            ('idle','battery_discharge','var(--energy-topology-idle-color,#a0a0a0)'),
        ]:
            select('scenario',scenario)
            select('availability','soc-unavailable')
            expect(track).to_have_attribute('r','49.1')
            expect(track).to_have_attribute('stroke-width','1.8')
            expect(track).to_have_attribute('stroke',color)
            expect(card.locator('[data-flow="'+flow+'"] .edge')).to_have_attribute('stroke',color)
            expect(bat.locator('small')).to_have_text('—')
            expect(badge).to_be_visible()
            assert abs(offset()-38.5)<.3
        card.locator('[data-view=today]').click()
        expect(track).to_have_attribute('stroke-width','6')
        expect(badge).to_be_hidden()
        card.locator('[data-view=live]').click()
        expect(track).to_have_attribute('stroke-width','1.8')
        select('availability','normal')
        expect(track).to_have_attribute('stroke-width','6')
        expect(badge).to_be_visible()
        assert abs(offset()-41.72)<.3
    assert not errors,errors
    b.close()
    print('PASS: live missing SOC outline, active/idle colours, badge contact, mobile, Today and recovery.')
