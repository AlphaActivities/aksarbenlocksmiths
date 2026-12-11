import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('./app.mjs',import.meta.url),'utf8');
const css=readFileSync(new URL('./styles.css',import.meta.url),'utf8');

test('preauth private dashboard is hidden in the HTML before JavaScript loads',()=>{
 assert.match(html,/<body class="auth-locked">/);
 assert.match(html,/<div id="protected-app" hidden>/);
 assert.match(html,/<div id="auth-screen"/);
 assert(html.indexOf('id="auth-screen"')<html.indexOf('id="protected-app"'));
 assert(!/<section id="owner-login"[^>]*hidden/.test(html));
 assert.match(html,/id="auth-screen" class="auth-checking"/);
 assert.match(html,/id="auth-loading"/);
});
test('locked login viewport cannot scroll and content is visually separated',()=>{
 assert.match(css,/body\.auth-locked\{[^}]*overflow:hidden/);
 assert.match(css,/body\.auth-locked #protected-app\{display:none!important\}/);
 assert.match(css,/\[hidden\]\{display:none!important\}/);
 assert.match(css,/#auth-screen\{position:fixed;inset:0/);
});
test('only one sign-in form is shown and signup is no longer offered for an existing owner',()=>{
 assert.equal((html.match(/id="login-form"/g)||[]).length,1);
 assert.equal((html.match(/id="owner-login"/g)||[]).length,1);
 assert(!html.includes('signup-submit'));
 assert.match(html,/yourcustomerflowguy@gmail\.com/);
});
test('successful protected status gates unlocking after owner authorization',()=>{
 assert.match(app,/const live=normalizeSnapshot\(await fetchOwnerSnapshot\(\)\)/);
 const refresh=app.slice(app.indexOf('async function refresh(animate=false)'),app.indexOf('function renderDrafts('));
 assert(refresh.indexOf('await fetchOwnerSnapshot()')<refresh.indexOf('setOwnerView(true)'));
 assert.match(refresh,/setOwnerView\(true\)/);
 assert.match(refresh,/clearProtectedView/);
 assert(!refresh.includes("owner-login').hidden=true"));
});
test('failed login never reveals the private dashboard',()=>{
 const login=app.slice(app.indexOf(" $('login-form').addEventListener"),app.indexOf(" $('logout').addEventListener"));
 assert(login.indexOf('await refresh()')<login.indexOf('if(!ownerAllowed)throw'));
 assert(!login.includes("owner-login').hidden=true"));
 assert.match(login,/logoutOwner\(\);clearProtectedView\(\)/);
});

test('remembered session check hides login credentials form until resolved',()=>{
 assert.match(css,/#auth-screen\.auth-checking #owner-login\{display:none!important\}/);
 assert.match(app,/showAuthChecking\(\);\s*void restoreOwner\(\)/);
 const restore=app.slice(app.indexOf('void restoreOwner().then'),app.indexOf('// Never display saved private records'));
 assert.match(restore,/if\(!state\.signedIn\)\{showOwnerLogin\(\)/);
 assert(restore.indexOf('await refresh()')<restore.indexOf('if(!ownerAllowed){showOwnerLogin()'));
});
test('sticky masthead spans viewport independent of padded shell',()=>{
 assert.match(html,/<div id="protected-app" hidden>[\s\S]*?<header class="topbar">[\s\S]*?<\/header>\s*<div class="shell">/);
 assert.match(css,/#protected-app>\.topbar\{width:100%;max-width:none/);
 assert.match(css,/\.brand-title\{overflow:hidden;text-overflow:ellipsis;white-space:nowrap\}/);
});

test('thumb navigation controls are independent and logout is last',()=>{
 assert.match(html,/id="menu-toggle"[^>]*class="icon-button thumb-menu-toggle"/);
 assert.match(html,/id="menu-backdrop"/);
 assert(html.indexOf('data-tab="settings"')<html.indexOf('id="owner-controls" class="menu-signout"'));
 assert.match(css,/#protected-app #menu-toggle\{position:relative;inset:auto/);
 assert.doesNotMatch(css,/#protected-app #menu-toggle\{position:fixed/);
 assert.match(css,/#protected-app>\.topbar #refresh,#protected-app>\.topbar #notification-toggle,#protected-app>\.topbar #menu-toggle\{position:relative/);
 assert.match(css,/#protected-app #owner-menu\{position:fixed!important;top:calc\(93px/);
 assert.match(app,/addEventListener\('click',toggleOwnerMenu\)/);
 assert.match(app,/addEventListener\('click',closeOwnerMenu\)/);
});

test('navigation uses header child positioning, not sticky-header floating positioning',()=>{
 const header=html.slice(html.indexOf('<header class="topbar">'),html.indexOf('</header>'));
 assert(header.indexOf('id="refresh"')>=0);
 assert(header.indexOf('id="notification-toggle"')>=0);
 assert(header.indexOf('id="menu-toggle"')>=0);
 assert(header.indexOf('id="refresh"')<header.indexOf('id="notification-toggle"'));
 assert(header.indexOf('id="notification-toggle"')<header.indexOf('id="menu-toggle"'));
 assert.match(css,/#protected-app>.topbar\{isolation:isolate;align-items:center;flex-wrap:nowrap\}/);
 assert.match(css,/flex:0 0 40px;width:40px;height:40px;min-width:40px;min-height:40px/);
 assert.match(app,/function showTab\(tab\)[\s\S]*?closeOwnerMenu\(\)/);
});

test('batch history and status tiles preserve security and provide navigation',()=>{
 assert.match(app,/getOwnerBatchDetails\(\)/);
 assert.match(app,/window\.scrollTo\(\{top:0,left:0,behavior:'instant'\}\)/);
 assert.match(app,/function focusAssignmentStatus/);
 assert.match(app,/batch-counts/);
 assert.match(css,/alpha-stagger/);
 assert.match(html,/SECURE STAGING/);
});

test('assignment filtering and animation support honest empty states and refresh motion',()=>{
 assert.match(app,/function clearStatusFilter/);
 assert.match(app,/function animateVisiblePanel/);
 assert.doesNotMatch(app,/requestAnimationFrame\(\(\)=>animateVisiblePanel\(\)\)/);
 assert.match(app,/if\(\(animate\|\|initialReveal\)&&startedEpoch===authEpoch\)animateVisiblePanel\(\)/);
 assert.match(app,/window\.addEventListener\('scroll',closeOwnerMenu/);
 assert.match(html,/id="batches-filter-feedback"/);
 assert.match(html,/id="lab-filter-feedback"/);
 assert.match(css,/\.footer\{border-top:0!important/);
});

test('batch details RPC is explicitly allowlisted and retains owner authorization',()=>{
 const auth=readFileSync(new URL('./auth.mjs',import.meta.url),'utf8');
 assert.match(auth,/alpha_v2_command_center_batch_details/);
 assert.match(auth,/ownerAuthorizedRpc\('alpha_v2_command_center_batch_details'\)/);
 assert.match(auth,/if\(!accessToken\)throw Error/);
 assert.match(app,/Batch registered/);
});

test('initial reveal waits for details and renders once before unlocking',()=>{
 const refresh=app.slice(app.indexOf('async function refresh(animate=false)'),app.indexOf('async function loadBatchDetails('));
 assert(refresh.indexOf('await loadBatchDetails(false)')<refresh.indexOf('render(live)'));
 assert(refresh.indexOf('render(live)')<refresh.indexOf('setOwnerView(true)'));
 assert.match(app,/filter\(card=>!card.parentElement.closest\(selector\)\)/);
});

test('status filters retain the visible metric group and scroll position',()=>{
 const filter=app.slice(app.indexOf('function focusAssignmentStatus('),app.indexOf('async function loadNotificationCenter('));
 assert.match(filter,/if\(navigate&&\$\(scope\).hidden\)showTab\(scope\)/);
 assert.doesNotMatch(filter,/scrollIntoView|scrollTo/);
});

test('expanded evidence and filter feedback are constrained to mobile width',()=>{assert.match(css,/\.task-row-content>div\{flex:1 1 0%\}/);assert.match(css,/\.task-list\{grid-template-columns:minmax\(0,1fr\)\}/)});

test('overview blocked shortcut opens engineering status filter',()=>{assert.match(app,/metric\('Blocked',counts\.blocked,'blocked','engineering'\)/)});

test('batch status sits beside title above full width metadata',()=>{assert.match(app,/escapeHtml\(batch.status\)\+'<\/span><\/div><p class="batch-subtitle">/)});

test('filter selection survives refresh without navigation',()=>{assert.match(app,/activeStatusFilters\.set\(track,\{kind,selectedBatch\}\)/);assert.match(app,/focusAssignmentStatus\(filter.kind,track,filter.selectedBatch,false\)/);assert.match(css,/\.metric-action\[aria-pressed=true\]/)});

test('push registration requires owner and separate server credential configuration',()=>{const auth=readFileSync(new URL('./auth.mjs',import.meta.url),'utf8');const notification=readFileSync(new URL('./notifications.mjs',import.meta.url),'utf8');const sw=readFileSync(new URL('./sw.js',import.meta.url),'utf8');assert.match(auth,/export async function ownerPushRequest/);assert.match(notification,/ownerPushRequest\('config'\)/);assert.match(notification,/alpha_v2_command_center_register_push/);assert.match(notification,/registration\.pushManager\.subscribe/);assert.match(notification,/ownerPushRequest\('test'/);assert.match(html,/id="push-permission"/);assert.match(sw,/static-v30/);assert(!notification.includes('VAPID_PRIVATE_KEY'));});

test('iOS permission request occurs before asynchronous push configuration',()=>{const n=readFileSync(new URL('./notifications.mjs',import.meta.url),'utf8');const start=n.indexOf('export async function enableDeviceNotifications()');const flow=n.slice(start,n.indexOf('export async function sendDeviceTest()',start));assert(flow.indexOf('Notification.requestPermission()')>=0);assert(flow.indexOf('Notification.requestPermission()')<flow.indexOf("await ownerPushRequest('config')"));assert(!flow.includes("await ownerPushRequest('config')\n const permission"));});

test('owner RPC allowlist includes push registration',()=>{const a=readFileSync(new URL('./auth.mjs',import.meta.url),'utf8');assert.match(a,/\[[^\n]*'alpha_v2_command_center_register_push','alpha_v2_command_center_push_status','alpha_v2_command_center_confirm_push_observed','alpha_v2_overnight_owner_status'\]\.includes\(name\)/);});

test('push status values are emphasized above the registration button',()=>{assert.match(html,/<strong id="push-permission">/);assert.match(html,/<strong id="push-feedback"/);assert(html.indexOf('id="push-feedback"')<html.indexOf('id="enable-notifications"'));const app=readFileSync(new URL('./app.mjs',import.meta.url),'utf8');assert.match(app,/Refresh this device registration/);});
