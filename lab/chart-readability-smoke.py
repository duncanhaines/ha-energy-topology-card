"""Real-browser r2 smoke (requires Chromium; separate from DOM-double checks)."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    context=browser.new_context(viewport={'width':1600,'height':1080},timezone_id='Europe/London')
    page=context.new_page()
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'test-lab.html').read_text())
    card=page.frame_locator('#frame').locator('ha-energy-topology-card')
    def ready():expect(page.locator('#status')).to_contain_text('Ready',timeout=15000)
    def select(key,value):page.locator('#'+key).select_option(value);ready()
    def check_axes(chart):
        assert chart.evaluate("""svg=>{
          const frame=svg.getBoundingClientRect(), labs=[...svg.querySelectorAll('.time-axis-label')].map(el=>el.getBoundingClientRect());
          return labs.every((b,i)=>b.left>=frame.left-1&&b.right<=frame.right+1&&(!i||b.left>=labs[i-1].right-1));
        }"""),'Actual rendered time-axis text overlaps or clips'
    ready()
    for theme in ['light','dark']:
        select('theme',theme)
        for width in ['280','390','1100']:
            select('width',width);select('integrationCase','generic-quarter-hour')
            card.locator('[data-view=costs]').click()
            graph=card.locator('[data-chart=tariff]')
            expect(graph).to_have_attribute('data-count','96')
            check_axes(graph)
            region=card.locator('.chart-selection-status')
            expect(region).to_have_attribute('role','status')
            before=region.text_content()
            step=card.locator('[data-chart-step=tariff-next]')
            if step.get_attribute('aria-disabled')=='true':step=card.locator('[data-chart-step=tariff-prev]')
            step.click()
            expect(region).not_to_have_text(before or '')
            announced=region.text_content()
            graph.hover(position={'x':20,'y':40})
            expect(region).to_have_text(announced)
    select('width','390');select('integrationCase','generic-dst-autumn')
    page.locator('#time').fill('00:30');ready()
    select('panelCase','schedule-dst-repeat')
    card.locator('[data-view=live]').click();card.locator('[data-node=battery]').click()
    inspect=card.locator('.schedule-inspect')
    expect(inspect).to_contain_text('01:00 BST–01:30 BST')
    card.locator('[data-chart-step=schedule-next]').click()
    expect(inspect).to_contain_text('01:00 GMT–01:30 GMT')
    check_axes(card.locator('.schedule-chart'))
    assert not errors,errors
    context.close();browser.close()
print('PASS: actual chart SVG text boxes, explicit selection live region, DST plan labels, themes and widths.')
