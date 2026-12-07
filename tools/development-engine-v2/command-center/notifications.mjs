// Owner-only notification feed; no privileged key or client production access.
import {ownerAuthorizedRpc} from './auth.mjs';
export async function loadNotifications(){
 const result=await ownerAuthorizedRpc('alpha_v2_command_center_list_notifications');
 if(result.version!==1||!Array.isArray(result.notifications)||result.notifications.length>100)throw Error('Invalid notification feed');
 return result.notifications.map(n=>({
  id:String(n.id),title:String(n.title).slice(0,100),message:String(n.message).slice(0,300),
  read:n.read===true,createdAt:String(n.createdAt)
 }));
}
export async function markNotificationsRead(){
 const result=await ownerAuthorizedRpc('alpha_v2_command_center_mark_notifications_read');
 if(result.updated!==true)throw Error('Unable to mark notifications read');
 return true;
}
export function notificationReadiness(){
 if(typeof window==='undefined'||typeof navigator==='undefined')return 'Browser notification capabilities cannot be checked here.';
 if(!('Notification' in window))return 'This browser does not expose notifications. Open the installed iPhone Home Screen application.';
 if(!('serviceWorker' in navigator)||!('PushManager' in window))return 'Push is unavailable here. Use the installed Home Screen application, not an in-app browser.';
 if(Notification.permission==='denied')return 'Notifications are blocked by device settings. Change permissions in iPhone Settings.';
 if(Notification.permission==='granted')return 'Permission granted. The protected push subscription registry and delivery sender are not configured yet.';
 return 'Permission has not been granted. Background delivery still requires server registration and a sender.';
}
export async function enableDeviceNotifications(){
 if(!('Notification' in window))return 'Notifications are not supported in this browser.';
 if(!('serviceWorker' in navigator)||!('PushManager' in window))return 'Install the Command Center to your iPhone home screen and open it there to enable push.';
 if(!window.matchMedia?.('(display-mode: standalone)').matches && !navigator.standalone)return 'Open the installed Command Center from your iPhone Home Screen to request push permission.';
 const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
 if(permission==='denied')return 'Notifications are blocked. Open iPhone Settings, Notifications, Alpha V2, and allow notifications if listed. If unavailable, reinstall the Home Screen app and try again.';
 if(permission!=='granted')return 'Permission request was dismissed. Tap Enable Notifications again from the installed Home Screen app.';
 const registration=await navigator.serviceWorker.ready;
 // Registration is independent of permission. A real VAPID subscription must be
 // added only after a server key, protected register endpoint and sender are configured.
 if(!registration.pushManager)return 'Device notifications are not available here.';
 return 'Permission granted. Push delivery requires protected device registration before alerts can arrive while the app is closed.';
}
