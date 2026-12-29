"""Browser checks for the actual production card in the standalone Lab.
Requires Playwright/Chromium. No live HA calls. The hosted embed remains manual."""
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
    status=page.locator('#status'); f=page.frame_locator('#frame');card=f.locator('ha-energy-topology-card')
    ready=lambda:expect(status).to_contain_text('Ready',timeout=10000)
    phase=lambda n:card.locator('[data-node=load_l'+str(n)+']')
    def select(k,v):
        page.locator('#'+k).select_option(v);ready()
    ready()
    for preset,n,x in [('split',2,[115,245]),('threephase',3,[55,180,305])]:
        select('preset',preset)
        expect(card.locator('[data-node^=load_]')).to_have_count(n)
        assert card.evaluate('e=>Object.entries(e._topologyLayout.nodes).filter(([k])=>k.startsWith("load_")).map(([,v])=>v[0])')==x
        assert card.evaluate('e=>e._topologyLayout.nodes.grid_import[0]')==180
        expect(card.locator('[data-view=costs]')).not_to_be_visible()
        for scheme,names in [('abc',['A','B','C']),('rst',['R','S','T']),('ryb',['R','Y','B']),('numeric',['1','2','3']),('iec',['L1','L2','L3'])]:
            select('phaseNaming',scheme)
            for i in range(n):expect(phase(i+1).locator('b')).to_have_text(names[i])
        select('scenario','phase-zero')
        expect(phase(2).locator('.power')).to_have_text('0 W')
        expect(phase(2).locator('small')).to_have_text('0%')
        select('scenario','phase-unbalanced')
        select('availability','phase-unavailable')
        expect(phase(2).locator('.power')).to_have_text('—')
        expect(phase(1).locator('small')).to_have_text('')
        select('availability','phase-missing')
        expect(phase(2).locator('.power')).to_have_text('—')
        select('availability','normal')
        select('phaseMode','calculated')
        select('gridSign','export')
        for i in range(n):expect(phase(i+1).locator('.power')).not_to_have_text('—')
        for daily in ['native','history']:
            select('daily',daily);card.locator('[data-view=today]').click()
            expect(phase(1).locator('.power')).to_contain_text('kWh')
            expect(phase(1).locator('small')).to_contain_text('%')
            if daily=='history':expect(phase(1).locator('.power')).to_contain_text('≈')
            card.locator('[data-view=live]').click()
        for width in ['390','1100']:
            select('width',width)
            for theme in ['dark','light']:
                select('theme',theme)
                expect(phase(n)).to_be_visible()
                assert card.evaluate('''e=>{const v=e.q('.viewport').getBoundingClientRect(),nodes=[...e.shadowRoot.querySelectorAll('[data-node]')].map(n=>n.getBoundingClientRect());return nodes.every(r=>r.left>=v.left-1&&r.right<=v.right+1&&r.bottom<=v.bottom+1)}''')
                card.screenshot(path=str(root/f'phase-{n}-{width}-{theme}.png'))
    select('preset','partialphase')
    expect(phase(2).locator('.power')).to_have_text('N/A')
    expect(phase(1).locator('small')).to_have_text('')
    assert card.locator('[data-flow=load_l2] .particle').evaluate("e=>getComputedStyle(e).display")=='none'
    card.locator('[data-view=today]').click()
    expect(phase(2).locator('.power')).to_have_text('N/A')
    expect(phase(1).locator('small')).to_have_text('')
    card.screenshot(path=str(root/'phase-partial-today.png'))
    select('preset','aggregatephase');expect(card.locator('[data-node]')).to_have_count(2)
    select('phase','2');expect(card.locator('[data-node]')).to_have_count(2)
    select('phaseMonitoring','second');expect(card.locator('[data-node^=load_]')).to_have_count(2)
    expect(phase(1).locator('.power')).to_have_text('N/A')
    select('phase','1');expect(card.locator('[data-node]')).to_have_count(2)
    select('preset','full')
    assert card.evaluate("e=>e._topologyLayout.height===695&&e._topologyLayout.nodes.home[1]===420")
    select('pv','3');expect(card.locator('[data-node=pv3]')).to_be_visible()
    expect(card.locator('[data-node^=load_]')).to_have_count(3)
    assert not errors,errors
    b.close()
    print('PASS: split and three phase, placement, naming, zero/unavailable/missing, partial/aggregate, signs, native/history, themes/viewport, reference geometry, combined PV.')
