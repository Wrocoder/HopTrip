'use client';

import {useEffect,useId,useState} from 'react';
import {isExploreCities} from '../../lib/api-contract';
import type {ExploreCity} from '../../lib/api';
import {countryLabel} from '../../lib/country-label';
import {cityGuideHref,type ExploreLocale} from '../../lib/explore';
import {exploreCopy} from '../../lib/i18n/explore-copy';
import {publicApi,trackExplore} from '../../lib/session';
import {ComboboxOptions,useCombobox} from './combobox';
import styles from './explore.module.css';

type Result = {query:string; locale:ExploreLocale; options:ExploreCity[]; failed:boolean};

export function ExploreSearch({initialQuery,action,locale}:{
 initialQuery:string; action:string; locale:ExploreLocale;
}) {
 const id = useId();
 const [value,setValue] = useState(initialQuery);
 const [focused,setFocused] = useState(false);
 const [result,setResult] = useState<Result|null>(null);
 const query = value.trim().slice(0,100);
 const current = result?.query===query && result.locale===locale ? result : null;
 const options = focused ? current?.options ?? [] : [];
 const copy = exploreCopy[locale];
 const combo = useCombobox(id,options,option=>{
  trackExplore('EXPLORE_SEARCH',{result_count:options.length,search_kind:'suggestion'});
  window.location.assign(cityGuideHref(option,locale));
 });

 useEffect(()=>{
  if(!focused || !query) return;
  const controller = new AbortController();
  const timer = setTimeout(async()=>{
   const params = new URLSearchParams({q:query,locale,limit:'8'});
   try {
    const response = await fetch(publicApi('/api/v1/explore/cities?'+params),{
     signal:AbortSignal.any([controller.signal,AbortSignal.timeout(5000)]),
    });
    if(!response.ok) throw new Error('Suggestions unavailable');
    const data:unknown = await response.json();
    if(!isExploreCities(data)) throw new Error('Invalid suggestions');
    if(!controller.signal.aborted) setResult({query,locale,options:data,failed:false});
   } catch {
    if(!controller.signal.aborted) setResult({query,locale,options:[],failed:true});
   }
  },300);
  return ()=>{clearTimeout(timer);controller.abort();};
 },[focused,locale,query]);

 const hint = focused && query && (
  current?.failed ? copy.searchError : current ? (!options.length && copy.noSuggestions) : copy.searching
 );

 return <form className={styles.search} method="get" action={action} role="search">
  <div className={styles.searchField}>
   <label htmlFor={id}>{copy.city}</label>
   <input {...combo.inputProps} id={id} name="q" maxLength={100} value={value} placeholder={copy.placeholder}
    onFocus={()=>{setFocused(true);combo.inputProps.onFocus();}}
    onBlur={()=>{setFocused(false);combo.close();}}
    onChange={event=>{setValue(event.target.value);combo.change(event.target.value);}}/>
   <ComboboxOptions id={id} label={copy.suggestions} options={options} active={combo.active}
    expanded={combo.expanded} onChoose={combo.choose} optionKey={item=>item.id}
    optionLabel={item=><><strong>{item.name}</strong> · {item.region}, {countryLabel(item.country,locale) ?? item.country.toUpperCase()}</>}/>
  </div>
  <button className="button" type="submit">{copy.search}</button>
  <span role="status" className={styles.searchStatus}>{hint}</span>
 </form>;
}
