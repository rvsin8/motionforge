import {it,expect} from 'vitest';
import {cameraFitDistance} from '../src/components/camera-fit';
it('fits tall and wide objects without losing the horizontal field of view',()=>{
 const wide=cameraFitDistance(2,3,.3,2,34),narrow=cameraFitDistance(2,3,.3,.5,34);
 expect(narrow).toBeGreaterThan(wide);
 const d=cameraFitDistance(2,.6,.2,.7,34);
 expect(2*Math.tan(34*Math.PI/360)*d).toBeGreaterThan(2);
 expect(cameraFitDistance(4,1.2,.4,.7,34)).toBeCloseTo(d*2);
});
