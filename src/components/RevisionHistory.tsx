import {useMemo,useState} from 'react';
import type {Revision} from '../contracts';
import {checkpointName,findRevisions} from '../motion/revisions';
import {Modal} from './Modal';

export function RevisionHistory({revisions,current,busy,saveStatus,saveConflict,onCheckpoint,onRestore,onClose}:{revisions:Revision[];current:number;busy:boolean;saveStatus:'saving'|'saved'|'unavailable';saveConflict:boolean;onCheckpoint:(name:string)=>number|null;onRestore:(revision:Revision)=>boolean;onClose:()=>void}){
 const [name,setName]=useState(''),[query,setQuery]=useState(''),[page,setPage]=useState(0),[error,setError]=useState(''),[message,setMessage]=useState('');
 const matches=useMemo(()=>findRevisions(revisions,query),[revisions,query]),pages=Math.max(1,Math.ceil(matches.length/20)),activePage=Math.min(page,pages-1),rows=matches.slice(activePage*20,(activePage+1)*20),limit=revisions.length>=500;
 return <Modal title="Project revisions" onClose={onClose}>
  <div className="modal-intro"><p>Keep a named checkpoint before trying another repair. Restoring adds a revision; earlier choices stay intact.</p></div>
  <div className="revision-tools"><form className="checkpoint-form" onSubmit={event=>{event.preventDefault();if(busy||limit)return;try{const label=checkpointName(name),id=onCheckpoint(label);if(id===null){setError('The checkpoint could not be created. See the workbench error and try again.');return;}setName('');setError('');setMessage(`Checkpoint created as r${id}.`);setQuery('');setPage(0);}catch(e){setError(e instanceof Error?e.message:String(e));setMessage('');}}}>
   <label className="revision-field"><span>Checkpoint name</span><input value={name} maxLength={320} onChange={e=>{setName(e.target.value);setError('');}} aria-invalid={!!error} aria-describedby={error?'checkpoint-error':undefined} placeholder="For example, softer contact blend" disabled={busy||limit}/></label>
   <button className="secondary-button" type="submit" disabled={busy||limit}>Save checkpoint</button>
   {error&&<p id="checkpoint-error" className="inline-warning" role="alert">{error}</p>}
   {message&&<p className="revision-message" role="status">{message}</p>}
   {limit&&<p className="inline-warning" role="status">All 500 revisions are retained. Back up this project before starting a new one; no history has been removed.</p>}
   </form>
   <p className="revision-save-state" role="status">{saveStatus==='saved'?'Saved on this device':saveStatus==='saving'?'Saving on this device…':saveConflict?'Local saving unavailable. Another tab saved a newer project. Back up this session before reloading.':'Local saving unavailable. Export a project backup.'}</p>
   <label className="revision-field"><span>Find a revision</span><input type="search" value={query} maxLength={200} onChange={e=>{setQuery(e.target.value);setPage(0);}} placeholder="Name or revision number"/></label>
   <p className="revision-count" role="status">{matches.length} of {revisions.length} revisions{query?' match':''} · Current r{current}</p>
  </div>
  <div className="history-list">
   {!rows.length&&<div className="empty-findings"><p>No revisions match this search.</p><button className="text-button" onClick={()=>{setQuery('');setPage(0);}}>Clear search</button></div>}
   {rows.map(r=><div className={`history-item ${r.id===current?'current':''}`} key={r.id}><div><strong>r{r.id} · {r.label}</strong><span>{new Date(r.createdAt).toLocaleString()} {r.parent?`· from r${r.parent}`:''}</span></div>{r.id===current?<span className="history-current">Current</span>:<button className="small-button" disabled={busy||limit} aria-label={`Restore revision ${r.id}`} onClick={()=>{if(onRestore(r))onClose();}}>Restore</button>}</div>)}
  </div>
  <div className="revision-pagination"><button className="secondary-button" disabled={activePage===0} onClick={()=>setPage(activePage-1)}>Previous</button><span>Page {activePage+1} of {pages}</span><button className="secondary-button" disabled={activePage+1>=pages} onClick={()=>setPage(activePage+1)}>Next</button></div>
 </Modal>;
}
