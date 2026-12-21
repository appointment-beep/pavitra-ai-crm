/** Verified Multi-Source Local Business & Dental Clinic Scraper for PavitraAI CRM (India). */

import { normalizeIndianPhone, normalizeIndustry } from "./helpers";

export interface ScrapedCandidateInput {
  name: string;
  contact_person: string;
  category: string;
  clinic_type: string;
  chairs_count: number;
  phone: string;
  email: string;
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
const MULTI_BRANCH_RE = /\b(multi[\s-]?branch|implant centre|orthodontic centre|super speciality|multispeciality|chains)\b/i;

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

export function isValidRealIndianPhone(raw: string): string {
  const norm = normalizeIndianPhone(raw);
  if (!norm) return "";
  const digits = norm.replace(/\D/g, "");
  const ten = digits.startsWith("91") && digits.length === 12 ? digits.slice(2) : digits;
  // Reject obvious dummy/placeholder phone numbers
  if (!ten || ten.length < 8 || ten.length > 12) return "";
  if (/^(\d)\1{6,}$/.test(ten)) return "";
  if (["1234567890", "0987654321", "9876543210", "0123456789"].includes(ten)) return "";
  if (digits.length === 12 && digits.startsWith("91") && !/^[6-9]\d{9}$/.test(ten) && !/^[1-8]\d{7,9}$/.test(ten)) {
    return "";
  }
  return norm;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function cleanEmail(raw: string): string {
  const e = raw.trim().toLowerCase().replace(/^mailto:/, "").split("?")[0];
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,10}$/.test(e)) return "";
  const bad = ["example.com", "wixpress.com", "sentry.io", "domain.com", "email.com", "wordpress.com", "godaddy.com", "png", "jpg", "webp", "svg"];
  if (bad.some((b) => e.includes(b) || e.endsWith(`.${b}`))) return "";
  if (e.startsWith("noreply@") || e.startsWith("no-reply@")) return "";
  return e;
}

function cleanDoctorMatch(raw: string): string {
  const s = raw.replace(/\s+/g, " ").trim();
  if (/appointment|clinic|dental|care|book|schedule|today|specialist|center|centre|hospital/i.test(s)) return "";
  const words = s.split(" ");
  if (words.length < 2 || words.length > 4) return "";
  return s;
}

async function fetchHtmlTimeout(url: string, timeoutMs = 3500): Promise<string> {
  if (!/^https?:\/\//i.test(url)) return "";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });
    if (!resp.ok) return "";
    const text = await resp.text();
    return text.slice(0, 180000);
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

export async function enrichFromClinicWebsite(websiteUrl: string): Promise<{ phone: string; email: string; doctorName: string }> {
  if (!websiteUrl) return { phone: "", email: "", doctorName: "" };
  const normalizedUrl = /^https?:\/\//i.test(websiteUrl) ? websiteUrl : `https://${websiteUrl}`;
  const html = await fetchHtmlTimeout(normalizedUrl, 3600);
  if (!html) return { phone: "", email: "", doctorName: "" };

  const extractFromHtml = (doc: string) => {
    let phone = "";
    const telMatches = doc.match(/href=["']tel:([^"']+)["']/gi) || [];
    for (const tm of telMatches) {
      const candidate = isValidRealIndianPhone(tm.replace(/href=["']tel:/i, "").replace(/["']$/, ""));
      if (candidate) {
        phone = candidate;
        break;
      }
    }
    if (!phone) {
      const textPhones = doc.match(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/g) || [];
      for (const tp of textPhones) {
        const candidate = isValidRealIndianPhone(tp);
        if (candidate) {
          phone = candidate;
          break;
        }
      }
    }

    let email = "";
    const mailMatches = doc.match(/href=["']mailto:([^"']+)["']/gi) || [];
    for (const mm of mailMatches) {
      const c = cleanEmail(mm.replace(/href=["']mailto:/i, "").replace(/["']$/, ""));
      if (c) {
        email = c;
        break;
      }
    }
    if (!email) {
      const rawEmails = doc.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,10}/g) || [];
      for (const re of rawEmails) {
        const c = cleanEmail(re);
        if (c) {
          email = c;
          break;
        }
      }
    }

    let doctorName = "";
    const plain = doc.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");
    const drMatches = plain.match(/\bDr\.?\s+[A-Z][a-z]{2,18}(?:\s+[A-Z][a-z]{2,18}){0,2}/g) || [];
    for (const dm of drMatches) {
      const clean = cleanDoctorMatch(dm);
      if (clean) {
        doctorName = clean.startsWith("Dr.") ? clean : clean.replace(/^Dr\s+/, "Dr. ");
        break;
      }
    }
    return { phone, email, doctorName };
  };

  const primary = extractFromHtml(html);
  if (primary.phone && primary.email && primary.doctorName) return primary;

  // Try /contact if anything is still missing
  try {
    const u = new URL(normalizedUrl);
    if (u.pathname === "/" || u.pathname === "") {
      const contactHtml = await fetchHtmlTimeout(`${u.origin}/contact`, 2500);
      if (contactHtml) {
        const sec = extractFromHtml(contactHtml);
        return {
          phone: primary.phone || sec.phone,
          email: primary.email || sec.email,
          doctorName: primary.doctorName || sec.doctorName,
        };
      }
    }
  } catch {}
  return primary;
}

function buildQueryKeyword(keyword: string): { osmTerms: string[]; category: string } {
  const k = keyword.trim().toLowerCase();
  if (!k || /dental|dentist|implant|ortho|aligner|endodont|smile|rct/.test(k)) {
    return { osmTerms: [k || "dental", "dentist", "dental clinic", "dental implant"], category: "clinic" };
  }
  return { osmTerms: [k], category: normalizeIndustry(k) };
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
  return raw ? isValidRealIndianPhone(raw) : "";
}

function extractOsmEmail(tags: Record<string, unknown> | undefined): string {
  if (!tags) return "";
  const raw = String(tags.email || tags["contact:email"] || "").trim();
  return raw ? cleanEmail(raw) : "";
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
  verifiedOnly?: boolean;
  googlePlacesApiKey?: string;
  serperApiKey?: string;
}): Promise<{
  engineUsed: string;
  resolvedLocation: string;
  resolvedPincode: string;
  lat: number | null;
  lon: number | null;
  unverifiedMappedCount: number;
  candidates: ScrapedCandidateInput[];
}> {
  const location = params.location.trim();
  const verifiedOnly = params.verifiedOnly !== false;
  const { osmTerms, category } = buildQueryKeyword(params.keyword);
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

  const rawList: ScrapedCandidateInput[] = [];
  const seenNames = new Set<string>();

  const pushRaw = (c: ScrapedCandidateInput, itemLat?: number, itemLon?: number) => {
    const key = cleanKey(c.name);
    if (!key || key.length < 4 || seenNames.has(key)) return;
    if (/^(dental|clinic|dentist|dental clinic|dental care|hospital|gym|cafe)$/i.test(c.name.trim())) return;
    if (/\b(road|marg|chowk|colony|sector|bus stop|metro station|park|apartment)\b/i.test(c.name) && !/clinic|dental|hospital|care|studio|center|centre|ortho|gym|cafe|legal/i.test(c.name)) {
      return;
    }
    if (lat !== null && lon !== null && itemLat && itemLon) {
      if (haversineKm(lat, lon, itemLat, itemLon) > (params.radiusKm || 8) + 4) return;
    }
    seenNames.add(key);
    rawList.push(c);
  };

  let engineUsed = "OpenStreetMap + Clinic Website Verifier";

  // Step 2A: Serper Google Maps API (if configured — returns verified Google Maps phone, rating, reviews & site)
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
      engineUsed = "Google Maps Verified (Serper) + Website Enricher";
      for (const p of serperData.places) {
        const name = String(p.title || "").trim();
        if (!name) continue;
        const addr = String(p.address || resolvedLocation);
        const icp = detectIcpClinicType(name, addr, category);
        const pin = (addr.match(/\b\d{6}\b/) || [])[0] || resolvedPincode;
        pushRaw({
          name,
          contact_person: "",
          category,
          clinic_type: icp.clinicType,
          chairs_count: icp.clinicType === "budget_solo" ? 1 : 3,
          phone: p.phoneNumber ? isValidRealIndianPhone(p.phoneNumber) : "",
          email: "",
          city: resolvedLocation,
          pincode: pin,
          address: addr,
          source: "Google Maps Verified",
          google_rating: typeof p.rating === "number" ? p.rating : null,
          review_count: Number(p.ratingCount || 0),
          website: String(p.website || ""),
          icp_skip: icp.icpSkip,
          icp_reason: icp.icpReason,
          raw_tags_json: JSON.stringify({ type: p.type || "" }),
        });
      }
    }
  }

  // Step 2B: Google Places API (New) (if configured)
  if (!rawList.length && params.googlePlacesApiKey) {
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
      engineUsed = "Google Places API Verified + Website Enricher";
      for (const p of gpData.places) {
        const name = String(p.displayName?.text || "").trim();
        if (!name) continue;
        const addr = String(p.formattedAddress || resolvedLocation);
        const icp = detectIcpClinicType(name, addr, category);
        const pin = (addr.match(/\b\d{6}\b/) || [])[0] || resolvedPincode;
        pushRaw({
          name,
          contact_person: "",
          category,
          clinic_type: icp.clinicType,
          chairs_count: 3,
          phone: isValidRealIndianPhone(p.internationalPhoneNumber || p.nationalPhoneNumber || ""),
          email: "",
          city: resolvedLocation,
          pincode: pin,
          address: addr,
          source: "Google Places Verified",
          google_rating: typeof p.rating === "number" ? p.rating : null,
          review_count: Number(p.userRatingCount || 0),
          website: String(p.websiteUri || ""),
          icp_skip: icp.icpSkip,
          icp_reason: icp.icpReason,
          raw_tags_json: "{}",
        });
      }
    }
  }

  // Step 3: Free Zero-Key OpenStreetMap Nominatim (bounded viewbox + extratags) + Website Verification Crawl
  if (!rawList.length) {
    const deltaDeg = Math.min(0.14, Math.max(0.04, (params.radiusKm || 8) * 0.009));
    const cityToken = resolvedLocation.split(",")[0].trim() || location;
    const queries: Promise<unknown>[] = [];

    if (lat !== null && lon !== null) {
      const viewbox = `${(lon - deltaDeg).toFixed(4)},${(lat + deltaDeg).toFixed(4)},${(lon + deltaDeg).toFixed(4)},${(lat - deltaDeg).toFixed(4)}`;
      for (const term of osmTerms.slice(0, 2)) {
        queries.push(
          fetchJsonTimeout(
            `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(term)}&format=jsonv2&addressdetails=1&extratags=1&bounded=1&viewbox=${viewbox}&limit=30`,
            { headers: osmHeaders },
            6500
          )
        );
      }
    }
    queries.push(
      fetchJsonTimeout(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(`${osmTerms[0]} ${cityToken}`)}&format=jsonv2&addressdetails=1&extratags=1&countrycodes=in&limit=25`,
        { headers: osmHeaders },
        6500
      )
    );

    const nomResponses = (await Promise.all(queries)) as Array<Array<{
      lat?: string;
      lon?: string;
      name?: string;
      display_name?: string;
      type?: string;
      address?: Record<string, string>;
      extratags?: Record<string, unknown>;
    }> | null>;

    for (const batch of nomResponses) {
      for (const item of batch || []) {
        const name = String(item.name || (item.display_name || "").split(",")[0] || "").trim();
        if (!name) continue;
        const addrObj = item.address || {};
        const addrText = item.display_name || [addrObj.road, addrObj.suburb, addrObj.city, addrObj.postcode].filter(Boolean).join(", ");
        const areaCity = addrObj.suburb || addrObj.city || addrObj.town || resolvedLocation;
        const postcode = String(addrObj.postcode || resolvedPincode || "");
        const phone = extractOsmPhone(item.extratags);
        const email = extractOsmEmail(item.extratags);
        const website = String(item.extratags?.website || item.extratags?.["contact:website"] || "");
        const icp = detectIcpClinicType(name, addrText, category);
        pushRaw(
          {
            name,
            contact_person: "",
            category,
            clinic_type: icp.clinicType,
            chairs_count: 3,
            phone,
            email,
            city: areaCity,
            pincode: postcode,
            address: addrText,
            source: "Verified OSM / Website",
            google_rating: null,
            review_count: 0,
            website,
            icp_skip: icp.icpSkip,
            icp_reason: icp.icpReason,
            raw_tags_json: JSON.stringify(item.extratags || {}),
          },
          item.lat ? Number(item.lat) : undefined,
          item.lon ? Number(item.lon) : undefined
        );
      }
    }
  }

  // Step 4: Live Clinic Website Enricher (crawls each clinic's own website for verified phone, email & Doctor Name)
  const toCrawl = rawList.filter((c) => c.website && (!c.phone || !c.email || !c.contact_person)).slice(0, 15);
  await Promise.all(
    toCrawl.map(async (c) => {
      const enriched = await enrichFromClinicWebsite(c.website);
      if (!c.phone && enriched.phone) c.phone = enriched.phone;
      if (!c.email && enriched.email) c.email = enriched.email;
      if (!c.contact_person && enriched.doctorName) c.contact_person = enriched.doctorName;
    })
  );

  // Step 5: Strict Real-Lead Verification Filter (never pass unverified / no-phone junk if verifiedOnly is ON)
  const verifiedList = rawList.filter((c) => Boolean(c.phone && isValidRealIndianPhone(c.phone)));
  const unverifiedMappedCount = Math.max(0, rawList.length - verifiedList.length);
  const finalCandidates = verifiedOnly ? verifiedList : rawList;

  finalCandidates.sort((a, b) => {
    if (a.icp_skip !== b.icp_skip) return a.icp_skip ? 1 : -1;
    const aRich = (a.phone ? 2 : 0) + (a.email ? 1 : 0) + (a.contact_person ? 1 : 0);
    const bRich = (b.phone ? 2 : 0) + (b.email ? 1 : 0) + (b.contact_person ? 1 : 0);
    return bRich - aRich;
  });

  return {
    engineUsed,
    resolvedLocation,
    resolvedPincode,
    lat,
    lon,
    unverifiedMappedCount,
    candidates: finalCandidates,
  };
}
