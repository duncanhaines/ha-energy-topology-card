"""Build one self-contained test page from the same static assets as GitHub Pages."""
import base64, html
from pathlib import Path
root=Path(__file__).resolve().parent
read=lambda n:(root/n).read_text(encoding='utf-8')
script=lambda text:'<script>'+text.replace('</script','<\\/script')+'</script>'
# No need for a real local server in standalone mode: ordinary scripts can load the
# exact bundled JS from a data URL. Keep the original order in official mode.
card_data='data:text/javascript;base64,'+base64.b64encode((root/'ha-energy-topology-card.js').read_bytes()).decode('ascii')
preview=read('preview.html')
preview=preview.replace('<script src="fixtures.js"></script>',script(read('fixtures.js')))
preview=preview.replace('<script src="preview.js"></script>',script(read('preview.js').replace("s.src='ha-energy-topology-card.js'",'s.src='+repr(card_data))))
index=read('index.html').replace('<link rel="stylesheet" href="lab.css">','<style>'+read('lab.css')+'</style>')
index=index.replace('src="preview.html"','srcdoc="'+html.escape(preview,quote=True)+'"')
for name in ('fixtures.js','lab.js'):
    index=index.replace(f'<script src="{name}"></script>',script(read(name)))
(root/'test-lab.html').write_text(index+'\n<!-- '+read('MDI-ICON-LICENSE.txt')+' -->\n',encoding='utf-8')
