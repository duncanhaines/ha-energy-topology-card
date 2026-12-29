"""Real-browser verification of the exact v0.7.4d Lab. Requires Chromium."""
from pathlib import Path
import re,shutil
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parent
presets={
    'brown_black_grey':['brown','black','grey'],'red_yellow_blue':['red','yellow','blue'],
    'black_red_blue':['black','red','blue'],'red_black_blue':['red','black','blue'],
    'red_white_blue':['red','white','blue'],'yellow_green_red':['yellow','green','red']
}
shades={'brown':['#795548','#C08C71'],'black':['#212121','#E1E1E1'],'grey':['#656D76','#9299A3'],
        'red':['#B94248','#F08085'],'yellow':['#957000','#EBC552'],'blue':['#326AAB','#80B4F0'],
        'white':['#697580','#F1F1F0'],'green':['#2E7B51','#73CA92']}
def rgb(h):return 'rgb('+', '.join(str(int(h[i:i+2],16)) for i in (1,3,5))+')'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    page=b.new_page(viewport={'width':1600,'height':1080},timezone_id='UTC')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'test-lab.html').read_text())
    status=page.locator('#status')
    card=page.frame_locator('#frame').locator('ha-energy-topology-card')
    def ready():expect(status).to_contain_text('Ready',timeout=15000)
    def select(id,value):
        page.locator('#'+id).select_option(value);ready()
    def phase(i):return card.locator('[data-node=load_l'+str(i)+']')
    def check(preset,theme,count):
        for i,k in enumerate(presets[preset][:count],1):
            colour=rgb(shades[k][theme=='dark'])
            expect(phase(i).locator('.power')).to_have_css('color',colour)
            expect(card.locator('[data-flow=load_l'+str(i)+'] .edge')).to_have_css('stroke',colour)
            expect(card.locator('[data-flow=load_l'+str(i)+'] .particle')).to_have_css('fill',colour)
            expect(phase(i).locator('.node-gauge .arc').first).to_have_css('stroke',colour)
        expect(card.locator('[data-node=home] .power')).to_have_css('color',rgb('#C4C4C4' if theme=='dark' else '#555555'))
    ready()
    for width,theme in [('1100','light'),('390','dark')]:
        select('width',width);select('theme',theme)
        for preset in presets:
            select('phaseColours',preset)
            card.locator('[data-view=live]').click()
            check(preset,theme,3)
            card.locator('[data-view=today]').click()
            check(preset,theme,3)
        select('phaseColours','red_yellow_blue');select('phaseNaming','abc')
        expect(phase(1).locator('b')).to_have_text('A')
        expect(phase(2).locator('b')).to_have_text('B')
        select('phase','2')
        card.locator('[data-view=live]').click()
        expect(phase(3)).to_have_count(0)
        check('red_yellow_blue',theme,2)
        select('phase','3');select('phaseMonitoring','outer')
        expect(phase(2).locator('.power')).to_have_text('N/A')
        expect(card.locator('[data-flow=load_l2] .particle')).not_to_be_visible()
        select('phaseMonitoring','none')
        expect(page.locator('#phaseColours')).to_be_disabled()
        expect(phase(1)).to_have_count(0)
        page.locator('#reset').click();ready()
    # Confirm the small previous Lab-only selector issue is resolved.
    select('scenario','grid-idle')
    expect(page.locator('#time')).to_have_value('13:30')
    assert not errors,errors
    b.close()
    print('PASS: six palettes, actual colours, two themes/widths, Live/Today, labels, split/partial/aggregate and grid-idle')
