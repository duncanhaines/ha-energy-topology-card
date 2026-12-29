"""Real browser check for topology accessibility names and grid-only warning visibility."""
import re, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
root = Path(__file__).resolve().parent
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium') or None, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1500, 'height': 1000})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_content((root/'test-lab.html').read_text())
    card = page.frame_locator('#frame').locator('ha-energy-topology-card')
    def ready():
        expect(page.locator('#status')).to_contain_text('Ready', timeout=15000)
    def select(key, value):
        page.locator('#'+key).select_option(value)
        ready()
    ready()
    card.locator('[data-view=live]').click()
    expect(card.get_by_role('button', name=re.compile(r'^Grid, Importing 250 W'))).to_be_visible()
    expect(card.get_by_role('button', name=re.compile(r'^Battery, Discharging 320 W, State of charge 66 percent'))).to_be_visible()
    expect(card.get_by_role('img', name='Solar string 1, Generation 740 W')).to_be_visible()
    expect(card.get_by_role('img', name=re.compile('Phase L1, Load 943 W'))).to_be_visible()
    select('scenario','export')
    card.locator('[data-view=live]').click()
    expect(card.get_by_role('button', name=re.compile(r'^Grid, Exporting 3.7 kW'))).to_be_visible()
    card.locator('[data-view=today]').click()
    expect(card.get_by_role('button', name=re.compile(r'^Grid, Imported today .+ kWh, Exported today .+ kWh'))).to_be_visible()
    expect(card.locator('[data-node][aria-live], [data-node] [aria-live]')).to_have_count(0)
    select('preset','minimal')
    select('availability','unavailable')
    card.locator('[data-view=live]').click()
    expect(card.get_by_role('button', name=re.compile(r'^Grid, Power unavailable'))).to_be_visible()
    card.get_by_role('button', name=re.compile(r'^Home,')).click()
    expect(card.locator('.grid-only-diagnostics')).to_contain_text('Power balance unavailable')
    expect(card.locator('.grid-only-diagnostics')).to_be_visible()
    # Switch the existing fixture, without changing production markup.
    select('availability','normal')
    card.locator('[data-view=live]').click()
    card.get_by_role('button', name=re.compile(r'^Home,')).click()
    expect(card.locator('.grid-only-diagnostics')).to_have_count(0)
    assert not errors, errors
    browser.close()
print('PASS: browser accessible names, read-only graphic roles and grid-only Home warning/recovery.')
