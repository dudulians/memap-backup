#!/bin/bash
# Builds the app for the iPhone simulator, starts it, colors a little with a scripted finger, restarts it and looks
# whether the drawing is still there. Leaves /tmp/shimmer.png. Every result line starts with CHECK.
cd "$(dirname "$0")"
ID=com.uliana.comfycanvas
# an iPhone that this Xcode can build for: the newest one; if the chosen Xcode has none, another installed Xcode may
phone(){ xcodebuild -project Shimmer.xcodeproj -scheme Shimmer -showdestinations 2>/dev/null | python3 -c "
import re,sys
t=sys.stdin.read().split('Ineligible')[0]
d=[(tuple(int(x) for x in m[2].split('.')),m[1]) for m in re.finditer(r'platform:iOS Simulator,.*?id:([0-9A-F-]{36}), OS:([0-9.]+), name:iPhone',t)]
print(max(d)[1] if d else '')"; }
# (a fresh machine sometimes needs a minute before it knows its simulators, so ask again)
for n in 1 2 3; do unset DEVELOPER_DIR; UDID=$(phone)
if [ -z "$UDID" ]; then for X in $(ls -d /Applications/Xcode*.app 2>/dev/null | sort -rV); do
  export DEVELOPER_DIR="$X/Contents/Developer"; UDID=$(phone); [ -n "$UDID" ] && break; done; fi
  [ -n "$UDID" ] && break; xcrun simctl list devices > /dev/null 2>&1; sleep 25; done
echo "CHECK $(xcodebuild -version | tr '\n' ' ') iPhone ${UDID:-none}"
if [ -z "$UDID" ]; then
  echo "CHECK Xcodes: $(ls -d /Applications/Xcode*.app | tr '\n' ' ')"; echo "CHECK runtimes: $(xcrun simctl list runtimes | tr '\n' ';' | cut -c1-600)"; unset DEVELOPER_DIR
  echo "CHECK destinations: $(xcodebuild -project Shimmer.xcodeproj -scheme Shimmer -showdestinations 2>&1 | tr '\n' ';' | tail -c 900)"; exit 1; fi
xcodebuild -project Shimmer.xcodeproj -scheme Shimmer -configuration Release -sdk iphonesimulator \
  -destination "id=$UDID" -derivedDataPath /tmp/sim CODE_SIGNING_ALLOWED=NO build > /tmp/sim-build.log 2>&1
if [ $? -ne 0 ]; then echo "CHECK build failed"; grep -E "error:" /tmp/sim-build.log | sort -u | head -6 | sed 's/^/CHECK /'; tail -5 /tmp/sim-build.log; exit 1; fi
grep -E "warning:.*\.swift|\.swift.*warning:" /tmp/sim-build.log | sort -u | head -3 | sed 's/^/CHECK /'
APP=/tmp/sim/Build/Products/Release-iphonesimulator/Shimmer.app
test -s "$APP/Web/Shimmer.html" && test -s "$APP/Web/rain.mp3" && test -s "$APP/Web/paint-kyoto.js" || { echo "CHECK the game is not inside the app"; exit 1; }
xcrun simctl boot "$UDID" 2>/dev/null; xcrun simctl bootstatus "$UDID" -b > /dev/null 2>&1
xcrun simctl install "$UDID" "$APP" || { echo "CHECK install failed"; exit 1; }
run(){ # $1: script for the page, prints its answer
  local OUT; OUT="$(xcrun simctl get_app_container "$UDID" $ID data)/tmp/check.txt"; rm -f "$OUT"
  SIMCTL_CHILD_SHIMMER_CHECK="$1" xcrun simctl launch --terminate-running-process "$UDID" $ID > /dev/null || { echo "launch failed"; return 1; }
  for i in $(seq 1 60); do [ -s "$OUT" ] && { cat "$OUT"; return 0; }; sleep 2; done; echo "no answer in 2 minutes"; return 1; }
A=$(run "
const wait=ms=>new Promise(r=>setTimeout(r,ms)),n=PICS.findIndex(p=>p.art==='kyoto'); LC.open(n); for(let i=0;i<100&&!(LC.pic&&LC.pic.art==='kyoto');i++) await wait(200); await wait(1200);
const ask=document.getElementById('blank'); if(ask.offsetParent) ask.click(); await wait(800);
const c=document.getElementById('c'),b=c.getBoundingClientRect(),ev=(t,x,y)=>c.dispatchEvent(new PointerEvent(t,{pointerId:5,clientX:b.left+b.width*x,clientY:b.top+b.height*y,bubbles:true,cancelable:true}));
// moves at once: on a slow machine a finger that rests would count as a long press, which zooms
for(const y of [.24,.27]){ ev('pointerdown',.2,y); ev('pointermove',.26,y); for(let i=0;i<40;i++){ ev('pointermove',.2+i*.015,y); await wait(16); } ev('pointerup',.8,y); await wait(300); }
Sound.setBack('rain',0); await wait(4000); let f=0; const t=performance.now(); while(performance.now()-t<2000){ await new Promise(requestAnimationFrame); f++; }
const g=c.getContext('webgl2'); return JSON.stringify({painted:LC.V.filter(v=>v).length,painting:!!ART.kyoto.p,shell:Native.on,sound:Sound.ctx?Sound.ctx.state:'none',nature:Sound.now,frames:Math.round(f/2),gl:g?g.getError():'lost',font:document.fonts.check('800 15px Nunito'),title:document.title,deep:LC.deep});")
echo "CHECK first start $A"
B=$(run "LC.open(PICS.findIndex(p=>p.art==='kyoto')); for(let i=0;i<100&&!(LC.pic&&LC.V&&LC.V.some(v=>v));i++) await new Promise(r=>setTimeout(r,200)); return JSON.stringify({painted:LC.V.filter(v=>v).length});")
echo "CHECK after a restart $B"
C=$(run "LC.open(PICS.findIndex(p=>p.art==='venice')); for(let i=0;i<100&&!(LC.pic&&LC.pic.art==='venice');i++) await new Promise(r=>setTimeout(r,200)); await new Promise(r=>setTimeout(r,900)); document.getElementById('ready').click(); await new Promise(r=>setTimeout(r,6000)); return 'gl '+document.getElementById('c').getContext('webgl2').getError()+' colored '+LC.V.filter(v=>v).length;")
echo "CHECK already colored: $C"; xcrun simctl io "$UDID" screenshot /tmp/shimmer.png > /dev/null 2>&1
xcrun simctl shutdown "$UDID" > /dev/null 2>&1
python3 - "$A" "$B" <<'P'
import json,sys
try: a,b=json.loads(sys.argv[1]),json.loads(sys.argv[2])
except Exception: print('CHECK FAILED: no answer from the page'); sys.exit(1)
ok=a['painted']>500 and a['painting'] and a['shell'] and a['gl']==0 and b['painted']==a['painted']
print('CHECK passed' if ok else 'CHECK FAILED'); sys.exit(0 if ok else 1)
P
