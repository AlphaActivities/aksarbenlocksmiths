// Interaction feedback adapted from the separately reviewed Missy DashboardHaptics.
// Android/compatible browsers may use navigator.vibrate. iOS does NOT expose it.
// A native switch overlay can produce iOS feedback only on real direct taps.
// Never overlay submit forms, security permission prompts, or file pickers.
const isIOS=()=>typeof navigator!=='undefined'&&/iPhone|iPad|iPod/i.test(navigator.userAgent);
const STORAGE_KEY='alpha-v2-tactile-preference';
export function hapticPreference(){
 return true
}
export function setHapticPreference(enabled){
 // Tactile feedback is always enabled for appropriate controls.
 for(const element of document.querySelectorAll('.alpha-native-switch'))element.hidden=!enabled;
}
export function wireTactileFeedback(){
 if(typeof document==='undefined'||typeof document.addEventListener!=='function')return;
 document.addEventListener('click',event=>{
  if(!hapticPreference()||event.detail===0)return;
  const target=event.target;
  if(!(target instanceof Element))return;
  const action=target.closest('button,a[href],[role="button"],input[type="checkbox"],input[type="radio"]');
  if(!action||action.matches(':disabled,[aria-disabled="true"]')||action.closest('[inert]'))return;
  const vibrate=navigator.vibrate;
  if(typeof vibrate==='function'){
   try{vibrate.call(navigator,9)}catch{}
  }
 },{capture:true});
 if(!isIOS())return;
 // These are navigation controls only. On a supported iOS version a real switch
 // tap supplies hardware feedback while dispatching the original button action.
 for(const button of document.querySelectorAll('button[data-tab],#menu-toggle,#notification-toggle,#refresh')){
  if(button.parentElement?.classList.contains('alpha-tactile-wrapper'))continue;
  const wrapper=document.createElement('span');
  wrapper.className='alpha-tactile-wrapper';
  button.parentNode.insertBefore(wrapper,button);
  wrapper.append(button);
  const switchInput=document.createElement('input');
  switchInput.type='checkbox';
  switchInput.className='alpha-native-switch';
  switchInput.setAttribute('switch','');
  switchInput.setAttribute('aria-hidden','true');
  switchInput.tabIndex=-1;
  switchInput.hidden=!hapticPreference();
  switchInput.addEventListener('click',event=>{
   event.stopPropagation();
   if(button.disabled||button.getAttribute('aria-disabled')==='true')return;
   button.click();
  });
  wrapper.append(switchInput);
 }
}
