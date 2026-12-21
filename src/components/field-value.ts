export function numberDraft(draft:string,min?:number,max?:number):number|null{
 const value=Number(draft);return !draft.trim()||!Number.isFinite(value)||min!==undefined&&value<min||max!==undefined&&value>max?null:value;
}
