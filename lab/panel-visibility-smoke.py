"""v0.7.4a real local Lab rendering; does not replace genuine hosted HA preview validation."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent
cases=[
 ("solar-zero","solar","Current hour",False),("solar-unknown","solar","Generation this hour",True),
 ("grid-zero","grid_import","Grid export",False),("grid-micro","grid_import","Grid export",True),
 ("grid-forecast","grid_import","Grid export",True),("grid-unknown","grid_import","Grid export today",True),
 ("export-mode","battery","Next planned export",False),("export-freeze","battery","Next planned export",False),
 ("export-none","battery","Next planned export",True),("export-unknown","battery","Next planned export",True),
 ("export-readonly","battery","Next planned export",True)]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which("chromium") or None,args=["--no-sandbox"])
    page=b.new_page(viewport={"width":1440,"height":1000},timezone_id="UTC")
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.set_content((root/"test-lab.html").read_text())
    status=page.locator("#status")
    def ready():
        expect(status).to_contain_text("Ready",timeout=15000)
    ready()
    for width,theme in [("1100","light"),("390","dark")]:
        page.locator("#width").select_option(width); ready()
        page.locator("#theme").select_option(theme); ready()
        for scenario,node,label,visible in cases:
            page.locator("#preset").select_option("full"); ready()
            page.locator("#panelCase").select_option(scenario); ready()
            card=page.frame_locator("#frame").locator("ha-energy-topology-card")
            card.locator(f"[data-node={node}]").click()
            detail=card.locator(".details"); expect(detail).to_be_visible()
            # Only summary labels, not power chart or inspector text.
            summary=detail.locator(":scope > .fcsection, :scope > .row, :scope > .fcrow")
            assert any(label in x for x in summary.all_text_contents())==visible, (scenario,label,summary.all_text_contents())
            expect(detail.locator(".power-chart")).to_be_visible()
            if node=="battery":
                expect(detail.locator(".schedule-chart")).to_be_visible()
                expect(detail).to_contain_text("Next scheduled charge")
                detail.locator("[data-schedule-hours='48']").click()
                expect(detail.locator("[data-schedule-hours='48']")).to_have_attribute("aria-pressed","true")
            card.locator("[data-close]").click()
    assert not errors,errors
    b.close()
print("PASS: 22 desktop/light and mobile/dark panel visibility and schedule interactions.")
