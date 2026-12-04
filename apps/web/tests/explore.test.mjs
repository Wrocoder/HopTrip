import assert from 'node:assert/strict';
import test from 'node:test';
import {cityGuideHref,exploreFlightsHref,googleMapsHref,guideBudgetHref,guideFlightLocale,requestedFlightOrigin,tileProvider} from '../src/lib/explore.ts';
import {searchReturnFilters} from '../src/lib/search-context.ts';

test('city route and Google Maps search preserve locale and coordinate order',()=>{
 assert.equal(cityGuideHref({country:'it',slug:'rome'},'en'),'/en/explore/it/rome');
 assert.equal(cityGuideHref({country:'it',slug:'rome'},'pl'),'/explore/it/rome');
 const url = new URL(googleMapsHref(41.889373,12.492438));
 assert.equal(url.origin,'https://www.google.com');
 assert.equal(url.pathname,'/maps/search/');
 assert.equal(url.searchParams.get('api'),'1');
 assert.equal(url.searchParams.get('query'),'41.889373,12.492438');
});

test('map config defaults off and accepts only explicitly attributed HTTPS XYZ tiles',()=>{
 const env = {
  EXPLORE_MAP_ENABLED:'true',
  EXPLORE_MAP_TILE_URL:'https://tiles.example.test/topo/{z}/{x}/{y}.png?key=public',
  EXPLORE_MAP_ATTRIBUTION:'Example tiles and OSM contributors',
  EXPLORE_MAP_ATTRIBUTION_URL:'https://tiles.example.test/about',
 };
 assert.equal(tileProvider({}),null);
 assert.deepEqual(tileProvider(env),{
  template:env.EXPLORE_MAP_TILE_URL,attribution:env.EXPLORE_MAP_ATTRIBUTION,
  attributionUrl:env.EXPLORE_MAP_ATTRIBUTION_URL,
 });
 for (const template of [
  'http://tiles.example.test/{z}/{x}/{y}',
  'https://{z}.tiles.example.test/{z}/{x}/{y}',
  'https://user:pass@tiles.example.test/{z}/{x}/{y}',
  'https://tiles.example.test/{z}/{x}/{y}#{token}',
  'https://tiles.example.test/{z}/{x}/{y}?key={key}',
  'https://tiles.example.test/path',
 ]) assert.equal(tileProvider({...env,EXPLORE_MAP_TILE_URL:template}),null);
 assert.equal(tileProvider({...env,EXPLORE_MAP_ATTRIBUTION_URL:'javascript:void(0)'}),null);
 assert.equal(tileProvider({...env,EXPLORE_MAP_ATTRIBUTION:''}),null);
});

test('Geoapify raster styles include linked data-source credits',()=>{
 const env = {
  EXPLORE_MAP_ENABLED:'true',
  EXPLORE_MAP_ATTRIBUTION:'Powered by Geoapify',
  EXPLORE_MAP_ATTRIBUTION_URL:'https://www.geoapify.com/',
 };
 const creditsFor = style => tileProvider({
  ...env,EXPLORE_MAP_TILE_URL:`https://maps.geoapify.com/v1/tile/${style}/{z}/{x}/{y}.png?apiKey=public`,
 }).dataAttributions;
 const osm = {label:'© OpenStreetMap contributors',url:'https://www.openstreetmap.org/copyright'};
 assert.deepEqual(creditsFor('osm-carto'),[osm]);
 assert.deepEqual(creditsFor('osm-bright'),[osm,{label:'© OpenMapTiles',url:'https://openmaptiles.org/'}]);
});

test('flight links carry only active departure choices and a mapped destination',()=>{
 assert.equal(requestedFlightOrigin(undefined,' krk '),'KRK');
 assert.equal(requestedFlightOrigin('','KRK'),'');
 assert.equal(requestedFlightOrigin(['KRK','WRO'],'KRK'),'');
 assert.equal(requestedFlightOrigin('wmi,waw',undefined),'WAW,WMI');
 assert.equal(exploreFlightsHref('rome','KRK',['KRK'],'en'),'/en/deals?origin=KRK&destination=rome');
 assert.equal(exploreFlightsHref('rome','WAW,WMI',['WAW','WMI'],'pl'),'/deals?origin=WAW%2CWMI&destination=rome');
 assert.equal(exploreFlightsHref('rome','WAW,WMI',['WMI'],'pl'),'/deals?destination=rome');
 assert.equal(exploreFlightsHref('rome','ZZZ',['KRK'],'en'),'/en/deals?destination=rome');
 assert.equal(exploreFlightsHref(null,'KRK',['KRK'],'en'),'/en/deals?origin=KRK');
 assert.equal(cityGuideHref({country:'it',slug:'rome'},'en','KRK'),'/en/explore/it/rome?origin=KRK');
});

test('guide journeys keep supported filters, return language and safe offer context',()=>{
 const city={country:'it',slug:'rome'};
 const returnTo='/deals?origin=WMI,WAW&destination=rome&budget=210&sort=departure&offset=12&round_trip=true';
 const expected='/deals?origin=WAW%2CWMI&destination=rome&budget=210&offset=12&sort=departure&round_trip=true';
 const href=new URL(cityGuideHref(city,'en','WAW,WMI',{returnTo:returnTo+'&private=ignore',offer:'round-trip',flightLocale:'ru'}),'https://example.test');
 assert.equal(href.pathname,'/en/explore/it/rome');
 assert.equal(href.searchParams.get('returnTo'),expected);
 assert.equal(href.searchParams.get('offer'),'round-trip');
 assert.equal(guideFlightLocale('en',href.searchParams.get('flightLocale')),'ru');
 assert.equal(guideFlightLocale('pl','ru'),'pl');
 assert.equal(guideFlightLocale('en',['ru']),'en');
 const context=searchReturnFilters(returnTo);
 assert.equal(exploreFlightsHref('rome','WAW,WMI',['WAW','WMI'],'ru',context),'/ru'+expected);
 assert.equal(exploreFlightsHref('prague','WAW,WMI',['WAW','WMI'],'ru',context),
  '/ru/deals?origin=WAW%2CWMI&destination=prague&budget=210&sort=departure&round_trip=true');
 assert.equal(exploreFlightsHref('rome','WAW,WMI',['WAW'],'ru',context),
  '/ru/deals?destination=rome&budget=210&sort=departure&round_trip=true');
 assert.equal(guideBudgetHref('round-trip',returnTo,'ru'),'/ru/deals/round-trip?'+new URLSearchParams({returnTo:expected})+'#calculator');
 assert.equal(guideBudgetHref('round-trip','//example.test','uk'),'/uk/deals/round-trip#calculator');
 assert.equal(guideBudgetHref('../outside',returnTo,'ru'),undefined);
 assert.equal(cityGuideHref(city,'en',undefined,{returnTo:'//example.test',offer:'../outside'}),'/en/explore/it/rome');
});
