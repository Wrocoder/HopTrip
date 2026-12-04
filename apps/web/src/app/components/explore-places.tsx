'use client';

import dynamic from 'next/dynamic';
import {useCallback,useId,useMemo,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import {flushSync} from 'react-dom';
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
 const listId = useId();
 const mapPanel = useRef<HTMLElement>(null);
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
  if(open)return;
  trackExplore('EXPLORE_MAP_OPEN',{city_id:cityId,map_trigger:trigger});
  flushSync(()=>setOpen(true));
 }
 const selectedPoint = points.find(point=>point.id===selected);

 return <>
  {available&&<div className={styles.mobileViews} role="group" aria-label={copy.views}>
   <button type="button" className="button button-secondary" aria-pressed={!open} aria-controls={listId}
    onClick={()=>setOpen(false)}>{copy.listView}</button>
   <button type="button" className="button button-secondary" aria-pressed={open} aria-controls={mapId}
    onClick={()=>{showMap('button');mapPanel.current?.scrollIntoView({block:'nearest'});}}>{copy.mapView}</button>
  </div>}
  <div className={available?styles.withMap:undefined} data-map-open={open}>
   <section id={listId} className={styles.placesPanel} aria-labelledby={`${listId}-heading`}>
    <h2 id={`${listId}-heading`}>{copy.places}</h2>
    <ol className={styles.places} role="list">
     {items.map(({point,content})=><li id={'place-'+point.id} key={point.id}
      tabIndex={-1} aria-labelledby={`place-name-${point.id}`} data-selected={point.id===selected}>
      {content}
      {available&&<button className={`button button-secondary ${styles.showPlace}`} type="button"
       aria-label={copy.showPlace+' · '+point.name} aria-controls={mapId}
       onClick={()=>{
        select(point.id);
        showMap('place');
        mapPanel.current?.focus({preventScroll:true});
        mapPanel.current?.scrollIntoView({block:'nearest'});
       }}>{copy.showPlace}</button>}
     </li>)}
    </ol>
   </section>
   {available&&<section ref={mapPanel} id={mapId} tabIndex={-1} aria-labelledby={`${mapId}-heading`} className={styles.mapPanel}>
    <div className={styles.mapHeader}>
     <h2 id={`${mapId}-heading`}>{copy.map}</h2>
     <button className={`button button-secondary ${styles.desktopMapToggle}`} type="button"
      aria-expanded={open} aria-controls={`${mapId}-content`}
      onClick={()=>{if(open)setOpen(false);else showMap('button');}}>{open?copy.hideMap:copy.showMap}</button>
    </div>
    <div id={`${mapId}-content`} hidden={!open}>
     {open&&provider&&<ExploreMap points={points} provider={provider} locale={locale} selected={selected} onSelect={select}/>}
     {selectedPoint&&<p className={styles.selectedPlace}><a href={'#place-'+selectedPoint.id} onClick={event=>{
      if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      if(window.matchMedia('(max-width: 899px)').matches)flushSync(()=>setOpen(false));
      const cardId='place-'+selectedPoint.id;
      const card=document.getElementById(cardId);
      card?.focus({preventScroll:true});
      card?.scrollIntoView({block:'start'});
      window.location.hash=cardId;
     }}>{copy.readPlace} · {selectedPoint.name}</a></p>}
    </div>
   </section>}
  </div>
 </>;
}
