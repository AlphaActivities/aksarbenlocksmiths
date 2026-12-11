import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hapticPreference,setHapticPreference,wireTactileFeedback} from './haptics.mjs';
const js=readFileSync(new URL('./haptics.mjs',import.meta.url),'utf8');
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
test('tactile behavior is enabled without unsafe control overlays',()=>{
 assert.equal(hapticPreference(),true);
 assert.equal(setHapticPreference(false),true);
 assert.equal(setHapticPreference(true),true);
});
test('feedback never intercepts buttons, prompts, or navigation',()=>{
 assert.doesNotThrow(()=>wireTactileFeedback());
 assert.match(js,/typeof navigator\.vibrate==='function'/);
 assert.doesNotMatch(js,/alpha-native-switch|setAttribute\('switch'/);
 assert.doesNotMatch(js,/button\.click\(\)/);
 assert(html.includes('id="menu-toggle"'));
 assert(html.includes('id="notification-toggle"'));
 assert(html.includes('id="refresh"'));
});
