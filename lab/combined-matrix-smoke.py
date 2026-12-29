"""Real-browser combined matrix using the local deterministic HA preview.
All 552 explicit cases; representative Lab presets at mobile/desktop and light/dark.
Requires Playwright Chromium. The official hosted frontend is a separate manual test.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import shutil

root=Path(__file__).resolve().parent
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1600,'height':1050},timezone_id='UTC')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'test-lab.html').read_text())
    status=page.locator('#status');expect(status).to_contain_text('Ready',timeout=15000)
    # Exercise the newly exposed controls through the ordinary Lab UI.
    for preset,counts in [('split-totalbattery',(2,0)),('split-threepv',(2,3)),('threephase-solarpartial',(3,2)),('threephase-threepv',(3,3)),('threephase-batteryaggregate',(0,0)),('full',(3,2))]:
        page.locator('#preset').select_option(preset)
        expect(status).to_contain_text('Ready')
        card=page.frame_locator('#frame').locator('ha-energy-topology-card')
        expect(card.locator('[data-node^=load_]')).to_have_count(counts[0])
        expect(card.locator('[data-node^=pv]')).to_have_count(counts[1])
        assert card.evaluate('e=>e.cfg.phases===e.capabilities.phaseCount')
        for width,theme in [('390','dark'),('1100','light')]:
            page.locator('#width').select_option(width);expect(status).to_contain_text('Ready')
            page.locator('#theme').select_option(theme);expect(status).to_contain_text('Ready')
            expect(card.locator('[data-node=home] .power')).to_have_text('2.05 kW')
            card.locator('[data-view=today]').click()
            expect(card.locator('[data-node=home] .power')).to_contain_text('kWh')
            card.locator('[data-view=live]').click()
        if preset=='threephase-solarpartial':
            expect(card.locator('[data-node=load_l2] .power')).to_have_text('N/A')
    # Run every case directly against the actual card in the same HA preview
    # iframe, not against a recreated mock topology. Matrix code changes only
    # deterministic fixture and card configuration, never production source.
    frame=page.locator('#frame').element_handle().content_frame()
    frame.add_script_tag(path=str(root/'matrix-cases.js'))
    count=frame.evaluate('LabMatrix.cases.length');assert count==552
    runner="""async ([start,end,width,theme])=>{
      const card=window.labCard,names={iec:['L1','L2','L3'],abc:['A','B','C'],rst:['R','S','T'],ryb:['R','Y','B'],numeric:['1','2','3']};
      const check=(condition,message)=>{if(!condition)throw Error(message)};
      const read=(id,sel='.power')=>card.q('[data-node='+id+'] '+sel).textContent.trim();
      const layout=()=>{card.transform();const v=card.q('.viewport').getBoundingClientRect();
        const nodes=[...card.shadowRoot.querySelectorAll('[data-node]')].map(n=>n.getBoundingClientRect());
        check(v.width>0&&v.height>0,'zero viewport');
        check(nodes.every(r=>r.width>0&&r.height>0&&r.left>=v.left-1&&r.right<=v.right+1&&r.bottom<=v.bottom+1&&r.top>=v.top-1),'node outside viewport');
        for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){const a=nodes[i],b=nodes[j];check(Math.hypot(a.x+a.width/2-b.x-b.width/2,a.y+a.height/2-b.y-b.height/2)>=a.width/2+b.width/2-1,'node overlap')}
      };
      const wait=()=>new Promise(r=>requestAnimationFrame(r));
      const text=(n,estimate=false)=>(estimate?'≈ ':'')+Number(n).toFixed(2)+' kWh';
      for(const {id,options,monitored} of LabMatrix.cases.slice(start,end)){
        try{
          const o={...options,width:String(width),theme},f=LabFixtures.create(o);Date.now=()=>f.now;document.body.classList.toggle('dark',theme==='dark');
          const setup=c=>{card.h=null;card.setConfig(c);card.view='live';card.hass=f.hass};
          setup(f.cfg);await wait();layout();
          const pv=+o.pv,solar=pv>0||o.solar,phase=+o.phase,show=phase>1&&monitored.length>0;
          check(card.shadowRoot.querySelectorAll('[data-node]').length===2+(solar?1:0)+(o.battery?1:0)+(pv>1?pv:0)+(show?phase:0),'wrong hardware count');
          check(read('home')==='2.05 kW','wrong live Home');
          if(solar)check(read('solar')==='1.48 kW','wrong aggregate solar');
          if(o.battery)check(read('battery')==='↓ 320 W','wrong battery direction/value');
          if(show)for(let i=1;i<=phase;i++){
            check(read('load_l'+i,'b')===names[o.phaseNaming][i-1],'wrong phase label');
            if(!monitored.includes(i))check(read('load_l'+i)==='N/A','unmonitored phase missing placeholder');
          }
          card.q('[data-view=today]').click();await wait();layout();
          check(read('home')===text(f.states['sensor.demo_home_daily'].state),'wrong native Today Home');
          if(solar)check(read('solar')===text(f.states['sensor.demo_solar_daily'].state),'wrong native Today Solar');
          // History mode uses the production asynchronous Recorder path.
          setup(LabFixtures.config({...o,daily:'history'}));
          card.q('[data-view=today]').click();
          for(let i=0;i<300&&card.historyRequest;i++)await new Promise(r=>setTimeout(r,10));
          check(!card.historyRequest&&card.history&&!card.historyError,'history request failed');
          await wait();layout();
          check(read('home')===text(card.history.total.home,true),'wrong history Today Home');
          check(Math.abs(card.history.total.home-Number(f.states['sensor.demo_home_daily'].state))<.0001,'native/history Home mismatch');
          if(solar)check(read('solar')===text(card.history.total.solar,true),'wrong history Today Solar');
          if(show)for(let i=1;i<=phase;i++)if(!monitored.includes(i))check(read('load_l'+i)==='N/A','history placeholder changed');
          check([...card.shadowRoot.querySelectorAll('.particle')].every(n=>getComputedStyle(n).display==='none'),'Today animation visible');
        }catch(e){throw Error(id+': '+e.message)}
      }
      return end-start;
    }"""
    done=0
    for start in range(0,count,24):
        end=min(start+24,count)
        width=390 if (start//24)%2 else 1100
        theme='dark' if width==390 else 'light'
        page.locator('#frame').evaluate('(e,w)=>e.style.width=w+"px"',width)
        done+=frame.evaluate(runner,[start,end,width,theme])
        print(f'Browser matrix {done}/{count}',flush=True)
    assert done==552
    assert not errors,errors
    browser.close()
    print('PASS: all explicit hardware combinations and mixed Lab presets in the actual local HA-style browser preview, Live/native/history Today, responsive bounds and themes.')
