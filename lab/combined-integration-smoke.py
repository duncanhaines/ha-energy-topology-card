"""Browser acceptance for v0.7.3e / Lab v0.18. Deterministic local HA adapter,
NOT the genuine hosted HA frontend. Requires a working Chromium."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which("chromium") or None,args=["--no-sandbox"])
    page=browser.new_page(viewport={"width":1600,"height":1050},timezone_id="UTC")
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.set_content((root/"test-lab.html").read_text())
    status=page.locator("#status")
    expect(status).to_contain_text("Ready",timeout=15000)
    frame=page.locator("#frame").element_handle().content_frame()
    frame.add_script_tag(path=str(root/"matrix-cases.js"))
    frame.add_script_tag(path=str(root/"combined-integration-cases.js"))
    runner="""async ([start,end,width,theme])=>{
      const card=window.labCard,oldNow=Date.now;
      const combos=LabMatrix.representative.flatMap(hardware=>LabIntegrationMatrix.profiles.map(profile=>({hardware,profile})));
      const check=(ok,msg)=>{if(!ok)throw Error(msg)};
      const wait=()=>new Promise(r=>requestAnimationFrame(r));
      const settle=async()=>{for(let i=0;i<100&&(card._costStatsToken||card._costRawToken||card._costExportRawToken);i++)await wait();check(!card._costStatsToken&&!card._costRawToken&&!card._costExportRawToken,'pending Recorder')};
      const inspect=()=>card.q('.costs').querySelector('[data-inspect=tariff]');
      try{
        for(const {hardware,profile} of combos.slice(start,end)){
          try{
            const o={...hardware.options,...profile.options,width:String(width),theme},f=LabFixtures.create(o),exportHardware=+o.pv>0||o.solar||o.battery;
            Date.now=()=>f.now;document.body.classList.toggle('dark',theme==='dark');
            card.h=null;card.setConfig(f.cfg);card.view='live';card.hass=f.hass;await wait();
            check(card.q('[data-node=home] .power').textContent.trim()==='2.05 kW','wrong live Home');
            const nodes=card.shadowRoot.querySelectorAll('[data-node]').length;
            const expectedVisible=profile.visible!==false&&(!profile.exportOnly||exportHardware);
            const costButton=card.q('[data-view=costs]');
            check(costButton.hidden===!expectedVisible,'wrong Costs visibility');
            if(expectedVisible){
              costButton.click();await settle();await wait();
              const m=card.costModel();
              check(m.import.intervals.length===profile.counts[0]&&m.export.intervals.length===profile.counts[1],'wrong published rate count');
              const chart=card.q('.costs').querySelector('[data-chart=tariff]');
              if(chart){
                check(chart.getBoundingClientRect().width>0,'zero-width tariff');
                chart.focus();chart.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));check(inspect()?.textContent.includes('Unit rate'),'inspector absent');
                chart.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));check(inspect()?.textContent.includes('Unit rate'),'inspector after arrow-left absent');
              }
              card.q('[data-view=live]').click();await wait();
              check(card.shadowRoot.querySelectorAll('[data-node]').length===nodes,'hardware changed on return from Costs');
            }
            card.q('[data-view=today]').click();await wait();
            check(card.q('[data-node=home] .power').textContent.includes('kWh'),'wrong Today Home');
            card.q('[data-view=live]').click();await wait();
            check(card.q('[data-node=home] .power').textContent.trim()==='2.05 kW','wrong restored Home');
          }catch(e){throw Error(hardware.id+' / '+profile.id+': '+e.message)}
        }
      }finally{Date.now=oldNow}
      return end-start;
    }"""
    n=frame.evaluate("LabMatrix.representative.length*LabIntegrationMatrix.profiles.length")
    for start in range(0,n,20):
        frame.evaluate(runner,[start,min(start+20,n),1100,"light"])
    page.locator("#width").select_option("390")
    expect(status).to_contain_text("Ready")
    # The Lab reloads its preview on width changes; reattach test descriptors.
    frame=page.locator("#frame").element_handle().content_frame()
    frame.add_script_tag(path=str(root/"matrix-cases.js"))
    frame.add_script_tag(path=str(root/"combined-integration-cases.js"))
    for start in [0,14,29,58,87,116,145,174,203,232,247]:
        frame.evaluate(runner,[start,min(start+3,n),390,"dark"])
    assert not errors,errors
    browser.close()
    print(f"PASS: {n} combined desktop scenes plus representative narrow/dark scenes")
