"""Packs the nature/ loops into nature-<name>.js for the web page, one file each (the iPhone app reads the mp3 files themselves)"""
import base64,pathlib
here=pathlib.Path(__file__).parent
for p in sorted((here/'nature').glob('*.mp3')):
    f=here/f'nature-{p.stem}.js'; f.write_text(f"(window.NATURE_D||(window.NATURE_D={{}})).{p.stem}='{base64.b64encode(p.read_bytes()).decode()}';\n"); print(f.name,f.stat().st_size//1024,'KB')
