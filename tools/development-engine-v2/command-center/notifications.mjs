// Owner-only notification feed; no privileged key or client production access.
import {ownerAuthorizedRpc,ownerPushRequest} from './auth.mjs';
export async function loadNotifications(){
 const result=await ownerAuthorizedRpc('alpha_v2_command_center_list_notifications');
 if(result.version!==1||!Array.isArray(result.notifications)||result.notifications.length>100)throw Error('Invalid notification feed');
 return result.notifications.map(n=>({
  id:String(n.id),title:String(n.title).slice(0,100),message:String(n.message).slice(0,300),
  read:n.read===true,createdAt:String(n.createdAt),
  category:['verified','blocked','running','recovered','approval','update'].includes(n.category)?n.category:'update',
  assignmentId:typeof n.assignmentId==='string'&&/^[0-9]{3,6}$/.test(n.assignmentId)?n.assignmentId:null
 }));
}
export async function markNotificationsRead(){
 const result=await ownerAuthorizedRpc('alpha_v2_command_center_mark_notifications_read');
 if(result.updated!==true)throw Error('Unable to mark notifications read');
 return true;
}
function isInstalled(){return Boolean(window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone)}
function decodeKey(value){
 const base64=value.replace(/-/g,'+').replace(/_/g,'/');
 const raw=atob(base64.padEnd(Math.ceil(base64.length/4)*4,'='));
 return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
export function notificationReadiness(){
 if(typeof window==='undefined'||typeof navigator==='undefined')return 'Push capability diagnostics are unavailable here.';
 if(!isInstalled())return 'Open the Alpha V2 app installed on your iPhone Home Screen. Safari and in-app browsers cannot request iOS Home Screen push.';
 if(!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window))return 'iOS Web Push is unavailable in this installation. Update iOS and relaunch the Home Screen app.';
 if(Notification.permission==='denied')return 'Notification permission is denied. Check iPhone Settings for Alpha V2 notification access.';
 if(Notification.permission==='granted')return 'iOS permission granted. Use Enable Notifications to register the device securely.';
 return 'iOS notification permission has not been granted. Tap Enable Notifications from the installed app.';
}
// Always use an active registration. iOS can keep notification permission while
// losing the worker registration after an app/service worker update.
export async function getActivePushRegistration({refresh=false}={}){
 if(!('serviceWorker' in navigator)||!window.isSecureContext)throw Error('Secure iPhone service worker support is unavailable.');
 let registration;
 try{
  registration=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
  if(refresh){try{await registration.update()}catch{}}
  if(!registration.active){
   registration=await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_,reject)=>setTimeout(()=>reject(new Error('The service worker did not activate. Close and reopen the installed Alpha V2 app, then retry.')),12000))
   ]);
  }
 }catch(error){
  throw new Error('Unable to start the iPhone notification service worker. Close and reopen the installed Alpha V2 app, then try Enable Notifications. '+String(error?.message||''));
 }
 if(!registration?.active||!registration.pushManager)throw Error('The iPhone notification service worker is not active. Close and reopen the installed Alpha V2 app.');
 return registration;
}
function workerDetached(error){
 return error?.name==='InvalidStateError'||/Getting push subscription requires a service worker|requires a service worker|registration.*not found/i.test(String(error?.message||''));
}
export async function getDevicePushSubscription(){
 let registration=await getActivePushRegistration();
 try{return {registration,subscription:await registration.pushManager.getSubscription()};}
 catch(error){
  if(!workerDetached(error))throw error;
  // One bounded repair attempt, never unregister the existing subscription.
  registration=await getActivePushRegistration({refresh:true});
  try{return {registration,subscription:await registration.pushManager.getSubscription()};}
  catch(second){
   throw new Error('iPhone lost the active push service worker after the update. Close and reopen the Home Screen app, then tap Enable Notifications to reconnect. '+String(second?.message||''));
  }
 }
}
export async function enableDeviceNotifications(){
 if(!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window))return 'This device does not support Home Screen Web Push.';
 if(!isInstalled())return 'Open Alpha V2 from its iPhone Home Screen icon to enable push.';
 // Request iOS permission directly from the user gesture, before any network await.
 const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
 if(permission==='denied')return 'Notifications are denied. Check iPhone Settings, Notifications, Alpha V2.';
 if(permission!=='granted')return 'Notification permission was not granted. Try again from the installed Home Screen app.';
 const config=await ownerPushRequest('config');
 if(!/^[A-Za-z0-9_-]{86,88}$/.test(config.publicKey||''))throw Error('Private push sender configuration unavailable. Please retry.');
 const {registration,subscription:existing}=await getDevicePushSubscription();
 const subscription=existing||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeKey(config.publicKey)});
 const json=subscription.toJSON();
 if(!json?.endpoint||!json?.keys?.p256dh||!json?.keys?.auth)throw Error('Device returned an incomplete push subscription.');
 const result=await ownerAuthorizedRpc('alpha_v2_command_center_register_push',{p_endpoint:json.endpoint,p_p256dh:json.keys.p256dh,p_auth_key:json.keys.auth});
 if(result.registered!==true)throw Error('The Command Center did not confirm device registration.');
 return 'Device registered successfully.';
}
export async function sendDeviceTest(){
 let {subscription:sub}=await getDevicePushSubscription();
 if(!sub&&Notification.permission==='granted'&&isInstalled()){
  const repaired=await enableDeviceNotifications();
  if(repaired==='Device registered successfully.')({subscription:sub}=await getDevicePushSubscription());
 }
 if(!sub)return 'Enable Notifications first to register this device.';
 const result=await ownerPushRequest('test',{endpoint:sub.endpoint});
 if(result.accepted!==true)throw Error('Push provider did not accept the test notification.');
 return 'Push provider accepted the test. Confirm its appearance in iPhone notifications.';
}
