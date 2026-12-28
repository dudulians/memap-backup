"""Packs the page into one file that opens without the internet: python3 build-offline.py nunito.woff2 out.html [--app]
With --app the nature loops and the paintings stay out: the iPhone app has the files next to the page and opens a painting
only with its picture, or all of them would sit in the phone's memory"""
import base64,re,sys,pathlib
here=pathlib.Path(__file__).parent; font,out=sys.argv[1:3]; app='--app' in sys.argv; h=(here/'index.html').read_text()
face='<style>@font-face{font-family:Nunito;font-weight:600 800;src:url(data:font/woff2;base64,%s) format("woff2")}</style>'%base64.b64encode(open(font,'rb').read()).decode()
h,n=re.subn(r'<link rel="stylesheet" href="https://fonts[^>]*>',lambda m:face,h); assert n==1
tag='<script src="nature.js" async></script>\n'; assert h.count(tag)==1; h=h.replace(tag,'' if app else tag.replace(' async',''))
tag='<script src="looks.js"></script>'; assert h.count(tag)==1; paints=[] if app else sorted(p.name for p in here.glob('paint-*.js')); h=h.replace(tag,''.join('<script src="%s"></script>\n'%p for p in paints)+tag)
h=h.replace('<script src="show-pals.js" async>','<script src="show-pals.js">')
for f in ('calm.js','art.js','paint.js',*paints,'pals.js','looks.js','show.js','show-first.js','show-pals.js','pictures.js','native.js','samples.js','sound.js','app.js')+(() if app else ('nature.js',)):
    tag='<script src="%s"></script>'%f; assert h.count(tag)==1 # the pals are optional
    if f in ('pals.js','show-first.js','show-pals.js') and not (here/f).exists(): h=h.replace(tag,''); continue
    h=h.replace(tag,'<script>\n'+(here/f).read_text().replace('</script','<\\/script')+'</script>')
assert 'https://' not in h, 'still loads something from the network'
pathlib.Path(out).write_text(h); print(out,len(h)//1024,'KB')
