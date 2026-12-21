import {afterEach,describe,expect,it,vi} from 'vitest';
import {localDiagnostics,recordError} from '../src/io/diagnostics';

afterEach(()=>vi.unstubAllGlobals());
describe('local diagnostics privacy boundary',()=>{
 it('never stores arbitrary error text, filenames or addresses',()=>{
  const setItem=vi.fn();vi.stubGlobal('sessionStorage',{setItem,getItem:()=>null});
  recordError(new Error('Synthetic private: a.person@example.test /home/person/private.glb'),'workbench');
  expect(JSON.stringify(setItem.mock.calls)).not.toContain('a.person@example.test');
  expect(JSON.stringify(setItem.mock.calls)).not.toContain('private.glb');
  expect(JSON.stringify(localDiagnostics())).not.toContain('a.person@example.test');
 });
 it('does not export raw messages left by older versions',()=>{
  vi.stubGlobal('sessionStorage',{setItem:()=>{},getItem:()=>JSON.stringify([{time:'2026-11-10T10:00:00.000Z',area:'workbench',message:'Synthetic private: a.person@example.test'}])});
  expect(JSON.stringify(localDiagnostics())).not.toContain('a.person@example.test');
 });
 it.each(['<img src=x onerror=alert(1)>','\u0000secret-path-🧪','x'.repeat(10000),'https://example.test/private?token=synthetic'])('drops untrusted error and area content',value=>{
  const setItem=vi.fn();vi.stubGlobal('sessionStorage',{setItem,getItem:()=>null});
  const error=new Error(value);error.name=value;recordError(error,value);
  const output=JSON.stringify({writes:setItem.mock.calls,export:localDiagnostics()});expect(output).not.toContain(value);expect(localDiagnostics().errors.at(-1)?.code).toBe('unexpected');
 });
});
