import {requireCandidatePaths} from './batch002-path-policy.mjs';
const sha=/^[a-f0-9]{40}$/;
export function validateMultiPlan(plan,approved=null,position=null){
 if(!plan||plan.mode!=='scoped-ai-multi'||Object.keys(plan).sort().join(',')!=='base,mode,targets'||!sha.test(plan.base??'')||!Array.isArray(plan.targets)||plan.targets.length<1||plan.targets.length>4)throw Error('Invalid multi-file plan');
 const paths=new Set();
 for(const t of plan.targets){
 if(!t||Object.keys(t).sort().join(',')!=='anchor,maxReplacementChars,path'||paths.has(t.path)||typeof t.anchor!=='string'||t.anchor.length<12||t.anchor.length>500||!Number.isInteger(t.maxReplacementChars)||t.maxReplacementChars<100||t.maxReplacementChars>4000)throw Error('Invalid multi-file target');
 paths.add(t.path);
 }
 if(approved!==null)requireCandidatePaths(approved,position,plan.targets.map(t=>t.path));
 else if(plan.targets.some(t=>!['src/admin/Settings.tsx','src/admin/Entrance.tsx','src/admin/admin.css'].includes(t.path)))throw Error('Legacy multi-file target unavailable');
 return plan;
}
export function multiCandidate({plan,base,files,replacements,approved=null,position=null}){
 validateMultiPlan(plan,approved,position);
 if(base!==plan.base||!replacements||Object.keys(replacements).length!==plan.targets.length)throw Error('Multi-file scope mismatch');
 const candidate={};
 for(const t of plan.targets){
 const s=files?.[t.path],r=replacements[t.path];
 if(!Object.hasOwn(replacements,t.path)||typeof s!=='string'||s.length>64000||s.indexOf(t.anchor)<0||s.indexOf(t.anchor)!==s.lastIndexOf(t.anchor)||typeof r!=='string'||!r.trim()||r===t.anchor||r.length>t.maxReplacementChars)throw Error('Multi-file replacement rejected');
 candidate[t.path]=s.replace(t.anchor,()=>r);
 }
 return candidate;
}
export function assertMultiCandidate({plan,base,files,candidate,approved=null,position=null}){
 validateMultiPlan(plan,approved,position);
 if(!candidate||Object.keys(candidate).length!==plan.targets.length)throw Error('Multi-file candidate scope mismatch');
 const replacements={};
 for(const t of plan.targets){
 const s=files?.[t.path],c=candidate[t.path];
 if(typeof s!=='string'||typeof c!=='string'||!Object.hasOwn(candidate,t.path))throw Error('Missing multi-file source');
 const i=s.indexOf(t.anchor);
 if(i<0)throw Error('Missing anchor');
 const prefix=s.slice(0,i),suffix=s.slice(i+t.anchor.length);
 if(!c.startsWith(prefix)||!c.endsWith(suffix)||c.length<=prefix.length+suffix.length)throw Error('Outside authorized anchor');
 replacements[t.path]=c.slice(prefix.length,c.length-suffix.length);
 }
 const expected=multiCandidate({plan,base,files,replacements,approved,position});
 for(const t of plan.targets)if(expected[t.path]!==candidate[t.path])throw Error('Candidate mismatch');
 return true;
}
