#!/bin/bash
# Builds the app for the iPhone simulator, starts it, colors a little with a scripted finger, restarts it and looks
# whether the drawing is still there. Leaves /tmp/shimmer.png. Every result line starts with CHECK.
cd "$(dirname "$0")"
ID=com.uliana.shimmer
xcodebuild -project Shimmer.xcodeproj -scheme Shimmer -configuration Release -sdk iphonesimulator \
  -destination "generic/platform=iOS Simulator" -derivedDataPath /tmp/sim CODE_SIGNING_ALLOWED=NO build > /tmp/sim-build.log 2>&1
if [ $? -ne 0 ]; then echo "CHECK build failed"; grep -E "error:" /tmp/sim-build.log | sort -u | head -20 | sed 's/^/CHECK /'; tail -5 /tmp/sim-build.log; exit 1; fi
grep -E "warning:.*\.swift|\.swift.*warning:" /tmp/sim-build.log | sort -u | head -10 | sed 's/^/CHECK /'
APP=/tmp/sim/Build/Products/Release-iphonesimulator/Shimmer.app
test -s "$APP/Web/Shimmer.html" && test -s "$APP/Web/rain.mp3" || { echo "CHECK the game is not inside the app"; exit 1; }
UDID=$(xcrun simctl list devices available -j | python3 -c "
import json,sys,re
d=json.load(sys.stdin)['devices']; ver=lambda r:[int(x) for x in re.findall(r'[0-9]+',r.split('iOS-')[-1])]
r=sorted((r for r in d if 'SimRuntime.iOS-' in r and any('iPhone' in x['name'] for x in d[r])),key=ver)
print(next(x['udid'] for x in d[r[-1]] if 'iPhone' in x['name']) if r else '')")
[ -z "$UDID" ] && { echo "CHECK no iPhone simulator here, built only"; exit 0; }
xcrun simctl boot "$UDID" 2>/dev/null; xcrun simctl bootstatus "$UDID" -b > /dev/null 2>&1
xcrun simctl install "$UDID" "$APP" || { echo "CHECK install failed"; exit 1; }
run(){ # $1: script for the page, prints its answer
  local OUT; OUT="$(xcrun simctl get_app_container "$UDID" $ID data)/tmp/check.txt"; rm -f "$OUT"
  SIMCTL_CHILD_SHIMMER_CHECK="$1" xcrun simctl launch --terminate-running-process "$UDID" $ID > /dev/null || { echo "launch failed"; return 1; }
  for i in $(seq 1 60); do [ -s "$OUT" ] && { cat "$OUT"; return 0; }; sleep 2; done; echo "no answer in 2 minutes"; return 1; }
A=$(run "
const wait=ms=>new Promise(r=>setTimeout(r,ms)); LC.open(0); await wait(1200);
const c=document.getElementById('c'),b=c.getBoundingClientRect(),ev=(t,x,y)=>c.dispatchEvent(new PointerEvent(t,{pointerId:5,clientX:b.left+b.width*x,clientY:b.top+b.height*y,bubbles:true,cancelable:true}));
for(const y of [.24,.27]){ ev('pointerdown',.2,y); for(let i=0;i<40;i++){ ev('pointermove',.2+i*.015,y); await wait(16); } ev('pointerup',.8,y); await wait(300); }
Sound.setBack('rain',0); await wait(4000); let f=0; const t=performance.now(); while(performance.now()-t<2000){ await new Promise(requestAnimationFrame); f++; }
const g=c.getContext('webgl2'); return JSON.stringify({painted:LC.V.filter(v=>v).length,shell:Native.on,sound:Sound.ctx?Sound.ctx.state:'none',nature:Sound.now,frames:Math.round(f/2),gl:g?g.getError():'lost',font:document.fonts.check('800 15px Nunito')});")
echo "CHECK first start $A"
sleep 2; xcrun simctl io "$UDID" screenshot /tmp/shimmer.png > /dev/null 2>&1
B=$(run "LC.open(0); await new Promise(r=>setTimeout(r,800)); return JSON.stringify({painted:LC.V.filter(v=>v).length});")
echo "CHECK after a restart $B"
xcrun simctl shutdown "$UDID" > /dev/null 2>&1
python3 - "$A" "$B" <<'P'
import json,sys
try: a,b=json.loads(sys.argv[1]),json.loads(sys.argv[2])
except Exception: print('CHECK FAILED: no answer from the page'); sys.exit(1)
ok=a['painted']>500 and a['shell'] and a['gl']==0 and b['painted']==a['painted']
print('CHECK passed' if ok else 'CHECK FAILED'); sys.exit(0 if ok else 1)
P
