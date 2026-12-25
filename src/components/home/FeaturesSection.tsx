import { Link } from "react-router-dom";
import { BP } from "./tokens";
import { useWindowWidth } from "./useWindowWidth";
import { Eyebrow } from "./Eyebrow";
import { CarouselDots } from "./CarouselDots";
import captureImage from "../../assets/professional-using-nextslot-payment-workflow.webp";
import seeImage from "../../assets/nextslot-dashboard-product-showcase.webp";
import payshapLogo from "../../assets/payshap.png";
import yocoLogo from "../../assets/Yoco.svg";
import ikhokhaLogo from "../../assets/ikhokha.svg";
import payfastLogo from "../../assets/Payfast.webp";
import protectImage from "../../assets/owner-reading-consultation-answers.webp";
import growImage from "../../assets/barber-reading-nexty-recommendation.webp";

const GROUPS = [
  {
    stage: "Protect",
    title: "Know before they arrive.",
    description: "Health and consent questions are part of the booking, so you have a record if you ever need it.",
    image: protectImage,
    alt: "A business owner reading a client's health and consent answers on a phone",
    imageFit: "cover",
    planNote: "Flow and Professional. Add your own questions on Professional.",
    link: { to: "/consultation-forms", label: "See how consultation forms work" },
  },
  {
    stage: "Capture",
    title: "Record the work as it happens.",
    description: "Bookings, payments, clients and daily operations.",
    image: captureImage,
    alt: "A business owner checking NextSlot on a phone while managing a payment",
    imageFit: "cover",
    planNote: "Starter plan workflow.",
  },
  {
    stage: "See",
    title: "Understand what the activity means.",
    description: "Revenue, demand and client behaviour become easier to see.",
    image: seeImage,
    alt: "NextSlot business dashboard displayed on a smartphone",
    imageFit: "contain",
  },
  {
    stage: "Grow",
    title: "See the opportunity.",
    description: "Spot quieter periods, recognise booking patterns and discover where your business has room to grow.",
    image: growImage,
    alt: "A barber reading a Nexty recommendation about their quietest day on a phone",
    imageFit: "cover",
  },
];

const PAYMENT_LOGOS = [
  // The PayShap mark has no wordmark, so its name is written beside it.
  { name: "PayShap", src: payshapLogo, showName: true },
  { name: "Yoco", src: yocoLogo },
  { name: "iKhokha", src: ikhokhaLogo },
  { name: "PayFast", src: payfastLogo },
];

export const FeaturesSection = () => {
  const isMobile = useWindowWidth() < BP;
  return (
    <section id="how-nextslot-works" className={`home-features${isMobile ? " is-mobile" : ""}`}>
      <div className="home-features__texture" aria-hidden="true" />
      <div className="home-features__inner">
        <header className="home-features__header">
          <Eyebrow text="How it works" />
          <h2>From every booking to a <span>clearer business.</span></h2>
          <p>Choose how clients pay. Protect your business. Record what happens. Understand what it means. See where you could grow.</p>
        </header>
        <div id="home-features-track" className="home-features__grid" role="region" aria-label="Five stages of how NextSlot works" tabIndex={0}>
          <article className="home-features__card">
            <div className="home-features__stage"><span>Get paid</span></div>
            <div className="home-features__visual">
              <ul className="home-features__payments" aria-label="Payment options">
                {PAYMENT_LOGOS.map(({ name, src, showName }) => (
                  <li key={name}>
                    <img src={src} alt={showName ? "" : name} loading="lazy" decoding="async" />
                    {showName && <span>{name}</span>}
                  </li>
                ))}
              </ul>
            </div>
            <h3><span>Choose</span> how clients pay you.</h3>
            <p>PayShap on Starter. Yoco, iKhokha or PayFast on Flow and Professional.</p>
            <Link to="/payments" className="home-features__payments-link">
              See how payments work
            </Link>
          </article>
          {GROUPS.map(group => <article className="home-features__card" key={group.stage}>
            <div className="home-features__stage"><span>{group.stage}</span></div>
            <div className={`home-features__visual home-features__visual--${group.stage.toLowerCase()} home-features__visual--image`}>
              {group.planNote && <span className="home-features__image-note" aria-hidden="true">*</span>}
              <img
                src={group.image}
                alt={group.alt}
                loading="lazy"
                decoding="async"
                className={`home-features__image home-features__image--${group.imageFit}`}
              />
            </div>
            <h3><span>{group.title.split(" ")[0]}</span>{" "}{group.title.split(" ").slice(1).join(" ")}</h3>
            <p>{group.description}</p>
            {group.planNote && <p className="home-features__card-footnote"><span aria-hidden="true">*</span> {group.planNote}</p>}
            {group.link && <Link to={group.link.to} className="home-features__payments-link">{group.link.label}</Link>}
          </article>)}
        </div>
        <CarouselDots trackId="home-features-track" count={GROUPS.length + 1} label="How NextSlot works" />
        <p className="home-features__swipe-hint">Swipe to explore all five stages</p>
      </div>
    </section>
  );
};
