import type {MetadataRoute} from "next";
import {exploreIndexingEnabled} from '../lib/explore-seo';

export const dynamic = 'force-dynamic';

export default function robots():MetadataRoute.Robots {
 const base=(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/,"");
 const sitemap = [base+"/sitemap.xml"];
 if (exploreIndexingEnabled()) sitemap.push(base+"/sitemap-explore.xml");
 return {rules:{userAgent:"*",allow:"/",disallow:["/api/","/go/"]},sitemap};
}
