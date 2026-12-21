declare module 'gltf-validator' {
  export interface ValidationResult {
    validatorVersion: string;
    issues: { numErrors: number; numWarnings: number; numInfos: number; messages: {code:string;message:string;severity:number;pointer?:string}[]; truncated:boolean };
    info: Record<string,unknown>;
  }
  export function validateBytes(bytes:Uint8Array,options?:{uri?:string;maxIssues?:number;format?:string}):Promise<ValidationResult>;
}
