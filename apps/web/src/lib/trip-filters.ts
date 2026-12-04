import type {Filters} from "./api";

export const tripPresets = [
  {id:"weekend", label:"Na weekend", rule:"Wylot w piątek lub sobotę, powrót w najbliższą niedzielę. Tylko loty z powrotem; bez godzin nie gwarantujemy wyjazdu bez urlopu."},
  {id:"nights", label:"2–3 noce", rule:"Pobyt od 2 do 3 nocy włącznie. Zastępuje oba pola długości pobytu."},
  {id:"budget", label:"Loty do 300 zł", rule:"Cena lotu do 300 zł na osobę włącznie. Zastępuje limit ceny; nie obejmuje noclegu ani innych kosztów."},
] as const;
export const homeTripPresets = [
  tripPresets[0],
  {id:"budget150",label:"Do 150 zł"},
  {id:"budget",label:"Do 300 zł"},
  {id:"nights24",label:"2–4 noce"},
] as const;
export const presetValues={
  weekend:{weekend:'true'},nights:{duration_min:'2',duration_max:'3'},budget:{budget:'300'},
  budget150:{budget:'150'},nights24:{duration_min:'2',duration_max:'4'},
} as const;
export type TripPreset = keyof typeof presetValues;
export function presetActive(filters:Filters, preset:TripPreset):boolean {
  if(preset==="weekend") return ["true","1","on","yes"].includes((filters.weekend??"").toLowerCase());
  const values=presetValues[preset];
  if("budget" in values)return !!filters.budget && Number(filters.budget)===Number(values.budget);
  return filters.duration_min===values.duration_min && filters.duration_max===values.duration_max;
}
export function togglePreset(query:URLSearchParams, preset:TripPreset):void {
  if(preset==='weekend'&&query.get('weekend_mode'))return;
  const remove=presetActive(Object.fromEntries(query),preset);
  const values=presetValues[preset];
  for(const [key,value] of Object.entries(values)) {
    if(remove) query.delete(key);
    else query.set(key,value);
  }
  query.delete("offset");
}
