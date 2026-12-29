from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(viewport={'width':390,'height':900},timezone_id='UTC');page.set_content((root/'test-lab.html').read_text());expect(page.locator('#status')).to_contain_text('Ready',timeout=15000);card=page.frame_locator('#frame').locator('ha-energy-topology-card');labels=[f'{h:02}:00' for h in range(0,24,3)]
 for node in ['grid_import','solar','battery','home']:
  card.locator('[data-node='+node+']').click();expect(card.locator('.power-chart')).to_be_visible();assert card.locator('.power-chart .time-axis-label').all_text_contents()==labels,node
  if node=='battery':
   expect(card.locator('.schedule-chart')).to_be_visible();assert card.locator('.schedule-label').first.evaluate('e=>getComputedStyle(e).fontWeight')=='400';card.locator('.details').screenshot(path=str(root/'r4-battery-mobile.png'))
  card.locator('[data-close]').click()
 card.locator('[data-view=costs]').click();expect(card.locator('[data-chart=tariff]')).to_be_visible();assert card.locator('[data-chart=tariff] .time-axis-label').all_text_contents()==labels
 print('PASS: all four power charts and tariff axis; schedule label hierarchy');b.close()
