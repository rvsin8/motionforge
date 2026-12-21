import {useState} from 'react';
import type {Analysis,CorrectionEvidence,IntervalMetric} from '../contracts';
import {ChevronDown} from '../icons';
import {footLabel} from '../motion/metrics';
import './contact-comparison.css';

type Props={before:Analysis;after:Analysis|null;evidence:CorrectionEvidence|null;seek:(seconds:number)=>void};
const measured=(metric:IntervalMetric|undefined)=>metric&&metric.sampleCount>=2&&metric.sampledDuration>0?metric:undefined;
const units=(value:number|undefined,multiplier:number)=>{
  if(value===undefined)return '—';
  const scaled=value*multiplier;
  return scaled>0&&scaled<.01?'<0.01':scaled.toFixed(2);
};
const windowMatch=(a:IntervalMetric|undefined,b:IntervalMetric|undefined)=>a&&b&&a.intervalId===b.intervalId&&a.foot===b.foot&&a.start===b.start&&a.end===b.end&&a.sampleCount===b.sampleCount&&a.sampledDuration===b.sampledDuration;

export function ContactComparison({before,after,evidence,seek}:Props){
  const [chosen,setChosen]=useState('');
  const full=before.metrics.intervals;
  const contact=full.find(m=>m.intervalId===chosen)??full[0];
  const preview=after?.revision===before.revision?after:null;
  const lookup=(metrics:IntervalMetric[]|undefined)=>measured(metrics?.find(m=>m.intervalId===contact?.intervalId));
  const sourceFull=measured(contact),sourceInterior=lookup(before.interior.intervals);
  const previewFull=lookup(preview?.metrics.intervals),previewInterior=lookup(preview?.interior.intervals);
  const pairedFull=windowMatch(sourceFull,previewFull)?previewFull:undefined;
  const pairedInterior=windowMatch(sourceInterior,previewInterior)?previewInterior:undefined;
  const refusal=preview&&evidence?.refused.find(r=>r.intervalId===contact?.intervalId);
  const corrected=preview&&contact&&evidence?.correctedIntervalIds.includes(contact.intervalId);
  return <details className="sample-table contact-comparison">
    <summary>Compare a planted contact <ChevronDown size={12}/></summary>
    {!contact?<p>Approve a contact to compare its measurements.</p>:<>
      <label className="contact-comparison-picker"><span>Approved contact</span>
        <select value={contact.intervalId} onChange={e=>setChosen(e.target.value)}>
          {full.map(m=><option key={m.intervalId} value={m.intervalId}>{footLabel(m.foot)} · {m.start.toFixed(2)}–{m.end.toFixed(2)} s</option>)}
        </select>
      </label>
      <button type="button" className="contact-comparison-seek" onClick={()=>seek(contact.start)}>Go to contact start</button>
      <table aria-label="Selected contact before and after">
        <thead><tr><th scope="col">Window / measure</th><th scope="col">Original</th><th scope="col">Preview</th></tr></thead>
        <tbody>
          <tr><th scope="row">Full slide <small>cm/s</small></th><td>{units(sourceFull?.meanSpeedMps,100)}</td><td>{units(pairedFull?.meanSpeedMps,100)}</td></tr>
          <tr><th scope="row">Interior slide <small>cm/s</small></th><td>{units(sourceInterior?.meanSpeedMps,100)}</td><td>{units(pairedInterior?.meanSpeedMps,100)}</td></tr>
          <tr><th scope="row">Full RMS drift <small>mm</small></th><td>{units(sourceFull?.rmsM,1000)}</td><td>{units(pairedFull?.rmsM,1000)}</td></tr>
        </tbody>
      </table>
      <p className="contact-comparison-status" role="status">{refusal?`Repair refused: ${refusal.reason}`:
        corrected?'Correction applied to this contact in the preview.':
        preview?'No correction applied to this contact.':'Preview a repair to populate the comparison.'}</p>
      <p>Interior excludes the blend ramps. A dash means fewer than two matched samples or no preview, not zero slide.</p>
    </>}
  </details>;
}
