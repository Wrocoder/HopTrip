'use client';

import dynamic from 'next/dynamic';
import {useCallback,useId,useMemo,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import type {ExploreLocale,MapPoint,TileProvider} from '../../lib/explore';
import {exploreCopy} from '../../lib/i18n/explore-copy';
import {trackExplore} from '../../lib/session';
import styles from './explore.module.css';

const ExploreMap = dynamic(()=>import('./explore-map').then(module=>module.ExploreMap)
 .catch(()=>function MapUnavailable({locale}:{locale:ExploreLocale}){
  return <p role="status">{exploreCopy[locale].mapError}</p>;
 }),{ssr:false});
const subscribe = ()=>()=>{};

export function ExplorePlaces({items,provider,locale,cityId}:{
 items:{point:MapPoint;content:ReactNode}[]; provider:TileProvider|null; locale:ExploreLocale; cityId:number;
}) {
 const mapId = useId();
 const toggle = useRef<HTMLButtonElement>(null);
 const available = useSyncExternalStore(subscribe,()=>true,()=>false) && provider!==null;
 const [open,setOpen] = useState(false);
 const [selected,setSelected] = useState<string|null>(null);
 const copy = exploreCopy[locale];
 const points = useMemo(()=>items.map(item=>item.point),[items]);
 const select = useCallback((id:string)=>{
  const point=points.find(item=>item.id===id);
  if(!point)return;
  setSelected(id);
  trackExplore('EXPLORE_ATTRACTION_SELECT',{city_id:cityId,place_id:point.id,rank:point.rank});
 },[cityId,points]);
 function showMap(trigger:'button'|'place'){
  if(!open)trackExplore('EXPLORE_MAP_OPEN',{city_id:cityId,map_trigger:trigger});
  setOpen(true);
 }
 const selectedPoint = points.find(point=>point.id===selected);

 return <>
  {available && <button className="button button-secondary" type="button"
   ref={toggle} aria-expanded={open} aria-controls={mapId}
   onClick={()=>{if(open)setOpen(false);else showMap('button');}}>{open?copy.hideMap:copy.showMap}</button>}
  <div className={open?styles.withMap:undefined}>
   {available && <section id={mapId} aria-label={copy.map} hidden={!open} className={styles.mapPanel}>
    {open && provider && <ExploreMap points={points} provider={provider} locale={locale}
     selected={selected} onSelect={select}/>}
    {selectedPoint && <p><a href={'#place-'+selectedPoint.id}>{copy.readPlace} · {selectedPoint.name}</a></p>}
   </section>}
   <ol className={styles.places}>
    {items.map(({point,content})=><li id={'place-'+point.id} key={point.id}
     tabIndex={-1} data-selected={point.id===selected}>
     {content}
     {available && <button className="button button-secondary" type="button"
      aria-label={copy.showPlace+' · '+point.name}
      onClick={()=>{select(point.id);showMap('place');toggle.current?.focus();}}>{copy.showPlace}</button>}
    </li>)}
   </ol>
  </div>
 </>;
}
