// The sample model the page opens with.
export function standParts(){
  const a=65*Math.PI/180,t=5,b=t+13,w=t/Math.sin(a),dx=90*Math.cos(a),top=t+90*Math.sin(a),D=Math.max(b+w+25,b+dx+w);
  const prism=(name,points)=>({name,op:'add',shape:'prism',points:points.map(p=>p.map(n=>+n.toFixed(2))),size:[75],position:[0,0,0],rotation:[0,0,0],color:'#d9622b',cuts:[]});
  return [prism('Base plate',[[0,0],[D,0],[D,t],[0,t]]),prism('Back rest',[[b,t],[b+w,t],[b+w+dx,top],[b+dx,top]]),prism('Front lip',[[0,t],[t,t],[t,t+12],[0,t+12]])];
}
export const standSteps=[
  {title:'Print it flat',detail:'Print it in PLA or PETG with the base on the bed, 0.2 mm layers, 4 walls and 20% infill.'},
  {title:'Check the overhang',detail:'The back rest leans 25 degrees from vertical, so it should print without supports.'},
  {title:'Clean the slot',detail:'Scrape any stringing out of the slot so the phone sits flat against the back rest.'},
  {title:'Test it empty-handed',detail:'Put the phone in over a soft surface first and check that it does not tip backward.'}];
