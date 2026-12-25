import { expect, it } from "vitest";
import content from "@/data/seo-content.json";
import { PAGE_ICONS, SECTION_ICONS } from "@/components/site/featurePageIcons";

type Page = { sections: unknown[]; related: [string, string][] };
const pages = content as unknown as Record<string, Page>;

it("has one different icon for every section of each feature page", () => {
  for (const [path, icons] of Object.entries(SECTION_ICONS)) {
    expect(icons, path).toHaveLength(pages[path].sections.length);
    expect(new Set(icons).size, path).toBe(icons.length);
  }
});

it("has an icon for every page linked under Keep exploring", () => {
  for (const path of Object.keys(SECTION_ICONS)) {
    for (const [, to] of pages[path].related) expect(PAGE_ICONS[to], to).toBeTruthy();
  }
});
