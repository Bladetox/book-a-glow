import { useEffect, useState } from "react";
import { carouselStops, nearestStop } from "./carouselStops";

const readStops = (track: HTMLElement): number[] => {
  const lefts = Array.from(track.children, (item) => item.getBoundingClientRect().left);
  return carouselStops(lefts.map((left) => left - lefts[0]), track.scrollWidth - track.clientWidth);
};

export const CarouselDots = ({ trackId, count, label }: { trackId: string; count: number; label: string }) => {
  const [active, setActive] = useState(0);
  const [dots, setDots] = useState(count);
  useEffect(() => {
    const track = document.getElementById(trackId);
    if (!track) return;
    const update = () => {
      // Nothing to scroll (or not laid out yet): keep one dot per card.
      if (track.scrollWidth <= track.clientWidth) { setDots(count); setActive(0); return; }
      const stops = readStops(track);
      setDots(stops.length);
      setActive(nearestStop(stops, track.scrollLeft));
    };
    track.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
    return () => { track.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, [trackId, count]);
  return <div className="home-carousel-dots" role="group" aria-label={label}>
    {Array.from({ length: dots }, (_, index) => <button key={index} type="button" className={index === active ? "is-active" : ""} aria-label={`Show ${label.toLowerCase()} ${index + 1} of ${dots}`} aria-current={index === active ? "true" : undefined} onClick={() => {
      const track = document.getElementById(trackId);
      if (!track) return;
      track.scrollTo({ left: readStops(track)[index], behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }} />)}
  </div>;
};
