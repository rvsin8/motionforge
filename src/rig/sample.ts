import {gunzipSync} from 'fflate';
import {defaultSettings,type Calibration} from '../contracts';
import study from '../../public/examples/contact-study.json';
/** Starter study calibration; synthetic contacts remain proposals until the user confirms. */
export function sampleSettings(){const s=defaultSettings();s.clipIndex=study.clipIndex;s.mapping={...study.mapping};s.calibration=structuredClone(study.calibration) as Calibration;return s;}
export const SAMPLE_NAME='CESIUM_CONTACT_STUDY.glb';

/** Network compression only: the original GLB bytes and source hash are unchanged. */
export function decodeStarter(bytes:Uint8Array):ArrayBuffer {
 const decoded=bytes[0]===0x1f&&bytes[1]===0x8b?gunzipSync(bytes):bytes;if(decoded.byteLength>30*1024*1024)throw new Error('The starter asset exceeds its supported size.');return decoded.buffer.slice(decoded.byteOffset,decoded.byteOffset+decoded.byteLength) as ArrayBuffer;
}
