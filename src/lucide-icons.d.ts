declare module 'lucide-react/dist/esm/icons/*' {
 // Match the pinned package's public SVG props without parsing its 21k-line icon barrel.
 import type {ForwardRefExoticComponent,RefAttributes,SVGProps} from 'react';
 type Props=Partial<SVGProps<SVGSVGElement>>&{size?:string|number;absoluteStrokeWidth?:boolean};
 const Icon:ForwardRefExoticComponent<Omit<Props,'ref'>&RefAttributes<SVGSVGElement>>;
 export default Icon;
}
