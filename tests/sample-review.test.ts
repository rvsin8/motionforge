import {describe,it,expect} from 'vitest';
import {nearestSample,matchingSample} from '../src/motion/sample-review';
describe('recorded sample inspection',()=>{
 const samples=new Float64Array([0,.01,.06,.11]);
 it('chooses nearest irregular sample and clips outer times',()=>{
  expect(nearestSample(samples,-1)).toBe(0);
  expect(nearestSample(samples,.041)).toBe(2);
  expect(nearestSample(samples,99)).toBe(3);
  expect(nearestSample(new Float64Array([0,2]),1)).toBe(0);
  expect(nearestSample(new Float64Array(),0)).toBeNull();
  expect(nearestSample(samples,Infinity)).toBeNull();
 });
 it('never pairs a corrected row at a different timestamp',()=>{
  expect(matchingSample(samples,.06+1e-10)).toBe(2);
  expect(matchingSample(samples,.04)).toBeNull();
  expect(matchingSample(samples,1)).toBeNull();
 });
});
