import { describe, expect, it } from "vitest";
import { isPublicOsmPlace, mapsSearchUrl, namesMatch, safeMapsUrl } from "./checks";

describe("isPublicOsmPlace", () => {
  it("accepts cafes, shops, parks and national parks", () => {
    expect(isPublicOsmPlace("amenity", "cafe")).toBe(true);
    expect(isPublicOsmPlace("shop", "anime")).toBe(true);
    expect(isPublicOsmPlace("leisure", "park")).toBe(true);
    expect(isPublicOsmPlace("boundary", "national_park")).toBe(true);
  });
  it("rejects homes, buildings, streets and areas", () => {
    expect(isPublicOsmPlace("building", "house")).toBe(false);
    expect(isPublicOsmPlace("building", "residential")).toBe(false);
    expect(isPublicOsmPlace("place", "house")).toBe(false);
    expect(isPublicOsmPlace("highway", "residential")).toBe(false);
    expect(isPublicOsmPlace("landuse", "residential")).toBe(false);
    expect(isPublicOsmPlace("boundary", "administrative")).toBe(false);
  });
});

describe("mapsSearchUrl", () => {
  it("builds a safe Google Maps search link", () => {
    const url = mapsSearchUrl("Coffee Cat", "Camia Road, Angeles");
    expect(url).toBe("https://www.google.com/maps/search/?api=1&query=Coffee%20Cat%2C%20Camia%20Road%2C%20Angeles");
    expect(safeMapsUrl(url)).toBe(url);
  });
});

describe("namesMatch", () => {
  it("matches on a distinctive word", () => {
    expect(namesMatch("Tom N Toms Coffee - Korea Town Angeles", "Tom N Toms Coffee Korea Town")).toBe(true);
    expect(namesMatch("Sky Garden Cafe and Resto", "Sky Garden Café")).toBe(true);
  });
  it("rejects a different place that only shares generic words", () => {
    expect(namesMatch("Kape Bros Cafe", "Starbucks Coffee Angeles")).toBe(false);
  });
});

describe("safeMapsUrl", () => {
  it("allows Google Maps links", () => {
    expect(safeMapsUrl("https://maps.google.com/?cid=123")).toBe("https://maps.google.com/?cid=123");
    expect(safeMapsUrl("https://www.google.com/maps/place/X")).toBe("https://www.google.com/maps/place/X");
    expect(safeMapsUrl("https://maps.app.goo.gl/abc")).toBe("https://maps.app.goo.gl/abc");
  });
  it("blocks everything else", () => {
    expect(safeMapsUrl("http://maps.google.com/?cid=1")).toBeNull();
    expect(safeMapsUrl("https://www.google.com/url?q=https://evil.example")).toBeNull();
    expect(safeMapsUrl("https://maps.google.com.evil.example/")).toBeNull();
    expect(safeMapsUrl("javascript:alert(1)")).toBeNull();
    expect(safeMapsUrl("not a url")).toBeNull();
  });
});
