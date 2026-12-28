'use strict';
const form=document.querySelector('form'),statusLine=document.querySelector('[role=status]');
const button=form.querySelector('button');
const local=location.protocol==='http:';
document.querySelector('#recipient').textContent=(local?
  'Saved on this local game host only. The developer won’t receive it automatically.':
  'Sent privately to the Oddword developer.')+' No account needed. Leave out personal details.';
form.onsubmit=async e=>{
  e.preventDefault();
  if(button.disabled)return;
  const data=Object.fromEntries(new FormData(form));
  if(data.message.trim().length<5){
    statusLine.textContent='Please enter at least five characters.';
    return;
  }
  button.disabled=true;
  statusLine.textContent='Sending…';
  try{
    const r=await fetch('/feedback',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(data),credentials:'omit',signal:AbortSignal.timeout(10000)});
    if(r.status===201){
      form.reset();
      statusLine.textContent=local?'Thanks! Saved on the local host.':'Thanks! Your feedback was sent.';
    }else if(r.status===409)statusLine.textContent='That feedback was already submitted.';
    else if(r.status===429)statusLine.textContent='Please wait ten minutes before sending more.';
    else throw Error();
  }catch{statusLine.textContent='Couldn’t confirm delivery. Check your connection and try again.'}
  finally{button.disabled=false}
};
