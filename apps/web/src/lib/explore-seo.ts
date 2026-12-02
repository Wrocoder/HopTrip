import {languageAlternates} from './i18n/routing';

export function exploreIndexingEnabled() {
 return process.env.EXPLORE_ENABLED==='true' && process.env.EXPLORE_INDEXING_ENABLED==='true';
}

export function exploreAlternates(path:string) {
 return languageAlternates(path,['pl','en']);
}

export function exploreAbsoluteUrl(path:string) {
 return new URL(path,process.env.NEXT_PUBLIC_SITE_URL??'http://localhost:3000').href;
}
