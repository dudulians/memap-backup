'use strict';
/* Finished examples: what a page can become. For every page: outline [style, width, colour], then "regions: material shade".
   Regions are numbered in the order in which calm.js adds them; a shade is one of the eight or a colour of its own */
const LOOKS=(()=>{ const M={opal:0,glitter:1,dust:2,gold:3,sea:4,sand:5,fur:6,meadow:7,paint:8,wood:10,snow:11,parquet:12,galaxy:13,aurora:14,sky:15};
  /* Parts of the pearl page by their numbers on its map. 'fine': a look by these numbers, not by kin */
  const SHELL={
    psurface:'1',pwater:'2',psand:'3',pcoral:'4,9,20',pstar:'5',plip:'6',pweed:'7,18,19,23,24,25,27,28,30,32,36,45,46,48,49,51,60,65,74,76,80',pfan:'8,10',ppearl:'11',pshell:'12,14,15,16,17,21,22,26,34,35,52',prim:'13',pcone:'29,38,47,61,63,68,79,86,89,91',plow:'31,37,40,41,42,43,44,64',pliprim:'33',pscrim:'39',ppebble:'50,56,72,77,87,92,97,101,104,106',psnail:'53,62,70,78,93,100',pbubble:'54,55,59,81,83,84,85,88,90,94,95,96,98,99,102,103,105,107,108,109,110,111,112,113,114',pscallop:'57,58,66,67,69,71,73,75,82'};
  const T={
  pearl:[[1,0,'fine'],`pwater:paint #348da6|psurface:paint #42a4b9|psand:paint #f9deb3|pweed:paint #56ac99,paint #67b79a,paint #48a197|pcoral:paint #ff998b,paint #ffa18a,paint #fd949a|pfan:paint #ffb58e,paint #ffad94|pshell:paint #ffc9db,paint #ffb8ce|prim:gold #e8b04a|plow:paint #ffaabf,paint #ffc3d2|plip:paint #ffe4e5|pliprim:gold #e8b04a|ppearl:paint #fbf0f0|pcone:paint #ffdba6,paint #ffc997|pscallop:paint #fea3ba,paint #ffb8ca|pscrim:gold #e8b04a|pstar:paint #faca7b|psnail:paint #ffbb95,paint #ffd3a9|ppebble:paint #dbd5f5,paint #d1e5f4|pbubble:paint #adcfec`],
  shell:[[1,0,'fine'],`*:paint own`],
  desert:[[1,0,'fine'],`*:paint own`],
  manta:[[1,0,'fine'],`*:paint own`],
  icecream:[[1,0,'fine'],`*:paint own`],
  ringed:[[1,0,'fine'],`*:paint own`],
  whale:[[1,0,'fine'],`*:paint own`],
  seahorse:[[1,0,'fine'],`*:paint own`],
  cabin:[[1,0,'fine'],`*:paint own`],
  hummer:[[1,0,'fine'],`*:paint own`],
  dolphins:[[1,0,'fine'],`*:paint own`],
  cafe:[[1,0,'fine'],`*:paint own`],
  peafowl:[[1,0,'fine'],`*:paint own`],
  bungalow:[[1,0,'fine'],`*:paint own`],
  milky:[[5,0],`1:galaxy #3a4cd0|2:galaxy #8d84f4|3:galaxy #c99bff|4:galaxy #ffd3ec|5:gold #fff3d6|6-12:gold #fff0cc|13:gold #fff3d6|14:paint #7f74dc|15:paint #4a43a4|16:snow #f2eeff|17:snow #b9b2f2|18:paint #7469d2|19:paint #423b98|20:snow #f2eeff|21:snow #b0a8ee|22:paint #8b80e8|23:paint #4e46ac|24:snow #ffffff|25:snow #c3bcf6|26:paint #211f5c|27:galaxy #6a78ee|28:galaxy #a994fa|29:galaxy #e6b0f6|30:dust #171a4e|31:gold #ff9f5a|32:gold #ffe2a0|33-36:paint #131845|37:dust #10133c|38:dust #0c0f30`],
  lights:[[5,0],`1:aurora #46e8c0|2:aurora #5dffa8|3:aurora #8f8cff|4-9:gold #fff3d0|10,14,18:paint #8ea4e4|11,15,19:paint #4b61ac|12,16,20:snow #ffffff|13,17,21:snow #b8c8f4|22:paint #1f4b5c|23:sea #1b6a8a|24:sea #46d8b4|25:sea #5be8b0|26:snow #dde8ff|27:wood 2|28:snow #ffffff|29:wood 7|30:gold #ffcf70|31,32:gold #ffdf90|33-36:paint #1d4f55|37:snow #eef4ff|38:snow #ffffff`],
  spiral:[[5,0],`1:galaxy #2c3fbe|2:galaxy #4a58d8|3:galaxy #7a6cf0|4,5:galaxy #b79cff|6,7:galaxy #ff9ed2|8,9:galaxy #ffd8f0|10:gold #ffe0a8|11:gold #fff0d0|12:gold #ffffff|13-22:gold #fff0c8|23:opal 1|24:sea 1|25:opal 0|26:gold 1`],
  planets:[[1,0],`1:galaxy #3444c4|2:galaxy #a88cff|3:galaxy #ff9fd0|4:gold #ffdca0|5:opal 0|6:galaxy #3444c4|7:sand #ffc9a0|8:opal 0|9:sand #ff9f8f|10:gold #ffcf8a|11:sand #e98fb0|12:gold #ffdca0|13:opal 0|14:opal 3|15,16:opal 7|17:gold 0|18:sea 1|19:paint #8f7ff0|20:opal 1|21:sea 5|22:opal 5|23:gold #fff0cf|24-33:gold #ffe8b0`],
  golden:[[1,0],`1:gold #ffe6c4|2:sand #ffd9c0|3:opal 4|4:sand #ffcab0|5:gold #ffd98a|6:gold #fff2cf|7:sand #f7b79c|8:opal 0|9:sand #e89a94|10:gold 0|11:sand #d98a92|12:dust #3b2f6e|13:gold #f3c274|14:dust #4a3a80|15:opal 3|16:sea #3f7f9f|17:sea #67b3bf|18:sea #9fdcd4|19:gold #f6cf8e|20:opal 0|21:sand #f3b6a0|22:dust #2c3f78|23:sea #3f6fae|24:opal 3|25:gold 0|26:sand #ffd9b4|27:opal 0|28:dust #2a2a66|29:gold #f0c070|30:dust #1d1f55`],
  flow:[[6,0],`1:galaxy #3a4cd0|2:opal 1|3:gold #ffd9a8|4:opal 0|5:sand #ffc3b4|6:galaxy #5a5ae0|7:gold #ffdca8|8:galaxy #7a5ce4|9:sand #f7a3b8|10:opal 4|11:galaxy #3a4cd0|12:sand #ffd2c0|13:sand #d98ac4|14:galaxy #7a5ce4|15:opal 0|16:gold #ffdca8|17-20:gold #ffe2b0`],
  hearts:[[1,0],`1:paint #ffdce9|2-4:snow #ffffff|5,7,9,11,13,15:gold #ffd9a0|6:glitter #ff9ac4|8:opal 3|10:opal 6|12:paint #ff8fb4|14:opal 0|16:gold #ffc4d2`],
  overlaps:[[1,0],`1:opal 5|2-39:opal 0`],
  pansies:[[5,0],`1:sea #3fc8d0|2,3:paint #a98bf0|4,5:paint #c8a8ff|6:paint #ffd9f0|7:gold #ffd35c|8,9:paint #ff9ac8|10,11:paint #ffb8d8|12:paint #ffe4ee|13:gold #ffd35c|14,15:paint #7f8cf4|16,17:paint #a3b4ff|18:paint #e6e8ff|19:gold #ffd35c|20,21:paint #ff9a8c|22,23:paint #ffb9a4|24:paint #ffe9d2|25:gold #ffcf50|26,27:paint #b884ee|28,29:paint #d7a8fa|30:paint #ffe0fa|31:gold #ffd35c|32,33:paint #ffb866|34,35:paint #ffd08c|36:paint #fff0cc|37:gold #ffb347|38,39:paint #ff9ac8|40,41:paint #ffb8d8|42:paint #ffe4ee|43:gold #ffd35c|44,45:paint #7f8cf4|46,47:paint #a3b4ff|48:paint #e6e8ff|49:gold #ffd35c|50,51:paint #b884ee|52,53:paint #d7a8fa|54:paint #ffe0fa|55:gold #ffd35c|56-63:opal 3`],
  candy:[[0,1],`1:paint #ffe3ea|2-8:paint #fff6ee|9:sand #e9b67c|10:opal 0|11:sand #dca066|12:paint #ffe3ea|13:paint #ff8fb8|14:paint #7fd8c0|15:gold 0|16:paint #a98bf0|17:paint #7cc8f7|18:paint #ff9a7d|19:snow #ffffff|20:paint #ffffff|21,23:paint #ff8fb8|22,24:paint #ffc9dc|25:sand #c98d5a|26:paint #8f5f4e|27:sand #b87c4c|28:paint #ffe3ea|29:paint #ffd35c|30:paint #ff8fb8|31:snow #ffffff|32:paint #7fd8c0|33:paint #ffd35c|34:paint #a98bf0|35,36:opal 2|37:paint #7fd8c0|38,39:snow #ffffff|40:sand #e6b277|41-43:sand #cf935a|44:fur #fff3dc|45:fur #ffb3cc|46:fur #c7a8f4|47:glitter #ff9ac0|48:gold #ff6f8c|49,50:opal 1|51:paint #a98bf0|52,53:snow #ffffff|54,55:opal 4|56:paint #ff9a7d|57,58:snow #ffffff|59:snow #ffffff|60:paint #ffffff|61,63:paint #7cc8f7|62,64:paint #cdeafd|65:sand #e9b67c|66:opal 3|67:sand #dca066|68:paint #fff6ee|69-74:paint #ff8fb8`],
  turtle:[[1,0,'fine'],`*:paint own`],
  koi:[[1,0,'fine'],`*:paint own`],
  jelly:[[1,0,'fine'],`*:paint own`],
  mermaid:[[1,0,'fine'],`*:paint own`],
  lagoon:[[1,0,'fine'],`*:paint own`],
  room:[[1,0,'fine'],`*:paint own`],
  castle:[[1,0,'fine'],`*:paint own`],
  sweets:[[1,0,'fine'],`*:paint own`],
  mushroom:[[1,0,'fine'],`*:paint own`],
  balloon:[[1,0,'fine'],`*:paint own`],
  space:[[1,0,'fine'],`*:paint own`],
  bay:[[1,0,'fine'],`*:paint own`],
  butterfly:[[1,0,'fine'],`*:paint own`],
  mandala:[[1,0,'fine'],`*:paint own`],
  crystals:[[1,0,'fine'],`*:paint own`],
  hills:[[6,0],`1:paint #ffd9c4|2:paint #ffc4bd|3:paint #ffaeb8|4:gold #ffd9a0|5:gold #fff0cf|6:sand #f29ab0|7:sand #df86ac|8:sand #c274ae|9:sand #a066ac|10:dust #7d58a4|11:dust #5b4890|12:dust #3f3a7a|13:dust #2a2b62`],
  dunes:[[6,0],`1:galaxy #4a50d0|2,3:galaxy #c9a0ff|4:gold #fff0d8|5-7:gold #ffe8b0|8:sand #c67cbc|9:sand #ffd3b4|10:sand #ff9fb6|11:sand #ee86b4|12:sand #ffcfae|13:sand #ffb6ae|14:sand #d873b6|15:sand #a862c2|16:sand #7852ba`],
  };
  // 'own': the colour the shape has in the painting itself
  const own=(id,c)=>{ c.forEach((v,i)=>{ if(v[1]==='own'){ const q=ART[id].c[i-1]; c[i]=[v[0],q?labHex(q[0],q[1]-128,q[2]-128):'#ffffff']; } }); }, labHex=(L,a,b)=>{ const y=(L+16)/116,f=t=>t>6/29?t*t*t:(t-4/29)*108/841,X=.95047*f(y+a/500),Y=f(y),Z=1.08883*f(y-b/200); return '#'+[3.2406*X-1.5372*Y-.4986*Z,-.9689*X+1.8758*Y+.0415*Z,.0557*X-.204*Y+1.057*Z].map(v=>{ v=Math.min(1,Math.max(0,v)); return Math.round(255*(v>.0031308?1.055*v**(1/2.4)-.055:12.92*v)).toString(16).padStart(2,'0'); }).join(''); };
  const look={}, one=w=>{ const [m,h]=w.split(' '); return [M[m],h[0]==='#'||h==='own'?h:+h]; }; for(const k in T){ const [l,s]=T[k],c=[]; let rest=null; for(const q of s.split('|')){ const [r,v]=q.split(':'),vs=v.split(',').map(one); if(r==='*'){ rest=vs; continue; } let n=0; for(const p of (SHELL[r]||r).split(',')){ const [a,b=a]=p.split('-').map(Number); for(let i=a;i<=b;i++) c[i]=vs[n++%vs.length]; } } if(rest) for(let i=1;i<1024;i++) if(!c[i]) c[i]=rest[i%rest.length]; own(k.split('-')[0],c); look[k]={line:l.slice(0,2),fine:l[2]==='fine',glow:l[3],c}; } return look; })();
