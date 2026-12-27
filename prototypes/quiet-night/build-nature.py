"""Packs the nature/ loops into nature.js for the web page (the iPhone app reads the mp3 files themselves)"""
import base64,json,pathlib
here=pathlib.Path(__file__).parent
(here/'nature.js').write_text('const NATURE_D='+json.dumps({p.stem:base64.b64encode(p.read_bytes()).decode() for p in sorted((here/'nature').glob('*.mp3'))})+';\n'); print((here/'nature.js').stat().st_size//1024,'KB')
