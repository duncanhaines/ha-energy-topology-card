from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import shutil
root=Path(__file__).resolve().parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox']); page=b.new_page(viewport={'width':1500,'height':1000},timezone_id='UTC'); errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content((root/'test-lab.html').read_text()); status=page.locator('#status'); expect(status).to_contain_text('Ready',timeout=15000); card=page.frame_locator('#frame').locator('ha-energy-topology-card')
 for enabled,installed in [(False,True),(True,False),(True,True)]:
  page.locator('#predbatInstalled').set_checked(installed);page.locator('#predbat').set_checked(enabled);expect(status).to_contain_text('Ready');card.locator('[data-view=today]').click()
  for node in ['grid_import','solar','home','battery']:
   card.locator('[data-node='+node+']').click(); t=card.locator('.power-inspect');expect(t).to_be_visible();page.wait_for_timeout(350)
   if not (enabled and installed):
    expect(t).to_have_class('cost-inspect power-inspect actual-only');expect(t).to_have_css('min-height','0px');expect(t.locator('.forecast-comparison')).to_have_count(0)
   else:
    expect(t).to_have_css('min-height','110px')
   card.locator('[data-close]').click()
 page.locator('#preset').select_option('total');expect(status).to_contain_text('Ready');card.locator('[data-view=today]').click();card.locator('[data-node=grid_import]').click();expect(card.locator('.power-inspect')).to_have_css('min-height','0px');page.wait_for_timeout(400);card.locator('.details').screenshot(path=str(root/'total-solar-grid-detail.png'));assert not errors,errors
 print('PASS: all four panels compact with disabled or missing Predbat; forecast height retained with data; Total solar Grid detail compact.')
 b.close()
