import {getExploreIndex} from '../../lib/api';
import {exploreAbsoluteUrl,exploreAlternates,exploreIndexingEnabled} from '../../lib/explore-seo';

export const dynamic = 'force-dynamic';

function xml(value:string) {
 return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&apos;');
}

export async function GET() {
 if (!exploreIndexingEnabled()) return new Response(null,{status:404});
 const guides = await getExploreIndex().catch(()=>null);
 if (!guides) return new Response(null,{status:503,headers:{'Retry-After':'60','Cache-Control':'no-store'}});
 if (!guides.length) return new Response(null,{status:404});
 const latest = new Date(Math.max(...guides.map(guide=>Date.parse(guide.modified_at)))).toISOString();
 const pages = [
  {path:'/explore',modified:latest},
  {path:'/explore/about'},
  ...guides.map(guide=>({path:`/explore/${guide.country}/${guide.slug}`,modified:guide.modified_at})),
 ];
 const urls = pages.flatMap(({path,modified})=>{
  const alternates = exploreAlternates(path);
  const links = Object.entries(alternates).map(([lang,href])=>
   `<xhtml:link rel="alternate" hreflang="${lang}" href="${xml(exploreAbsoluteUrl(href))}"/>`).join('');
  return [alternates.pl,alternates.en].map(href=>
   `<url><loc>${xml(exploreAbsoluteUrl(href))}</loc>${modified?`<lastmod>${xml(modified)}</lastmod>`:''}${links}</url>`);
 });
 return new Response('<?xml version="1.0" encoding="UTF-8"?>\n'+
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'+
  urls.join('\n')+'</urlset>',{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'no-store'}});
}
