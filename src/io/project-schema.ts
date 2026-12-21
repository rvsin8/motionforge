import {SCHEMA_VERSION,type PoseOutput} from '../contracts';
import type {BundleProject} from './export';
import {validateSettingsShape} from './validate-project';

/** Copy and migrate v0.1 snapshots. Never mutate or delete the stored original. */
export function migrateProject(input:unknown):BundleProject {
 if(!input||typeof input!=='object')throw new Error('Project settings are missing.');
 const p=structuredClone(input) as BundleProject;
 if(p.schemaVersion!==SCHEMA_VERSION||!Array.isArray(p.revisions)||!p.revisions.length||p.revisions.length>500||!p.settings)throw new Error('Unsupported project schema (1–500 revisions required).');
 if(typeof p.name!=='string'||p.name.length>500||typeof p.assetName!=='string'||!p.assetName.length||p.assetName.length>255||typeof p.assetHash!=='string'||p.assetHash!==''&&!/^[a-f0-9]{64}$/i.test(p.assetHash))throw new Error('Project asset metadata is invalid.');
 const ids=new Set<number>();
 for(const r of p.revisions){
  if(!r||!Number.isSafeInteger(r.id)||r.id<1||ids.has(r.id)||r.parent!==null&&!ids.has(r.parent)||typeof r.label!=='string'||r.label.length>500||typeof r.createdAt!=='string'||!Number.isFinite(Date.parse(r.createdAt))||!r.settings)throw new Error('Project revision ancestry is invalid.');
  r.settings.referenceAlignment??={offsetS:0,ratio:1};validateSettingsShape(r.settings);ids.add(r.id);
 }
 const current=p.revisions.find(r=>r.id===p.currentRevision);
 if(!current)throw new Error('The active project revision is missing.');
 p.settings=structuredClone(current.settings);return p;
}
export function migratePose(input:unknown):PoseOutput|null {
 if(input===null||input===undefined)return null;
 const p=input as PoseOutput;
 if(p.schemaVersion!==SCHEMA_VERSION||p.rateHz!==15||typeof p.modelHash!=='string'||!/^[a-f0-9]{64}$/i.test(p.modelHash)||!Number.isFinite(p.durationS)||p.durationS<=0||p.durationS>30||!Array.isArray(p.frames)||p.frames.length>450)throw new Error('The saved pose output is invalid.');
 let previous=-1;
 for(const f of p.frames){
  if(!f||!Number.isFinite(f.videoTimeMs)||f.videoTimeMs<0||f.videoTimeMs<=previous||f.videoTimeMs>p.durationS*1000+1||!Number.isFinite(f.inferenceTimeMs)||f.inferenceTimeMs<0||!Array.isArray(f.landmarks)||f.landmarks.length>33||f.landmarks.some(l=>!l||![l.x,l.y,l.z,l.visibility].every(Number.isFinite)||l.visibility<0||l.visibility>1))throw new Error('The saved pose frames are invalid.');
  previous=f.videoTimeMs;
 }
 return structuredClone(p);
}
