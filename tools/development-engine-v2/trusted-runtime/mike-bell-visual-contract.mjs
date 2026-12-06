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
