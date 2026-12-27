"""Packs the page into one file that opens without the internet: python3 build-offline.py nunito.woff2 out.html [--app]
With --app the nature loops stay out: the iPhone app has the mp3 files in its bundle"""
import base64,re,sys,pathlib
here=pathlib.Path(__file__).parent; font,out=sys.argv[1:3]; app='--app' in sys.argv; h=(here/'index.html').read_text()
face='<style>@font-face{font-family:Nunito;font-weight:600 800;src:url(data:font/woff2;base64,%s) format("woff2")}</style>'%base64.b64encode(open(font,'rb').read()).decode()
h,n=re.subn(r'<link rel="stylesheet" href="https://fonts[^>]*>',lambda m:face,h); assert n==1
tag='<script src="nature.js" async></script>\n'; assert h.count(tag)==1; h=h.replace(tag,'' if app else tag.replace(' async',''))
tag='<script src="paint.js"></script>'; assert h.count(tag)==1; h=h.replace(tag,tag+''.join('\n<script src="%s"></script>'%p.name for p in sorted(here.glob('paint-*.js'))))
for f in ('calm.js','art.js','paint.js',*(p.name for p in sorted(here.glob('paint-*.js'))),'looks.js','show.js','pictures.js','native.js','samples.js','sound.js','app.js')+(() if app else ('nature.js',)):
    tag='<script src="%s"></script>'%f; assert h.count(tag)==1; h=h.replace(tag,'<script>\n'+(here/f).read_text().replace('</script','<\\/script')+'</script>')
assert 'https://' not in h, 'still loads something from the network'
pathlib.Path(out).write_text(h); print(out,len(h)//1024,'KB')
