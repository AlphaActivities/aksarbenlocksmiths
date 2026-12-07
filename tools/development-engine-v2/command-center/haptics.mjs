// Non-obstructive feedback. No invisible iOS touch overlays over app buttons.
export function hapticPreference(){return true;}
export function setHapticPreference(_enabled){return true;}
export function wireTactileFeedback(){
 if(typeof document==='undefined'||typeof document.addEventListener!=='function')return;
 document.addEventListener('click',event=>{
  if(event.detail===0)return;
  const target=event.target;
  if(!(target instanceof Element))return;
  const action=target.closest('button,a[href],[role="button"],input[type="checkbox"],input[type="radio"]');
  if(!action||action.matches(':disabled,[aria-disabled="true"]')||action.closest('[inert]'))return;
  if(typeof navigator!=='undefined'&&typeof navigator.vibrate==='function'){
   try{navigator.vibrate(9)}catch{}
  }
 },{capture:true});
}
