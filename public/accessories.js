'use strict';
// Each design is drawn in the same 60 × 36 frame. The server and editor
// share this catalog so only known items, one per slot, can be worn.
const wardrobe=(()=>{
  const items={};
  const slots=['head','eyes','face','neck'];
  const mirror=art=>art+'<g transform="translate(60 0) scale(-1 1)">'+art+'</g>';
  const dot=(x,y,r,color)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'"/>';
  const chain=(color,r)=>[5,12,19,26,34,41,48,55].map((x,i)=>dot(x,[7,14,19,21,21,19,14,7][i],r,color)).join('');
  function group(slot,designs) {
    for (const [id,[name,svg]] of Object.entries(designs)) items[id]={slot,name,svg};
  }
  group('head',{
    crown:['Crown','<path fill="#ffda42" d="M10 31 4 7l16 10L30 3l10 14L56 7l-6 24Z"/><path d="M10 25h40"/><path fill="#ff7b99" d="m30 13 4 5-4 4-4-4Z"/>'],
    cap:['Cap','<path fill="#ff7999" d="M6 27Q4 5 26 5T47 27Z"/><path fill="#ffda42" d="M21 27q24-9 37 2l-1 3H21Z"/><path d="M23 6q14 6 10 17"/>'],
    cowboy:['Cowboy hat','<path fill="#cf793e" d="m12 26 5-18q2-6 9-3l5 3 6-3q6-3 8 4l4 17"/><path stroke="#633829" stroke-width="6" d="M16 19h30"/><path fill="#ffbd66" d="M2 14q12 10 28 9t28-9q-1 19-28 19T2 14Z"/>'+dot(30,22,5,'#ffde47')],
    wizard:['Wizard hat','<path fill="#9460f2" d="M11 28 26 7Q34 0 49 5L39 11 49 28Z"/><path fill="#b79bff" d="M3 29Q22 18 57 29q-26 9-54 0Z"/><path fill="#ffdf4a" stroke="none" d="m31 8 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>'],
    catEars:['Cat ears',mirror('<path fill="#5b476f" d="M5 31 4 6q1-5 6-2l14 14Z"/><path fill="#ffa1c5" d="m10 22-1-11 9 7Z" stroke="none"/>')],
    beanie:['Snow beanie',dot(30,7,5,'#fffaf0')+'<path d="M8 28Q10 10 30 10t22 18Z" fill="#22beae"/><rect x="5" y="23" width="50" height="10" rx="4" fill="#8fefc7"/><path d="M20 22v-4m10 4v-7m10 7v-4" stroke-width="2.5"/>'],
    horns:['Devil horns',mirror('<path fill="#ff435f" d="M23 21Q8 18 6 3-3 25 10 31Z"/><path d="m7 18 2 5" stroke="#ffb283"/>')],
    chef:['Chef hat','<path fill="#fffdf5" d="M14 31v-9A10 10 0 1 1 21 6q10-8 18 0a10 10 0 1 1 7 16v9Z"/><path d="M15 24h30M24 24v-7m12 7v-7"/>'],
    tophat:['Top hat','<path fill="#514064" d="M12 4q18-3 36 0l-4 24H16Z"/><path fill="#ff6379" d="M14 17h32l-1 9H15Z"/><rect x="4" y="26" width="52" height="7" rx="3.5" fill="#3c2954"/><path stroke="#fff" d="M19 8v5"/>'],
    sprout:['Sprout','<path d="M30 33V17" stroke-width="5"/><path fill="#73e576" d="M30 22Q8 23 5 5q21-2 25 17ZM30 22Q33 1 55 4 52 21 30 22Z"/>'],
    pirate:['Pirate hat','<path fill="#3e3254" d="M6 31 2 11Q12 18 17 10q13-15 26 0 5 8 15 1l-4 20Z"/><path stroke="#ffcd53" d="M9 26h42"/><path stroke="none" fill="#fff" d="M25 19a8 7 0 1 1 10 0v3H25Z"/>'+dot(27,15,1,'#281839')+dot(33,15,1,'#281839')],
    halo:['Halo','<ellipse cx="30" cy="15" rx="27" ry="10" fill="#ffdb34"/><ellipse cx="30" cy="15" rx="18" ry="4" fill="#fff8b6" stroke-width="2"/><path d="m10 11 8-2" stroke="white"/>'],
    partyHat:['Party hat','<path d="M11 31 30 4l19 27Z" fill="#ff7599"/><path d="m22 18 10-6 5 6-20 11" fill="#ffdf49" stroke-width="2.5"/>'+dot(30,6,4,'#67e9cf')+'<path stroke="#8556ee" d="m9 8 3 4m34-1 5-5m1 14h4"/>'],
    viking:['Viking helmet',mirror('<path d="M19 25Q0 24 3 4q6 10 20 9Z" fill="#fff1d2"/>')+'<path fill="#84b4cf" d="M11 28Q11 8 30 8t19 20Z"/><path fill="#ffd651" d="M26 7h8v17h16v8H10v-8h16Z"/>'],
    flowers:['Flower crown',[10,30,50].map((x,i)=>'<g transform="translate('+x+' '+(i===1?12:21)+')" stroke-width="2.5"><path d="M-5-4Q0-17 5-4 15-1 7 5 3 15 0 8-9 14-7 4-15-3-5-4Z" fill="'+['#ff97ce','#fffdf5','#ff97ce'][i]+'"/>'+dot(0,1,3,'#ffda42')+'</g>').join('')]
  });
  const bridge='<path d="M25 17Q30 12 35 17"/>';
  group('eyes',{
    shades:['Sunglasses','<path fill="#261b39" d="M2 9h23q5 3 10 0h23l-4 16q-14 10-20-6l-4-4-4 4Q20 35 6 25Z"/><path stroke="#fffaf0" d="m12 19 6-6m23 6 6-6"/>'],
    round:['Round glasses',bridge+mirror('<circle cx="15" cy="18" r="11.5" fill="#a6eaff" fill-opacity=".26"/><path stroke="white" d="m9 15 4-4"/>')],
    hearts:['Heart shades',bridge+mirror('<path fill="#fe5487" d="M15 31C-12 12 10 0 15 10 23 0 40 14 15 31Z"/><path stroke="white" d="m8 15 1-3"/>')],
    stars:['Star glasses',bridge+mirror('<path fill="#ffda42" d="m15 4 4 9 9 1-7 7 2 9-8-4-9 4 2-9-6-7 9-1Z" stroke-width="3"/>')],
    visor:['Space visor','<rect x="2" y="7" width="56" height="22" rx="9" fill="#53dbff"/><path d="M9 22h42" stroke="#2b4683" stroke-width="6"/><path d="M14 13h8m7 0h2" stroke="white"/>'],
    patch:['Eye patch','<path d="m2 2 56 26" stroke-width="5"/><path fill="#342842" d="m33 9 23 7q-2 19-17 13-11-3-6-20Z"/><path d="m41 16 6 8m-7-1 8-6" stroke="#fffaf0" stroke-width="2.5"/>'],
    cinema:['3D glasses','<path d="M2 8h56v20H36l-6-8-6 8H2Z" fill="#fffaf0"/><path fill="#ff435e" stroke="none" d="M7 12h17v11H7Z"/><path fill="#22c4ef" stroke="none" d="M36 12h17v11H36Z"/>'],
    goggles:['Swim goggles','<path d="M2 16h56"/>'+mirror('<rect x="4" y="9" width="22" height="18" rx="8" fill="#46efd6"/><path d="m10 19 5-5" stroke="white"/>')],
    mask:['Bandit mask','<path fill="#3e2855" fill-rule="evenodd" d="M2 6q28 6 56 0-1 33-28 18Q3 39 2 6ZM9 15Q19 11 25 19 12 26 9 15Zm42 0Q41 11 35 19 48 26 51 15Z" stroke-width="2.5"/>'],
    monocle:['Monocle','<path d="M48 23q0 12 9 10"/>'+dot(43,15,12,'#ffdb54')+'<circle cx="43" cy="15" r="8" fill="#b7f4ff" stroke-width="2"/><path d="m39 14 4-4" stroke="white"/>'],
    pixel:['Pixel shades','<path stroke="none" fill="#221831" d="M1 8h58v6h-4v8h-4v5H36v-5h-4v-7h-5v7h-4v5H8v-5H4v-8H1Z"/><path fill="#fff" stroke="none" d="M9 13h5v5h5v5h-5v-5H9Zm29 0h5v5h5v5h-5v-5h-5Z"/>']
  });
  group('face',{
    moustache:['Moustache','<path fill="#402039" d="M30 13Q21 3 13 16q-5 7-11 0 6 19 28 7 22 12 28-7-6 7-11 0Q39 3 30 13Z"/>'],
    handlebar:['Handlebar','<path d="M9 10Q-3 15 9 25 15 30 30 17 45 30 51 25 63 15 51 10" stroke-width="8"/><path d="M7 17Q9 28 20 20m20 0q11 8 13-3" stroke="#cc6a3f"/>'],
    beard:['Ginger beard','<path d="M4 3q26 17 52 0-1 16-11 21l-1-5q-5 12-14 14-9-3-14-14l-1 5Q5 19 4 3Z" fill="#e47736"/><path d="m23 15 2 5m10 0 2-5" stroke="#ffca72"/>'],
    vampire:['Vampire fangs','<path d="M6 9Q30 3 54 9L43 31l-4-17H21l-4 17Z" fill="#fffdf7"/><path d="M6 9q24-9 48 0" stroke="#86243a" stroke-width="5"/>'],
    clown:['Clown nose',dot(30,18,14,'#ff424f')+'<path stroke="white" d="M23 15q1-4 5-4"/>'],
    whiskers:['Kitten whiskers','<path d="M24 8h12l-6 8Z" fill="#ff91b7"/><path d="M30 16q-7 12-11 3m11-3q7 12 11 3M14 13 2 10m12 10L3 25m43-12 12-3M46 20l11 5"/>'],
    blush:['Rosy cheeks',mirror('<ellipse cx="11" cy="15" rx="10" ry="6" fill="#ff769b" stroke="none"/><path d="m7 17 3-4m2 4 3-4" stroke="#b7335e" stroke-width="2"/>')+'<path d="M25 14q5 7 10 0"/>'],
    gum:['Bubblegum','<path d="M10 13q6 7 20 4"/>'+dot(39,18,15,'#ff8bdf')+'<path d="M31 14q1-4 6-5" stroke="white"/>'],
    zipper:['Zipped lips','<rect x="3" y="9" width="49" height="13" rx="5" fill="#fff1db"/><path d="M12 12v7m8-7v7m8-7v7m8-7v7"/><path d="m44 19 5-5 9 13-7 5Z" fill="#ffce39"/>'],
    grin:['Big grin','<path d="M4 7Q30 12 56 7 52 30 30 30T4 7Z" fill="white"/><path d="m16 10 3 17m11-16v18m14-19-3 17M8 17q22 5 44 0" stroke-width="2.5"/>'],
    plaster:['Bandage','<g transform="rotate(-22 30 18)"><rect x="6" y="9" width="48" height="18" rx="9" fill="#ffc47f"/><path d="M23 10h14v16H23Z" fill="#ff996d" stroke-width="2"/><path d="M14 18h1m30 0h1"/></g>']
  });
  group('neck',{
    bow:['Bow tie','<path fill="#fb6288" d="M30 18Q1-9 3 11v16q0 12 27-9 28 21 27 9V11Q59-9 30 18Z"/>'+dot(30,18,8,'#ffda42')],
    scarf:['Winter scarf','<path d="M34 14 42 34l11-6-8-16Z" fill="#ff4559"/><rect x="3" y="4" width="54" height="16" rx="8" fill="#ff5c64"/><path stroke="#fff4e3" stroke-width="6" d="m16 8-2 8m16-8-2 8m16-8-2 8"/>'],
    necktie:['Necktie','<path d="M6 4q24 6 48 0L42 18l-12-8-12 8Z" fill="#fff"/><path d="M21 5h18l-5 9 4 12-8 7-8-7 4-12Z" fill="#626eff"/><path d="M26 14h8m-9 9 10-5" stroke-width="2.5"/>'],
    gold:['Gold chain',chain('#ffd540',4)+'<path d="M30 15 41 24 30 34 19 24Z" fill="#ffd540"/><path d="M28 24h4" stroke="#fff"/>'],
    pearls:['Pearls',chain('#fffaf9',4.5)],
    medal:['Gold medal','<path d="M7 4h13l10 11L40 4h13L34 23h-8Z" fill="#6378ff"/>'+dot(30,22,12,'#ffdc39')+'<path d="m26 20 5-4v12" stroke-width="3"/>'],
    bandana:['Bandana','<path d="M4 4q26 7 52 0L30 33Z" fill="#f95368"/><path d="m17 13 13 12 13-12" stroke="#fff"/>'+dot(30,15,2,'white')],
    phones:['Headphones','<path d="M9 9q21 35 42 0" stroke-width="8"/>'+mirror('<rect transform="rotate(-20 12 15)" x="4" y="4" width="16" height="23" rx="6" fill="#ad88ff"/><path d="m10 10 3 9" stroke="#f5ecff"/>')],
    bell:['Cat bell','<path d="M3 4q27 10 54 0v9q-27 10-54 0Z" fill="#f75b84"/>'+dot(30,22,11,'#ffd54f')+'<path d="M20 20h20m-10 5v6"/>'],
    lei:['Tropical garland',[6,14,24,36,46,54].map((x,i)=>'<g stroke-width="2">'+dot(x,[8,17,22,22,17,8][i],5.5,['#ff769e','#ffda42','#71efbb'][i%3])+'</g>').join('')],
    cape:['Royal cape','<path d="M4 32 9 5l21 8 21-8 5 27-26-13Z" fill="#ba4bde"/><path d="M9 4q21 12 42 0" stroke="#fff7ed" stroke-width="5"/>'+dot(30,15,7,'#ffda42')]
  });

  // Preserve the original single-item format and treat "none" as an empty outfit.
  function decode(value) {
    if (value==='none') return {};
    if (typeof value!=='string' || value.length>64) return null;
    const outfit={};
    for (const id of value.split('+')) {
      if (!Object.hasOwn(items,id)) return null;
      const slot=items[id].slot;
      if (outfit[slot]) return null;
      outfit[slot]=id;
    }
    return outfit;
  }
  function encode(outfit) {
    return slots.map(slot=>outfit[slot]).filter(Boolean).join('+') || 'none';
  }
  return {items,slots,decode,encode};
})();
if (typeof module!=='undefined') module.exports=wardrobe;
