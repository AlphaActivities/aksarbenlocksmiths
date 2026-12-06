// Distinguish a genuinely new color from a different spelling of one already used.
// For example #ffffff is exactly the same color as #fff, not a new palette entry.
export function canonicalColor(input){
 const c=String(input).toLowerCase();
 if(/^#[0-9a-f]{6}$/.test(c)&&c[1]===c[2]&&c[3]===c[4]&&c[5]===c[6])
  return '#'+c[1]+c[3]+c[5];
 if(/^#[0-9a-f]{8}$/.test(c)&&c[1]===c[2]&&c[3]===c[4]&&c[5]===c[6]&&c[7]===c[8])
  return '#'+c[1]+c[3]+c[5]+c[7];
 return c;
}
export function checkExistingPalette(before,after,authorizedNew=[]){
 const extract=s=>new Set((String(s).match(/#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\([^)]*\)/gi)??[]).map(canonicalColor));
 const prior=extract(before),additional=new Set(authorizedNew.map(canonicalColor));
 for(const color of extract(after)){
  if(!prior.has(color)&&!additional.has(color))throw Error('New palette value: '+color);
 }
 return true;
}
