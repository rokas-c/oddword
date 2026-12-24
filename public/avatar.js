'use strict';
const avatarKey='oddword.avatar';
function preferredAvatar() {
  try {
    const saved=JSON.parse(localStorage.getItem(avatarKey));
    if (Number.isInteger(saved) && saved>=0 && saved<16) return saved;
    if (typeof saved==='string' && saved.startsWith('/9j/') && saved.length<=32768) return saved;
  } catch {}
}

function editAvatar() {
  const me=who(state.me);
  if (!me || host) return;
  let stream, photo, selected=me.photoId?null:me.slot, generation=0;
  modal('<div class="editorBody"></div>','avatarEditor');
  const body=dialog.querySelector('.editorBody');
  const active=()=>dialog.open && body.isConnected;
  function clean() {
    generation++;
    stream?.getTracks().forEach(track=>track.stop());
    stream=null;
    photo?.close?.();
    photo=null;
  }
  function stopCamera() {
    if (active() && body.querySelector('video')) menu();
  }
  window.addEventListener('pagehide',stopCamera);
  dialog.addEventListener('close',()=>{
    clean();
    window.removeEventListener('pagehide',stopCamera);
    body.replaceChildren();
    body.onclick=null;
  },{once:true});
  function page(title,html) {
    body.innerHTML='<h2>'+t(title)+'</h2>'+html+'<div role="alert"></div>';
    dialog.scrollTop=0;
  }
  function error(message) {body.querySelector('[role=alert]').textContent=t(message);}
  function button(key,label,cls='learn',art) {
    return '<button class="'+cls+'" data-editor="'+key+'">'+(art?icon(art):'')+t(label)+'</button>';
  }
  const back=button('back','Back','plain');
  async function save(value) {
    if (writing || !active()) return;
    if (!await send('avatar',{avatar:value})) {
      if (active() && !body.querySelector('[role=alert]').textContent) error('Connection interrupted. Check the game before retrying.');
      return;
    }
    if (active()) dialog.close();
    try { localStorage.setItem(avatarKey,JSON.stringify(value)); }
    catch { toast(t('Avatar updated, but this browser could not save it for next time.')); }
  }
  function menu() {
    clean();
    const options=Array.from({length:16},(_,slot)=>
      '<button data-editor="pick" data-slot="'+slot+'" aria-label="'+t('Avatar')+' '+(slot+1)+'" aria-pressed="'+(selected===slot)+'">'+face({slot})+'</button>').join('');
    page('Choose an avatar','<div class="photoChoices">'+button('upload','Upload a photo','learn','upload')+
      button('camera','Take a photo','learn','camera')+'</div><input type="file" hidden accept="image/*">'+
      '<div class="faceGrid">'+options+'</div>'+button('random','Randomize')+button('save','Save avatar','primary'));
    body.querySelector('[data-editor=save]').disabled=selected===null;
  }
  function select(slot) {
    selected=slot;
    for (const b of body.querySelectorAll('[data-slot]')) b.setAttribute('aria-pressed',String(Number(b.dataset.slot)===slot));
    body.querySelector('[data-editor=save]').disabled=false;
  }
  function filePicker(camera) {
    const input=body.querySelector('input[type=file]');
    if (camera) input.setAttribute('capture','user');
    else input.removeAttribute('capture');
    input.value='';
    input.onchange=()=>{if(input.files[0]) load(input.files[0]);};
    input.oncancel=()=>{if(camera) error('Camera cancelled or unavailable. You can upload a photo instead.');};
    input.click();
  }
  async function load(file) {
    const id=++generation;
    body.querySelector('[role=alert]').textContent='';
    if (file.size>20*1024*1024) return error('Choose a photo smaller than 20 MB.');
    if (!/^image\/(jpeg|png|webp|avif|heic|heif)$/i.test(file.type)) return error('Choose a supported photo, such as JPEG or PNG.');
    try {
      const bitmap=await createImageBitmap(file);
      if (!active() || generation!==id) return bitmap.close();
      if (!bitmap.width || !bitmap.height || bitmap.width*bitmap.height>50000000) {
        bitmap.close();
        return error('Choose a lower resolution photo.');
      }
      crop(bitmap);
    } catch {error('Could not open this photo. Try a JPEG or PNG.');}
  }
  async function camera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      if (navigator.maxTouchPoints || matchMedia('(pointer: coarse)').matches) return filePicker(true);
      return error('Live camera requires HTTPS or localhost. Upload a photo instead.');
    }
    const id=++generation;
    page('Take a photo','<video autoplay muted playsinline></video>'+button('snap','Capture','primary')+back);
    const video=body.querySelector('video');
    const capture=body.querySelector('[data-editor=snap]');
    capture.disabled=true;
    try {
      const tracks=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false});
      if (!active() || id!==generation) return tracks.getTracks().forEach(track=>track.stop());
      stream=tracks;
      video.srcObject=stream;
      await video.play();
      capture.disabled=false;
    } catch (e) {
      if (!active() || id!==generation) return;
      menu();
      error(e.name==='NotAllowedError'?'Camera access denied. Allow camera access or upload a photo.':'Camera unavailable. Try uploading a photo.');
    }
  }
  function crop(source) {
    clean();
    photo=source;
    page('Adjust photo','<canvas width="320" height="320" tabindex="0" aria-label="'+t('Drag to reposition')+'"></canvas>'+
      '<p>'+t('Drag to reposition')+'</p><label>'+t('Zoom')+'<input type="range" min="1" max="4" step="0.01" value="1"></label>'+
      button('apply','Save avatar','primary')+back);
    const preview=body.querySelector('canvas'), zoom=body.querySelector('input');
    const ctx=preview.getContext('2d',{alpha:false});
    let x=0,y=0,drag;
    function draw(dx=0,dy=0) {
      const scale=320*Math.max(1,Number(zoom.value))/Math.min(photo.width,photo.height);
      const w=photo.width*scale,h=photo.height*scale;
      const clamp=(v,n)=>Math.max(-n,Math.min(v,n));
      x=clamp(x+dx,(w-320)/2);
      y=clamp(y+dy,(h-320)/2);
      ctx.fillStyle='#fffaf0';
      ctx.fillRect(0,0,320,320);
      ctx.drawImage(photo,(320-w)/2+x,(320-h)/2+y,w,h);
    }
    let previousZoom=1;
    zoom.oninput=()=>{
      const ratio=zoom.value/previousZoom;
      previousZoom=zoom.value;
      draw(x*(ratio-1),y*(ratio-1));
    };
    preview.onpointerdown=e=>{
      preview.setPointerCapture(e.pointerId);
      drag=e;
    };
    preview.onpointermove=e=>{
      if (drag?.pointerId!==e.pointerId) return;
      const factor=320/preview.clientWidth;
      draw((e.clientX-drag.clientX)*factor,(e.clientY-drag.clientY)*factor);
      drag=e;
    };
    preview.onlostpointercapture=()=>{drag=null;};
    preview.onkeydown=e=>{
      const delta={ArrowLeft:[-6,0],ArrowRight:[6,0],ArrowUp:[0,-6],ArrowDown:[0,6]}[e.key];
      if (delta) {e.preventDefault(); draw(...delta);}
    };
    draw();
  }
  body.onclick=e=>{
    const b=e.target.closest('button');
    if (!b || writing) return;
    switch(b.dataset.editor) {
      case 'back': return menu();
      case 'pick': return select(Number(b.dataset.slot));
      case 'random': {
        const options=Array.from({length:16},(_,i)=>i).filter(i=>i!==selected);
        return select(options[Math.floor(Math.random()*options.length)]);
      }
      case 'camera': return camera();
      case 'upload': return filePicker(false);
      case 'save': return save(selected);
      case 'snap': {
        const video=body.querySelector('video');
        const image=document.createElement('canvas');
        image.width=video.videoWidth;
        image.height=video.videoHeight;
        if (!image.width || !image.height) return error('Camera unavailable. Try uploading a photo.');
        image.getContext('2d').drawImage(video,0,0);
        return crop(image);
      }
      case 'apply': {
        const thumb=document.createElement('canvas');
        thumb.width=thumb.height=160;
        thumb.getContext('2d').drawImage(body.querySelector('canvas'),0,0,160,160);
        const jpeg=thumb.toDataURL('image/jpeg',0.8).split(',')[1];
        return save(jpeg.length<=32768?jpeg:thumb.toDataURL('image/jpeg',0.55).split(',')[1]);
      }
    }
  };
  menu();
}
