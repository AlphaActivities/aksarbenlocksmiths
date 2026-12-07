import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderView,escapeHtml,demoData,mountDemo} from './app.mjs';
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('./styles.css',import.meta.url),'utf8');

test('synthetic fifth-client shell includes separate navigation, accessible main and demo disclosure',()=>{
 assert.match(html,/<main id="main"/);
 assert.match(html,/Skip to content/);
 assert.match(html,/Synthetic demo data only/);
 assert.equal((html.match(/data-view=/g)||[]).length,3);
 assert.match(html,/noindex,nofollow/);
});
test('three page views render non-empty functional screen content',()=>{
 for(const [view,expected] of [['overview','Recent enquiries'],['leads','Lead pipeline'],['schedule','Upcoming schedule']]){
  const result=renderView(view);
  assert(result.length>300,view);
  assert(result.includes(expected),view);
 }
 assert.throws(()=>renderView('production'),/Unrecognized/);
});
test('display text is HTML escaped and all contacts are placeholders',()=>{
 assert.equal(escapeHtml('<script>alert("test")</script>'),'&lt;script&gt;alert(&quot;test&quot;)&lt;/script&gt;');
 assert.equal(demoData().length,4);
 assert(demoData().every(x=>x.name.startsWith('Sample Contact')));
});
test('mock navigation moves active state and updates title without server access',()=>{
 const root={innerHTML:''},title={textContent:''};
 const buttons=['overview','leads','schedule'].map(view=>({dataset:{view},state:{},handlers:{},setAttribute(k,v){this.state[k]=v;},removeAttribute(k){delete this.state[k];},addEventListener(name,fn){this.handlers[name]=fn;}}));
 const doc={getElementById(id){return id==='app-root'?root:id==='page-title'?title:null;},querySelectorAll(){return buttons;}};
 const app=mountDemo(doc);
 assert.equal(title.textContent,'Overview');
 assert.equal(buttons[0].state['aria-current'],'page');
 buttons[1].handlers.click();
 assert.equal(title.textContent,'Leads');
 assert.equal(buttons[1].state['aria-current'],'page');
 assert.equal(buttons[0].state['aria-current'],undefined);
 app.select('schedule');
 assert.match(root.innerHTML,/Example appointments/);
});
test('responsive styling exists without fetching remote scripts or fonts',()=>{
 assert.match(css,/@media\s*\(max-width:780px\)/);
 assert.match(css,/@media\s*\(max-width:500px\)/);
 assert.match(css,/prefers-reduced-motion/);
 assert(!html.includes('http://')&&!html.includes('https://'));
 const js=readFileSync(new URL('./app.mjs',import.meta.url),'utf8');
 assert(!/\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b/.test(js));
});
