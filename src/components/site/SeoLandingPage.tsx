import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import MarketingLayout from "@/components/site/MarketingLayout";
import SiteHeader from "@/components/site/SiteHeader";
import SiteFooter from "@/components/site/SiteFooter";
import { PrimaryCTA } from "@/components/home/PrimaryCTA";
import { Orb } from "@/components/home/Orb";
import { C, FONT_BODY, FONT_DISPLAY } from "@/components/home/tokens";
import seoPages from "@/data/seo-pages.json";
import pageContent from "@/data/seo-content.json";
import { PAGE_ICONS, SECTION_ICONS } from "@/components/site/featurePageIcons";
import { usePageSEO } from "@/hooks/usePageSEO";

type PageData = { title:string; description:string; indexable:boolean; eyebrow?:string; h1?:string; intro?:string; schema?:string };
/** An outside source a section points to, with a plain note about its limits. */
type Source = { label:string; href:string; note:string };
type Section = [string,string,string[],Source?];
/** `closing` replaces the last section's text and moves both NextSlot buttons there from the top of the page. */
type PageContent = { closing?:{ title:string; text:string }; sections:Section[]; fit:string[]; related:[string,string][] };

const SeoLandingPage = ({ path }: { path:string }) => {
  usePageSEO(path);
  const data = (seoPages as Record<string,PageData>)[path];
  // The JSON import is inferred as loose arrays; its entries follow the tuple shapes above.
  const page = (pageContent as unknown as Record<string,PageContent>)[path];
  if (!data || !page || !data.indexable) return null;
  const bothButtons = (
    <>
      <PrimaryCTA to="/onboarding">Start for free</PrimaryCTA>
      <PrimaryCTA to="/pricing">View pricing</PrimaryCTA>
    </>
  );

  return (
    <MarketingLayout>
      <SiteHeader />
      <main>
        <section className="seo-landing__hero">
          <div className="seo-landing__orb" aria-hidden="true">
            <Orb />
          </div>
          <div className="seo-landing__hero-copy">
            <p style={{fontSize:11,fontWeight:700,letterSpacing:"0.1em",textTransform:"uppercase",color:C.gold,margin:"0 0 16px",fontFamily:FONT_BODY}}>{data.eyebrow}</p>
            <h1 style={{fontFamily:FONT_DISPLAY,fontSize:"clamp(36px,5.5vw,66px)",lineHeight:1.03,letterSpacing:"-0.035em",color:C.text,margin:"0 0 22px",maxWidth:760}}>{data.h1}</h1>
            <p style={{fontFamily:FONT_BODY,fontSize:"clamp(16px,1.8vw,20px)",lineHeight:1.7,color:C.muted,maxWidth:680,margin:0}}>{data.intro}</p>
            {!page.closing && <div className="seo-landing__hero-actions">{bothButtons}</div>}
          </div>
        </section>

        <section className="seo-landing__details">
          <div className="seo-landing__details-inner">
            <div style={{display:"grid",gap:16}}>
              {page.sections.map((section,index)=>{
                const SectionIcon = SECTION_ICONS[path]?.[index];
                return (
                <article key={section[0]} className={`seo-landing__detail-row${index===page.sections.length-1?" is-last":""}`}>
                  <div style={{fontFamily:FONT_DISPLAY,fontSize:18,color:C.gold,paddingTop:2}}>{SectionIcon ? <SectionIcon size={44} /> : String(index+1).padStart(2,"0")}</div>
                  <div>
                    <h2 style={{fontFamily:FONT_DISPLAY,fontSize:"clamp(22px,2.7vw,32px)",lineHeight:1.15,color:C.text,margin:"0 0 12px"}}>{section[0]}</h2>
                    <p style={{fontFamily:FONT_BODY,fontSize:15,lineHeight:1.75,color:C.muted,maxWidth:760,margin:"0 0 18px"}}>{section[1]}</p>
                    <ul style={{listStyle:"none",padding:0,margin:0,display:"grid",gap:9,maxWidth:760}}>
                      {section[2].map(item=><li key={item} style={{display:"flex",alignItems:"flex-start",gap:9,fontFamily:FONT_BODY,fontSize:13,color:C.text,lineHeight:1.55}}><Check size={15} color={C.gold} style={{flexShrink:0,marginTop:2}} />{item}</li>)}
                    </ul>
                    {section[3] && (
                      <div className="seo-landing__source">
                        <a href={section[3].href} target="_blank" rel="noopener noreferrer">{section[3].label}</a>
                        <p>{section[3].note}</p>
                      </div>
                    )}
                  </div>
                </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="seo-landing__fit">
          <div className="seo-landing__fit-grid">
            <div>
              <p style={{fontSize:11,fontWeight:700,letterSpacing:"0.1em",textTransform:"uppercase",color:C.gold,margin:"0 0 14px",fontFamily:FONT_BODY}}>Could this be a fit?</p>
              <h2 style={{fontFamily:FONT_DISPLAY,fontSize:"clamp(26px,3vw,38px)",lineHeight:1.1,color:C.text,margin:"0 0 20px"}}>Built for independent service businesses.</h2>
              <div style={{display:"grid",gap:11}}>
                {page.fit.map(item=><div key={item} style={{display:"flex",gap:10,alignItems:"flex-start"}}><Check size={16} color={C.gold} style={{flexShrink:0,marginTop:2}} /><span style={{fontFamily:FONT_BODY,fontSize:14,lineHeight:1.6,color:C.muted}}>{item}</span></div>)}
              </div>
            </div>
            <div className="seo-landing__related">
              <p style={{fontFamily:FONT_BODY,fontSize:12,fontWeight:700,color:C.text,margin:"0 0 15px"}}>Keep exploring</p>
              <div style={{display:"grid",gap:8}}>
                {page.related.map(([label,to])=>{ const PageIcon = PAGE_ICONS[to]; return <Link key={to} to={to} style={{display:"flex",alignItems:"center",gap:12,padding:"12px 0",borderBottom:"1px solid "+C.border,color:C.text,textDecoration:"none",fontFamily:FONT_BODY,fontSize:13}}>{PageIcon && <PageIcon size={24} />}{label}</Link>; })}
              </div>
            </div>
          </div>
        </section>

        <section className="seo-landing__final-cta">
          <h2 style={{fontFamily:FONT_DISPLAY,fontSize:"clamp(26px,3.5vw,42px)",lineHeight:1.1,color:C.text,margin:"0 auto 14px"}}>{page.closing?.title ?? "More than bookings. Built for growth."}</h2>
          <p style={{fontFamily:FONT_BODY,fontSize:14,lineHeight:1.7,color:C.muted,maxWidth:560,margin:"0 auto 26px"}}>{page.closing?.text ?? "Get your booking page live, then let the system build a clearer picture of the business behind it."}</p>
          {page.closing
            ? <div className="marketing-cta-actions">{bothButtons}</div>
            : <PrimaryCTA to="/onboarding">Start for free</PrimaryCTA>}
        </section>
      </main>
      <SiteFooter />
    </MarketingLayout>
  );
};

export default SeoLandingPage;
