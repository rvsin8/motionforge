import {useEffect,useState} from 'react';
const KEY='motionforge:contact-opening:v1';
/** Nonblocking trace reveal on the actual contact editor. Any input interrupts it. */
export function ContactOpening(){
 const [active,setActive]=useState(()=>{try{return !localStorage.getItem(KEY)&&!matchMedia('(prefers-reduced-motion: reduce)').matches;}catch{return false;}});
 useEffect(()=>{if(!active)return;const end=()=>{setActive(false);try{localStorage.setItem(KEY,'seen');}catch{/* Storage failure only disables repeat suppression. */}};const t=setTimeout(end,900);window.addEventListener('pointerdown',end,{once:true,capture:true});window.addEventListener('keydown',end,{once:true,capture:true});window.addEventListener('wheel',end,{once:true,capture:true,passive:true});window.addEventListener('input',end,{once:true,capture:true});return()=>{clearTimeout(t);window.removeEventListener('pointerdown',end,true);window.removeEventListener('keydown',end,true);window.removeEventListener('wheel',end,true);window.removeEventListener('input',end,true);};},[active]);
 return active?<div className="contact-opening" aria-hidden="true"><i/><span/></div>:null;
}
