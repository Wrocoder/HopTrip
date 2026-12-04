"use client";

import {useEffect,useRef,type ReactNode} from "react";
import {usePathname} from "next/navigation";

export function HeaderDisclosure({className,label,trigger,children}:{
 className:string;label?:string;trigger:ReactNode;children:ReactNode;
}) {
 const pathname=usePathname();
 const details=useRef<HTMLDetailsElement>(null);
 const summary=useRef<HTMLElement>(null);
 const previousPath=useRef(pathname);

 useEffect(()=>{
  const element=details.current;
  if(previousPath.current!==pathname && element?.open) element.open=false;
  previousPath.current=pathname;
 },[pathname]);

 useEffect(()=>{
  function dismissOutside(event:Event) {
   const element=details.current;
   if(element?.open && !event.composedPath().includes(element)) element.open=false;
  }
  document.addEventListener("pointerdown",dismissOutside);
  document.addEventListener("focusin",dismissOutside);
  return ()=>{
   document.removeEventListener("pointerdown",dismissOutside);
   document.removeEventListener("focusin",dismissOutside);
  };
 },[]);

 return <details ref={details} className={className} name="hoptrip-header" onKeyDown={event=>{
  if(event.key!=="Escape" || !event.currentTarget.open) return;
  event.preventDefault();
  event.currentTarget.open=false;
  summary.current?.focus();
 }}>
  <summary ref={summary} aria-label={label}>{trigger}</summary>
  {children}
 </details>;
}
