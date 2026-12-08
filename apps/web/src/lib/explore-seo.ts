import {languageAlternates} from './i18n/routing';
import type {ExploreGuide} from './api';
import type {ExploreLocale} from './explore';
import {exploreCopy} from './i18n/explore-copy';

export function exploreGuideDescription(guide:Pick<ExploreGuide,'name'|'intro'>,locale:ExploreLocale,hasItinerary:boolean) {
 const prefix=hasItinerary?`${guide.name} — ${exploreCopy[locale].itinerary.toLocaleLowerCase(locale)}. `:`${guide.name} — `;
 const intro=guide.intro.trim().replace(/\s+/g,' ');
 const description=prefix+intro;
 if(description.length<=165)return description;
 const first=new Intl.Segmenter(locale,{granularity:'sentence'}).segment(intro)[Symbol.iterator]().next().value?.segment;
 if(first && prefix.length+first.trimEnd().length<=165)return prefix+first.trimEnd();
 const preview=description.slice(0,164);
 return preview.slice(0,preview.lastIndexOf(' '))+'…';
}

export function exploreIndexingEnabled() {
 return process.env.EXPLORE_ENABLED==='true' && process.env.EXPLORE_INDEXING_ENABLED==='true';
}

export function exploreAlternates(path:string) {
 return languageAlternates(path,['pl','en']);
}

export function exploreAbsoluteUrl(path:string) {
 return new URL(path,process.env.NEXT_PUBLIC_SITE_URL??'http://localhost:3000').href;
}
