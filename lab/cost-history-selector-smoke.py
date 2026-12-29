"""Real browser coverage of r3 selector, scaling, keyboard, single-source and wording."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import shutil
root=Path(__file__).resolve().parent
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    page=b.new_page(viewport={'width':1500,'height':1000},timezone_id='UTC')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'test-lab.html').read_text())
    card=page.frame_locator('#frame').locator('ha-energy-topology-card')
    def ready(): expect(page.locator('#status')).to_contain_text('Ready',timeout=15000)
    def select(key,value): page.locator('#'+key).select_option(value);ready()
    def costs(): card.locator('[data-view=costs]').click()
    history=card.locator('[data-chart=history]')
    inspect=card.locator('[data-inspect=history]')
    def mode(k): return card.locator('[data-cost-history='+k+']')
    def bar_heights(color):
        return history.evaluate("(e,c)=>[...e.querySelectorAll('rect')].filter(r=>r.getAttribute('fill')===c).map(r=>Number(r.getAttribute('height')))",color)
    imp='var(--energy-grid-consumption-color,#488fc2)'
    exp='var(--energy-grid-return-color,#8359bb)'
    ready()
    for width,theme in [('1100','light'),('390','dark')]:
        select('width',width);select('theme',theme);select('integrationCase','normal')
        costs();expect(mode('combined')).to_have_attribute('aria-pressed','true')
        expect(history).to_be_visible()
        expect(inspect).to_contain_text('Import');expect(inspect).to_contain_text('Export credit')
        old=max(bar_heights(exp))
        history.focus();history.press('ArrowLeft')
        date=inspect.locator('.cost-inspect-title b').first.inner_text()
        mode('export').focus();mode('export').press('Enter')
        expect(mode('export')).to_have_attribute('aria-pressed','true')
        expect(mode('export')).to_be_focused()
        assert not bar_heights(imp)
        assert max(bar_heights(exp))>old
        expect(inspect.locator('.cost-inspect-title b').first).to_have_text(date)
        expect(inspect).not_to_contain_text('Import')
        expect(inspect).not_to_contain_text(' net')
        expect(inspect).to_contain_text('Export credit')
        mode('import').click()
        expect(mode('import')).to_have_attribute('aria-pressed','true')
        assert not bar_heights(exp)
        expect(inspect).not_to_contain_text('Export credit')
        expect(inspect).to_contain_text('Import')
        mode('combined').click()
        expect(inspect).to_contain_text('Import');expect(inspect).to_contain_text('Export credit')
        assert card.locator('.costs').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        for scenario,label in [('import-cost-only','Import'),('export-cost-only','Export credit')]:
            select('integrationCase',scenario)
            costs();expect(history).to_be_visible();expect(mode('combined')).to_have_count(0);expect(inspect).to_contain_text(label)
        select('integrationCase','normal')
        card.locator('[data-view=live]').click()
        card.locator('[data-node=battery]').click()
        expect(card.locator('.details')).to_contain_text('Predicted empty')
        expect(card.locator('.details')).to_contain_text('Not expected')
        expect(card.locator('.details')).not_to_contain_text('Predicted empty at')
        card.locator('[data-close]').click()
    assert not errors,errors
    b.close()
    print('PASS: desktop/mobile, mode-specific scaling, focus, pointer/keyboard inspection, availability and battery wording.')
