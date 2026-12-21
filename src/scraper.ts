/** Multi-source local business & dental clinic scraper for PavitraAI CRM (India). */

import { normalizeIndianPhone, normalizeIndustry } from "./helpers";

export interface ScrapedCandidateInput {
  name: string;
  contact_person?: string;
  category: string;
  clinic_type: string;
  chairs_count: number;
  phone: string;
  city: string;
  pincode: string;
  address: string;
  source: string;
  google_rating: number | null;
  review_count: number;
  website: string;
  icp_skip: boolean;
  icp_reason: string;
  raw_tags_json: string;
}

const CORPORATE_CHAIN_RE = /\b(clove dental|apollo dental|sabka dentist|partha dental|dentzz|my dental plan|32 smiles)\b/i;
const TOURISM_CITY_RE = /\b(goa|panjim|panaji|calangute|margao|kerala|kochi|ernakulam|trivandrum|kovalam|udaipur|dental tourism)\b/i;
const MULTI_BRANCH_RE = /\b(multi[\s-]?branch|implant centre|orthodontic centre|super speciality|multispeciality|chains|branch)\b/i;

export function detectIcpClinicType(
  name: string,
  address: string,
  category: string
): { clinicType: string; icpSkip: boolean; icpReason: string } {
  if (category !== "clinic") {
    return { clinicType: "growth_specialty", icpSkip: false, icpReason: `${category.toUpperCase()} Lead` };
  }
  const blob = `${name} ${address}`;
  if (CORPORATE_CHAIN_RE.test(blob)) {
    return {
      clinicType: "corporate_chain",
      icpSkip: true,
      icpReason: "SKIP: Corporate chain (50+ loc / in-house tech)",
    };
  }
  if (TOURISM_CITY_RE.test(blob)) {
    return {
      clinicType: "dental_tourism",
      icpSkip: false,
      icpReason: "High-Ticket: Dental Tourism zone",
    };
  }
  if (MULTI_BRANCH_RE.test(blob)) {
    return {
      clinicType: "multi_branch",
      icpSkip: false,
      icpReason: "Target: Multi-specialty / Multi-branch",
    };
  }
  return {
    clinicType: "growth_specialty",
    icpSkip: false,
    icpReason: "Target First: Specialty Dental Clinic",
  };
}

function buildQueryKeyword(keyword: string): { osmTerm: string; category: string } {
  const k = keyword.trim().toLowerCase();
  if (!k || /dental|dentist|implant|ortho|aligner|endodont|smile|rct/.test(k)) {
    return { osmTerm: k || "dental", category: "clinic" };
  }
  return { osmTerm: k, category: normalizeIndustry(k) };
}

function cleanKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function extractOsmPhone(tags: Record<string, unknown> | undefined): string {
  if (!tags) return "";
  const raw = String(
    tags.phone ||
      tags["contact:phone"] ||
      tags["contact:whatsapp"] ||
      tags["contact:mobile"] ||
      tags.mobile ||
      ""
  ).trim();
  return raw ? normalizeIndianPhone(raw) : "";
}

async function fetchJsonTimeout<T>(url: string, init: RequestInit, timeoutMs = 7000): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { ...init, signal: ctrl.signal });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function scrapeLeadsForLocation(params: {
  location: string;
  keyword: string;
  radiusKm: number;
  googlePlacesApiKey?: string;
  serperApiKey?: string;
}): Promise<{
  engineUsed: string;
  resolvedLocation: string;
  resolvedPincode: string;
  lat: number | null;
  lon: number | null;
  candidates: ScrapedCandidateInput[];
}> {
  const location = params.location.trim();
  const { osmTerm, category } = buildQueryKeyword(params.keyword);
  const pincodeMatch = location.match(/\b\d{6}\b/);
  let resolvedPincode = pincodeMatch ? pincodeMatch[0] : "";
  let resolvedLocation = location;
  let lat: number | null = null;
  let lon: number | null = null;

  const osmHeaders = {
    "User-Agent": "PavitraAI-CRM/1.0 (https://pavitra-ai.appointment01community.workers.dev)",
    Accept: "application/json",
  };

  // Step 1: Geocode Indian city / area / pincode via Nominatim
  const geoResults = await fetchJsonTimeout<Array<{
    lat: string;
    lon: string;
    display_name: string;
    address?: Record<string, string>;
  }>>(
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(`${location}, India`)}&format=jsonv2&addressdetails=1&limit=1`,
    { headers: osmHeaders },
    6500
  );

  if (geoResults && geoResults.length) {
    lat = Number(geoResults[0].lat);
    lon = Number(geoResults[0].lon);
    const addr = geoResults[0].address || {};
    const areaName = addr.suburb || addr.neighbourhood || addr.city_district || addr.city || addr.town || addr.state_district || "";
    resolvedLocation = areaName ? `${areaName}${addr.city && areaName !== addr.city ? `, ${addr.city}` : ""}` : location;
    if (!resolvedPincode && addr.postcode) resolvedPincode = String(addr.postcode).slice(0, 6);
  }

  const results: ScrapedCandidateInput[] = [];
  const seenNames = new Set<string>();

  const pushCandidate = (c: ScrapedCandidateInput) => {
    const key = cleanKey(c.name);
    if (!key || key.length < 3 || seenNames.has(key)) return;
    // Filter obvious roads/highways/non-business nodes
    if (/\b(road|marg|chowk|colony|sector|bus stop|metro station|park)\b/i.test(c.name) && !/clinic|dental|hospital|care|studio|center|centre|ortho|gym|cafe|legal|ca\b/i.test(c.name)) {
      return;
    }
    seenNames.add(key);
    results.push(c);
  };

  // Step 2A: Serper Google Maps API (if configured — returns real phones, ratings & review counts)
  if (params.serperApiKey) {
    const serperData = await fetchJsonTimeout<{
      places?: Array<{
        title?: string;
        address?: string;
        phoneNumber?: string;
        rating?: number;
        ratingCount?: number;
        website?: string;
        type?: string;
      }>;
    }>(
      "https://google.serper.dev/maps",
      {
        method: "POST",
        headers: { "X-API-KEY": params.serperApiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ q: `${params.keyword || "dental clinic"} ${location} India`, gl: "in", hl: "en" }),
      },
      8000
    );
    if (serperData?.places?.length) {
      for (const p of serperData.places) {
        const name = String(p.title || "").trim();
        if (!name) continue;
        const addr = String(p.address || resolvedLocation);
        const icp = detectIcpClinicType(name, addr, category);
        const pin = (addr.match(/\b\d{6}\b/) || [])[0] || resolvedPincode;
        pushCandidate({
          name,
          category,
          clinic_type: icp.clinicType,
          chairs_count: icp.clinicType === "budget_solo" ? 1 : 3,
          phone: p.phoneNumber ? normalizeIndianPhone(p.phoneNumber) : "",
          city: resolvedLocation,
          pincode: pin,
          address: addr,
          source: "Google Maps (Serper)",
          google_rating: typeof p.rating === "number" ? p.rating : null,
          review_count: Number(p.ratingCount || 0),
          website: String(p.website || ""),
          icp_skip: icp.icpSkip,
          icp_reason: icp.icpReason,
          raw_tags_json: JSON.stringify({ type: p.type || "" }),
        });
      }
      if (results.length > 0) {
        return { engineUsed: "Google Maps (Serper)", resolvedLocation, resolvedPincode, lat, lon, candidates: results };
      }
    }
  }

  // Step 2B: Google Places API (New) (if configured — returns real phones, ratings & reviews)
  if (params.googlePlacesApiKey) {
    const gpData = await fetchJsonTimeout<{
      places?: Array<{
        displayName?: { text?: string };
        formattedAddress?: string;
        nationalPhoneNumber?: string;
        internationalPhoneNumber?: string;
        rating?: number;
        userRatingCount?: number;
        websiteUri?: string;
      }>;
    }>(
      "https://places.googleapis.com/v1/places:searchText",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": params.googlePlacesApiKey,
          "X-Goog-FieldMask":
            "places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.internationalPhoneNumber,places.rating,places.userRatingCount,places.websiteUri",
        },
        body: JSON.stringify({ textQuery: `${params.keyword || "dental clinic"} in ${location}, India`, maxResultCount: 20 }),
      },
      8000
    );
    if (gpData?.places?.length) {
      for (const p of gpData.places) {
        const name = String(p.displayName?.text || "").trim();
        if (!name) continue;
        const addr = String(p.formattedAddress || resolvedLocation);
        const icp = detectIcpClinicType(name, addr, category);
        const pin = (addr.match(/\b\d{6}\b/) || [])[0] || resolvedPincode;
        pushCandidate({
          name,
          category,
          clinic_type: icp.clinicType,
          chairs_count: 3,
          phone: normalizeIndianPhone(p.internationalPhoneNumber || p.nationalPhoneNumber || ""),
          city: resolvedLocation,
          pincode: pin,
          address: addr,
          source: "Google Places API",
          google_rating: typeof p.rating === "number" ? p.rating : null,
          review_count: Number(p.userRatingCount || 0),
          website: String(p.websiteUri || ""),
          icp_skip: icp.icpSkip,
          icp_reason: icp.icpReason,
          raw_tags_json: "{}",
        });
      }
      if (results.length > 0) {
        return { engineUsed: "Google Places API", resolvedLocation, resolvedPincode, lat, lon, candidates: results };
      }
    }
  }

  // Step 3: Free Zero-Key OpenStreetMap Multi-Source Scrape (Nominatim Bounded Viewbox + Photon Komoot)
  const deltaDeg = Math.min(0.16, Math.max(0.035, (params.radiusKm || 6) * 0.009));
  const queries: Promise<unknown>[] = [];

  if (lat !== null && lon !== null) {
    const viewbox = `${(lon - deltaDeg).toFixed(4)},${(lat + deltaDeg).toFixed(4)},${(lon + deltaDeg).toFixed(4)},${(lat - deltaDeg).toFixed(4)}`;
    queries.push(
      fetchJsonTimeout<Array<{
        name?: string;
        display_name?: string;
        type?: string;
        category?: string;
        address?: Record<string, string>;
        extratags?: Record<string, unknown>;
      }>>(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(osmTerm)}&format=jsonv2&addressdetails=1&extratags=1&bounded=1&viewbox=${viewbox}&limit=30`,
        { headers: osmHeaders },
        6500
      )
    );
  } else {
    queries.push(Promise.resolve(null));
  }

  const cityBias = resolvedLocation.split(",")[0].trim() || location;
  const photonUrl =
    lat !== null && lon !== null
      ? `https://photon.komoot.io/api/?q=${encodeURIComponent(`${osmTerm} ${cityBias}`)}&lat=${lat}&lon=${lon}&limit=25`
      : `https://photon.komoot.io/api/?q=${encodeURIComponent(`${osmTerm} ${location}`)}&limit=25`;

  queries.push(
    fetchJsonTimeout<{
      features?: Array<{
        properties?: Record<string, unknown>;
      }>;
    }>(photonUrl, { headers: osmHeaders }, 6500)
  );

  // Also direct Nominatim query combining keyword + location string
  queries.push(
    fetchJsonTimeout<Array<{
      name?: string;
      display_name?: string;
      type?: string;
      address?: Record<string, string>;
      extratags?: Record<string, unknown>;
    }>>(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(`${osmTerm} ${location}`)}&format=jsonv2&addressdetails=1&extratags=1&countrycodes=in&limit=20`,
      { headers: osmHeaders },
      6500
    )
  );

  const [boundedNom, photonData, directNom] = (await Promise.all(queries)) as [
    Array<{ name?: string; display_name?: string; type?: string; address?: Record<string, string>; extratags?: Record<string, unknown> }> | null,
    { features?: Array<{ properties?: Record<string, unknown> }> } | null,
    Array<{ name?: string; display_name?: string; type?: string; address?: Record<string, string>; extratags?: Record<string, unknown> }> | null
  ];

  for (const item of [...(boundedNom || []), ...(directNom || [])]) {
    const name = String(item.name || (item.display_name || "").split(",")[0] || "").trim();
    if (!name) continue;
    const addrObj = item.address || {};
    const addrText = item.display_name || [addrObj.road, addrObj.suburb, addrObj.city, addrObj.postcode].filter(Boolean).join(", ");
    const areaCity = addrObj.suburb || addrObj.city || addrObj.town || resolvedLocation;
    const postcode = String(addrObj.postcode || resolvedPincode || "");
    const phone = extractOsmPhone(item.extratags);
    const website = String(item.extratags?.website || item.extratags?.["contact:website"] || "");
    const icp = detectIcpClinicType(name, addrText, category);
    pushCandidate({
      name,
      category,
      clinic_type: icp.clinicType,
      chairs_count: 3,
      phone,
      city: areaCity,
      pincode: postcode,
      address: addrText,
      source: "Google Maps / OSM Scrape",
      google_rating: null,
      review_count: 0,
      website,
      icp_skip: icp.icpSkip,
      icp_reason: icp.icpReason,
      raw_tags_json: JSON.stringify(item.extratags || {}),
    });
  }

  for (const f of photonData?.features || []) {
    const p = f.properties || {};
    const osmVal = String(p.osm_value || "").toLowerCase();
    if (["residential", "tertiary", "secondary", "primary", "bus_stop", "suburb", "city"].includes(osmVal)) continue;
    const name = String(p.name || "").trim();
    if (!name) continue;
    const areaCity = String(p.district || p.city || resolvedLocation);
    const postcode = String(p.postcode || resolvedPincode || "");
    const addrText = [p.street, p.district, p.city, p.state, p.postcode].filter(Boolean).join(", ");
    const icp = detectIcpClinicType(name, addrText, category);
    pushCandidate({
      name,
      category,
      clinic_type: icp.clinicType,
      chairs_count: 3,
      phone: "",
      city: areaCity,
      pincode: postcode,
      address: addrText,
      source: "OSM Directory Scrape",
      google_rating: null,
      review_count: 0,
      website: "",
      icp_skip: icp.icpSkip,
      icp_reason: icp.icpReason,
      raw_tags_json: JSON.stringify({ osm_key: p.osm_key, osm_value: p.osm_value }),
    });
  }

  // Prioritize target-pincode matches and non-skip clinics first
  results.sort((a, b) => {
    const aPin = resolvedPincode && a.pincode === resolvedPincode ? 0 : 1;
    const bPin = resolvedPincode && b.pincode === resolvedPincode ? 0 : 1;
    if (aPin !== bPin) return aPin - bPin;
    if (a.icp_skip !== b.icp_skip) return a.icp_skip ? 1 : -1;
    return (b.phone ? 1 : 0) - (a.phone ? 1 : 0);
  });

  return {
    engineUsed: "OpenStreetMap Live (Nominatim + Photon)",
    resolvedLocation,
    resolvedPincode,
    lat,
    lon,
    candidates: results,
  };
}
