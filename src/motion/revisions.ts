import type {Revision,Settings} from '../contracts';
import {validateSettingsShape} from '../io/validate-project';
export interface HistoryState {revisions:Revision[];current:number;}
export function checkpointName(value:string):string{
 const name=value.normalize('NFC').trim();
 if(!name||Array.from(name).length>80||/[\u0000-\u001f\u007f]/.test(name))throw new Error('Use a checkpoint name of 1–80 characters on one line.');
 return name;
}
export function appendRevision(history:HistoryState,label:string,update:(settings:Settings)=>void,now=new Date().toISOString()):HistoryState{
 if(history.revisions.length>=500)throw new Error('This project has reached 500 revisions. Back up the project before starting a new one.');
 const current=history.revisions.find(r=>r.id===history.current);if(!current)throw new Error('The current revision is missing.');
 if(!label.trim()||label.length>500)throw new Error('The revision label is invalid.');
 const settings=structuredClone(current.settings);update(settings);validateSettingsShape(settings);
 const id=Math.max(0,...history.revisions.map(r=>r.id))+1;
 return {current:id,revisions:[...history.revisions,{id,parent:current.id,label,createdAt:now,settings}]};
}
export function findRevisions(revisions:Revision[],query:string):Revision[]{
 const needle=query.normalize('NFC').trim().slice(0,200).toLowerCase();
 return [...revisions].reverse().filter(r=>!needle||`${r.id} r${r.id} ${r.label.normalize('NFC')}`.toLowerCase().includes(needle));
}
