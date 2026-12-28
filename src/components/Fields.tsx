import {useEffect,useState,useRef,useId} from 'react';
import {numberDraft} from './field-value';
export function NumberField({label,value,onCommit,step=.01,min,max,unit,help,visualLabel}:{label:string;value:number;onCommit:(v:number)=>void;step?:number;min?:number;max?:number;unit?:string;help?:string;visualLabel?:string}){
  const skipBlur=useRef(false),errorId=useId();
  const edited=useRef(false);
  const [draft,setDraft]=useState(String(value)),[invalid,setInvalid]=useState(false);
  useEffect(()=>{edited.current=false;setDraft(String(+value.toFixed(5)));setInvalid(false);},[value]);
  const commit=()=>{if(skipBlur.current){skipBlur.current=false;return;}if(!edited.current)return;const v=numberDraft(draft,min,max);if(v===null){setInvalid(true);return;}setInvalid(false);if(v!==value)onCommit(v);};
  return <label className={`number-field ${invalid?'invalid':''}`} title={help}><span>{visualLabel??label}</span><div><input aria-label={label} aria-invalid={invalid} aria-describedby={invalid?errorId:undefined} type="number" value={draft} step={step} min={min} max={max} onChange={e=>{edited.current=true;setDraft(e.target.value);}} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();skipBlur.current=true;edited.current=false;const original=String(value);e.currentTarget.value=original;setDraft(original);setInvalid(false);e.currentTarget.blur();}}}/>{unit&&<small>{unit}</small>}</div>{invalid&&<em id={errorId}>Enter a valid value{min!==undefined?` ≥ ${+min.toPrecision(6)}`:''}{max!==undefined?` ≤ ${+max.toPrecision(6)}`:''}.</em>}</label>;
}
