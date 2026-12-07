// Strict, isolated visual contract for Mike's signed entrance preview.
// This checks AI-generated replacements BEFORE authenticated browser testing.
function block(css,selector){
 const match=selector.exec(css);
 return match?.[1]??'';
}
export function checkMikeBellPreview(replacements){
 const css=replacements?.['src/admin/admin.css'];
 const jsx=replacements?.['src/admin/Entrance.tsx'];
 if(typeof css!=='string'||typeof jsx!=='string')throw Error('Mike bell proposal missing authorized replacements');
 const svg=block(css,/\.c1-launch-bell svg\s*\{([^}]*)\}/i);
 const icon=block(css,/\.c1-launch-bell-icon\s*\{([^}]*)\}/i);
 const badge=block(css,/\.c1-launch-bell-count\s*\{([^}]*)\}/i);
 const pill=block(css,/\.c1-launch-bell-message\s*\{([^}]*)\}/i);
 const preReduced=css.split(/@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/i)[0];
 const animated=[...preReduced.matchAll(/\.c1-launch-bell(?:-icon)? svg\s*\{([^}]*)\}/gi)]
   .some(m=>/\banimation(?:-name)?\s*:\s*(?!none\b)[^;]+;/i.test(m[1]));
 const gold=/\bcolor\s*:\s*#e4c48d\s*;/i.test(svg);
 const red=/\bbackground(?:-color)?\s*:\s*#a92f30\s*;/i.test(badge);
 const pillGold=/\bborder(?:-color)?\s*:\s*[^;]*#e4c48d\s*;/i.test(pill);
 const pillRounded=/\bborder-radius\s*:\s*(?:1[2-9]|[2-9]\d|\d{3,})(?:px|rem)\s*;/i.test(pill);
 const badgeOverlay=/\bposition\s*:\s*relative\s*;/i.test(icon)&&/\bposition\s*:\s*absolute\s*;/i.test(badge);
 const sized=/<Bell\s+size=\{26\}/.test(jsx);
 const labels=jsx.includes('c1-launch-bell-icon')&&jsx.includes('c1-launch-bell-count')&&jsx.includes('c1-launch-bell-message')&&jsx.includes('99+');
 const duplicateOuter=/className\s*=\s*["']c1-launch-bell["']/.test(jsx);
 const reason=!gold?'gold bell missing':!red?'red badge background missing':!pillGold?'gold pill border missing':!pillRounded?'rounded pill missing':!badgeOverlay?'badge overlay positioning missing':!animated?'bell animation missing':!sized?'26px bell missing':!labels?'count or pill markup missing':duplicateOuter?'duplicate outer wrapper':'';
 if(reason)throw Error('Mike bell visual preflight rejected: '+reason);
 return true;
}

export function checkMikeBellWobble(replacements){
 const css=replacements?.['src/admin/admin.css'];
 if(typeof css!=='string')throw Error('Mike wobble proposal missing scoped CSS');
 const rule=/\.c1-launch-bell-icon svg\s*\{([^}]*)\}/i.exec(css)?.[1]??'';
 if(!/\btransform-origin\s*:\s*center top\s*;/i.test(rule)||
    !/-webkit-transform-origin\s*:\s*center top\s*;/i.test(rule)||
    !/\banimation\s*:\s*c1-bell-wobble\s+3\.1s\s+ease-in-out\s+1s\s+infinite\s*;/i.test(rule))
  throw Error('Mike bell wobble contract missing pivot, duration or delay');
 const keyframes=/@keyframes\s+c1-bell-wobble\s*\{([\s\S]*?)\}\s*\}/i.exec(css);
 if(!keyframes||!/8%\s*\{\s*transform\s*:\s*rotate\(-17deg\)/.test(css)||
    !/15%\s*\{\s*transform\s*:\s*rotate\(14deg\)/.test(css)||
    !/22%\s*\{\s*transform\s*:\s*rotate\(-10deg\)/.test(css)||
    !/29%\s*\{\s*transform\s*:\s*rotate\(6deg\)/.test(css)||
    !/34%\s*\{\s*transform\s*:\s*rotate\(-2deg\)/.test(css)||
    /rotate\(\s*360deg\s*\)/i.test(css))
  throw Error('Mike bell wobble contract requires bounded alternating movement');
 return true;
}

export function checkMikeBellTextRefinement(replacements){
 const css=replacements?.['src/admin/admin.css'];
 if(typeof css!=='string')throw Error('Mike notification refinement CSS missing');
 const rule=/\.c1-launch-bell-message\s*\{([^}]*)\}/i.exec(css)?.[1]??'';
 if(!/\bborder\s*:\s*0(?:px)?\s*;/i.test(rule)||
    !/\bborder-radius\s*:\s*0(?:px)?\s*;/i.test(rule)||
    !/\bbackground\s*:\s*transparent\s*;/i.test(rule)||
    !/\bmargin-left\s*:\s*8px\s*;/i.test(rule)||
    !/\bfont-size\s*:\s*16px\s*;/i.test(rule)||
    !/\bwhite-space\s*:\s*nowrap\s*;/i.test(rule))
   throw Error('Mike bare notification contract missing larger type, transparent text, zero border, or breathing room');
 return true;
}
