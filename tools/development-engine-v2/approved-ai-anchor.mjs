import {requireCandidatePaths} from './batch002-path-policy.mjs';

const sha=/^[a-f0-9]{40}$/;

// Independently reviewed plan for one AI-generated replacement, quarantine only.
// This grants no power to choose files, source commits or staging destinations.
export function approvedAnchorForTask(approved, position) {
 if(!Number.isInteger(position)||position<1||position>300)throw Error('Invalid scoped AI position');
 const task=approved?.tasks?.[position-1];
 if(!task||task.position!==position)throw Error('Scoped AI task unavailable');
 const plan=task.execution;
 if(plan===undefined||['approved-edits','scoped-ai-multi','verify-only','independent-audit','audit-only'].includes(plan?.mode))return null;
 if(!plan||plan.mode!=='scoped-ai-anchor'||Object.keys(plan).sort().join(',')!=='anchor,base,maxReplacementChars,mode,path'||
    !sha.test(plan.base??'')||
    typeof plan.anchor!=='string'||plan.anchor.length<12||plan.anchor.length>500||
    !Number.isInteger(plan.maxReplacementChars)||plan.maxReplacementChars<100||plan.maxReplacementChars>4000)
    throw Error('Unapproved scoped AI plan');
 requireCandidatePaths(approved,position,[plan.path]);
 return plan;
}

export function anchorReplacement({approved,position,base,files,replacement}) {
 const plan=approvedAnchorForTask(approved,position);
 if(!plan||base!==plan.base)throw Error('Scoped AI source mismatch');
 const source=files?.[plan.path];
 if(typeof source!=='string'||source.length>64000||
    source.indexOf(plan.anchor)<0||source.indexOf(plan.anchor)!==source.lastIndexOf(plan.anchor))
    throw Error('Scoped AI anchor not unique');
 if(typeof replacement!=='string'||!replacement.trim()||
    replacement===plan.anchor||replacement.length>plan.maxReplacementChars)
    throw Error('Scoped AI replacement rejected');
 const candidate=source.replace(plan.anchor,()=>replacement);
 return {path:plan.path,candidate,source};
}

export function assertScopedAnchorCandidate({approved,position,base,files,candidate}) {
 const plan=approvedAnchorForTask(approved,position);
 if(!plan||base!==plan.base||!candidate||
    Object.keys(candidate).length!==1||!Object.hasOwn(candidate,plan.path))
    throw Error('Scoped AI candidate scope mismatch');
 const source=files?.[plan.path];
 if(typeof source!=='string'||typeof candidate[plan.path]!=='string'||source.length>64000||
    source.indexOf(plan.anchor)<0||source.indexOf(plan.anchor)!==source.lastIndexOf(plan.anchor))
    throw Error('Scoped AI source invalid');
 const at=source.indexOf(plan.anchor),prefix=source.slice(0,at),suffix=source.slice(at+plan.anchor.length);
 const after=candidate[plan.path];
 if(!after.startsWith(prefix)||!after.endsWith(suffix)||
    after.length<=prefix.length+suffix.length)
    throw Error('Scoped AI edited outside approved anchor');
 const replacement=after.slice(prefix.length,after.length-suffix.length);
 if(!replacement.trim()||replacement===plan.anchor||replacement.length>plan.maxReplacementChars)
    throw Error('Scoped AI change exceeds authorized anchor');
 return true;
}
