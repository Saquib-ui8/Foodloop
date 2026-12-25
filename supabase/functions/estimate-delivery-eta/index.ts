// FoodLoop — Supabase Edge Function: estimate-delivery-eta
// Initial routing provider: OSRM Public API (no key, no billing, demo-tier — not a production SLA).
// AI ETA refinement: Google Gemini REST API via server-side GEMINI_API_KEY secret.
// DO NOT expose GEMINI_API_KEY in frontend code.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface LatLng {
  lat: number;
  lng: number;
}

interface RouteMetrics {
  distanceKm: number;
  baseDurationMinutes: number;
  provider: string;
  trafficIncluded: false;
}

/** Swappable routing provider interface so OSRM can be replaced later without changing callers. */
interface RoutingProvider {
  readonly name: string;
  getRoute(origin: LatLng, destination: LatLng): Promise<RouteMetrics | null>;
}

const osrmPublicProvider: RoutingProvider = {
  name: "osrm-public",
  async getRoute(origin: LatLng, destination: LatLng): Promise<RouteMetrics | null> {
    const baseUrl = Deno.env.get("ROUTING_API_BASE_URL") || "https://router.project-osrm.org";
    const url = `${baseUrl}/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=false`;
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "FoodLoop-India-ETA/1.0" },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const route = data?.routes?.[0];
      if (!route || typeof route.distance !== "number" || typeof route.duration !== "number") {
        return null;
      }
      return {
        distanceKm: Number((route.distance / 1000).toFixed(2)),
        baseDurationMinutes: Math.max(1, Math.round(route.duration / 60)),
        provider: "osrm-public",
        trafficIncluded: false,
      };
    } catch {
      return null;
    }
  },
};

function getRoutingProvider(): RoutingProvider {
  // Future providers can be switched here via ROUTING_PROVIDER env var.
  return osrmPublicProvider;
}

/** Deduplicates repeated comma-separated parts (e.g. duplicate city names) and strips notes. */
function buildAddressCandidates(raw: string): string[] {
  const cleaned = raw
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length < 4) return [];

  // Split on commas, pipes, or em/en dashes often present in delivery notes
  const rawParts = cleaned
    .split(/[,|—–]+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const seen = new Set<string>();
  const parts: string[] = [];
  for (const part of rawParts) {
    const key = part.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      parts.push(part);
    }
  }

  const withIndia = (s: string) => (s.toLowerCase().includes("india") ? s : `${s}, India`);
  const candidates: string[] = [];
  const push = (q: string) => {
    const val = q.trim();
    if (val.length >= 4 && !candidates.includes(val)) candidates.push(val);
  };

  if (parts.length > 0) {
    push(withIndia(parts.join(", ")));
    // Drop leading landmark/building/note segment
    if (parts.length >= 3) {
      push(withIndia(parts.slice(1).join(", ")));
    }
    // Keep last 3 meaningful segments (e.g. locality, city, state/pincode)
    if (parts.length >= 4) {
      push(withIndia(parts.slice(-3).join(", ")));
    }
    // Fallback to Indian pincode + preceding segment if present
    const pinMatch = cleaned.match(/\b[1-9][0-9]{5}\b/);
    if (pinMatch) {
      const cityPart = parts.find((p) => !p.match(/\d{6}/) && p.length >= 3 && p.toLowerCase() !== "india");
      push(cityPart ? `${cityPart}, ${pinMatch[0]}, India` : `${pinMatch[0]}, India`);
    }
  }

  return candidates;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface GeocodeResult {
  coords: LatLng | null;
  provider: string;
  tried: string[];
  lastStatus: string;
}

/** Geocodes using Photon (Komoot, free OSM-based) without retrying on HTTP 403/429. */
async function geocodeWithPhoton(candidates: string[]): Promise<GeocodeResult> {
  let lastStatus = "no_match";
  for (let i = 0; i < candidates.length; i++) {
    const query = candidates[i];
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1&lang=en`;
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "FoodLoop-India-ETA/1.0",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(10000),
      });
      if (res.status === 403 || res.status === 429) {
        return { coords: null, provider: "photon", tried: candidates.slice(0, i + 1), lastStatus: `http_${res.status}` };
      }
      if (!res.ok) {
        lastStatus = `http_${res.status}`;
        continue;
      }
      const data = await res.json();
      const coords = data?.features?.[0]?.geometry?.coordinates;
      // GeoJSON order is [lng, lat]
      const lng = Number(coords?.[0]);
      const lat = Number(coords?.[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        return { coords: { lat, lng }, provider: "photon", tried: candidates.slice(0, i + 1), lastStatus: "ok" };
      }
      lastStatus = "no_match";
    } catch (err) {
      const msg = err instanceof Error ? `${err.name}: ${err.message}` : "unknown_error";
      lastStatus = msg.slice(0, 80);
      // Avoid hanging on repeated timeouts if the endpoint is unreachable
      break;
    }
  }
  return { coords: null, provider: "photon", tried: candidates, lastStatus };
}

/** Straight-line Haversine distance in km (used only to sanity-check geocoded coordinates). */
function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const c =
    s1 * s1 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * s2 * s2;
  return 2 * R * Math.atan2(Math.sqrt(c), Math.sqrt(1 - c));
}

/** Fallback geocoder using Open-Meteo free Geocoding API (locality search only — never bare city collapse). */
async function geocodeWithOpenMeteo(rawAddress: string): Promise<GeocodeResult> {
  const GENERIC_CITY_NAMES = new Set([
    "india", "maharashtra", "delhi", "new delhi", "mumbai", "pune", "thane",
    "navi mumbai", "bengaluru", "bangalore", "hyderabad", "chennai", "kolkata",
    "ahmedabad", "surat", "jaipur", "lucknow", "nagpur", "indore", "bhopal",
  ]);

  const tokens = rawAddress
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b[1-9][0-9]{5}\b/g, " ")
    .split(/[,|—–]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !GENERIC_CITY_NAMES.has(t.toLowerCase()));

  // Deduplicate and try locality/neighborhood names (skip generic city names so two addresses in Mumbai don't collapse!)
  const queries: string[] = [];
  for (const tok of tokens) {
    if (!queries.some((q) => q.toLowerCase() === tok.toLowerCase())) queries.push(tok);
  }
  // Also add stripped directional suffixes (e.g. "Kurla West" -> "Kurla", "Bandra West" -> "Bandra")
  for (const tok of [...queries]) {
    const base = tok.replace(/\s+(west|east|north|south)$/i, "").trim();
    if (
      base.length >= 3 &&
      !GENERIC_CITY_NAMES.has(base.toLowerCase()) &&
      !queries.some((q) => q.toLowerCase() === base.toLowerCase())
    ) {
      queries.push(base);
    }
  }

  let lastStatus = "no_specific_locality_match";
  for (const q of queries.slice(0, 6)) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en&format=json&countryCode=IN`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (!res.ok) {
        lastStatus = `http_${res.status}`;
        continue;
      }
      const data = await res.json();
      const results: Array<{ latitude?: number; longitude?: number; admin1?: string; admin2?: string; name?: string }> =
        Array.isArray(data?.results) ? data.results : [];
      const addrLower = rawAddress.toLowerCase();

      // Strictly prefer results whose state (admin1) or district/city (admin2) appears in the address.
      // Never blindly accept an unrelated state/city match just because it is results[0].
      const hasLocationContext = results.some(
        (r) =>
          (typeof r?.admin1 === "string" && r.admin1.length >= 3 && addrLower.includes(r.admin1.toLowerCase())) ||
          (typeof r?.admin2 === "string" && r.admin2.length >= 3 && addrLower.includes(r.admin2.toLowerCase()))
      );
      const match =
        results.find(
          (r) =>
            typeof r?.admin1 === "string" &&
            addrLower.includes(r.admin1.toLowerCase()) &&
            typeof r?.admin2 === "string" &&
            addrLower.includes(r.admin2.toLowerCase())
        ) ??
        results.find(
          (r) =>
            (typeof r?.admin1 === "string" && r.admin1.length >= 3 && addrLower.includes(r.admin1.toLowerCase())) ||
            (typeof r?.admin2 === "string" && r.admin2.length >= 3 && addrLower.includes(r.admin2.toLowerCase()))
        ) ??
        (!hasLocationContext && results.length === 1 ? results[0] : undefined);

      const lat = Number(match?.latitude);
      const lng = Number(match?.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        return { coords: { lat, lng }, provider: "open-meteo", tried: [q], lastStatus: "ok" };
      }
      lastStatus = results.length > 0 ? "ambiguous_or_wrong_region" : "no_match";
    } catch (err) {
      const msg = err instanceof Error ? `${err.name}: ${err.message}` : "unknown_error";
      lastStatus = msg.slice(0, 80);
      break;
    }
  }
  return { coords: null, provider: "open-meteo", tried: queries.slice(0, 6), lastStatus };
}

async function geocodeAddressIndia(address: string): Promise<GeocodeResult> {
  const candidates = buildAddressCandidates(address);
  if (candidates.length === 0) {
    return { coords: null, provider: "none", tried: [], lastStatus: "empty_or_too_short" };
  }

  const photonRes = await geocodeWithPhoton(candidates);
  if (photonRes.coords) return photonRes;

  const meteoRes = await geocodeWithOpenMeteo(address);
  if (meteoRes.coords) return meteoRes;

  return {
    coords: null,
    provider: `photon+open-meteo`,
    tried: [...photonRes.tried.slice(0, 2), ...meteoRes.tried.slice(0, 2)],
    lastStatus: `photon=${photonRes.lastStatus}; open-meteo=${meteoRes.lastStatus}`,
  };
}

async function refineEtaWithGemini(params: {
  distanceKm: number;
  baseDurationMinutes: number;
  status: string;
  pickupAddress: string;
  deliveryAddress: string;
}): Promise<{ minMinutes: number; maxMinutes: number; note: string; aiUsed: boolean }> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  const fallbackMin = Math.max(5, Math.round(params.baseDurationMinutes * 1.1) + (params.status === "open" || params.status === "assigned" ? 10 : 5));
  const fallbackMax = Math.max(fallbackMin + 10, Math.round(params.baseDurationMinutes * 1.45) + (params.status === "open" || params.status === "assigned" ? 15 : 8));

  if (!apiKey) {
    return {
      minMinutes: fallbackMin,
      maxMinutes: fallbackMax,
      note: "Estimated from OSRM road duration without live traffic (Gemini key not configured).",
      aiUsed: false,
    };
  }

  const prompt = [
    "You estimate realistic food-rescue delivery times in India.",
    `Road distance: ${params.distanceKm} km`,
    `Base road duration (no live traffic): ${params.baseDurationMinutes} minutes`,
    `Current task status: ${params.status}`,
    `Pickup: ${params.pickupAddress}`,
    `Drop-off: ${params.deliveryAddress}`,
    `Current IST hour: ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false })}`,
    'Respond ONLY with compact JSON: {"min_minutes": <int>, "max_minutes": <int>, "note": "<short honest note>"}',
    "Do not claim live GPS or live traffic sensors. Keep range realistic.",
  ].join("\n");

  const model = Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite";
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
        }),
      }
    );
    if (!res.ok) {
      let detail = "";
      try {
        const errBody = await res.json();
        const rawMsg = typeof errBody?.error?.message === "string" ? errBody.error.message : "";
        // Strip anything resembling an API key before surfacing diagnostics
        detail = rawMsg.replace(/AIza[0-9A-Za-z_-]+/g, "[REDACTED]").slice(0, 120);
      } catch {
        detail = "";
      }
      throw new Error(`gemini_http_${res.status} (${model})${detail ? `: ${detail}` : ""}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const parsed = JSON.parse(text);
    const minM = Number(parsed?.min_minutes);
    const maxM = Number(parsed?.max_minutes);
    if (!Number.isFinite(minM) || !Number.isFinite(maxM) || minM <= 0 || maxM < minM) {
      throw new Error("gemini_invalid_bounds");
    }
    return {
      minMinutes: Math.max(5, Math.min(360, Math.round(minM))),
      maxMinutes: Math.max(Math.round(minM) + 5, Math.min(420, Math.round(maxM))),
      note: typeof parsed?.note === "string" && parsed.note.trim()
        ? parsed.note.trim()
        : "AI-refined approximate estimate from OSRM road duration (no live traffic).",
      aiUsed: true,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message.slice(0, 40) : "error";
    return {
      minMinutes: fallbackMin,
      maxMinutes: fallbackMax,
      note: `Estimated from OSRM road duration without live traffic (AI refinement unavailable: ${reason}).`,
      aiUsed: false,
    };
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Authorization required." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: "Invalid or expired session." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const taskId = typeof body?.taskId === "string" ? body.taskId : "";
    if (!taskId) {
      return new Response(JSON.stringify({ error: "taskId is required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: task, error: taskErr } = await userClient
      .from("volunteer_tasks")
      .select("id, status, pickup_address, delivery_address, pickup_lat, pickup_lng, delivery_lat, delivery_lng")
      .eq("id", taskId)
      .single();

    if (taskErr || !task) {
      return new Response(JSON.stringify({ error: "Task not found or access denied." }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const hasPickupCoords = typeof task.pickup_lat === "number" && typeof task.pickup_lng === "number";
    const hasDropoffCoords = typeof task.delivery_lat === "number" && typeof task.delivery_lng === "number";

    const pickupRes = hasPickupCoords
      ? { coords: { lat: task.pickup_lat, lng: task.pickup_lng }, provider: "stored", tried: [], lastStatus: "stored" }
      : await geocodeAddressIndia(task.pickup_address);

    if (!hasPickupCoords && !hasDropoffCoords) {
      await sleep(300); // Light fair-use pacing between pickup and drop-off lookups
    }

    const dropoffRes = hasDropoffCoords
      ? { coords: { lat: task.delivery_lat, lng: task.delivery_lng }, provider: "stored", tried: [], lastStatus: "stored" }
      : await geocodeAddressIndia(task.delivery_address);

    const pickup = pickupRes.coords;
    const dropoff = dropoffRes.coords;

    if (!pickup || !dropoff) {
      const missing: string[] = [];
      if (!pickup) missing.push(`pickup (${pickupRes.provider}:${pickupRes.lastStatus})`);
      if (!dropoff) missing.push(`delivery (${dropoffRes.provider}:${dropoffRes.lastStatus})`);
      return new Response(
        JSON.stringify({
          available: false,
          provider: "osrm-public",
          geocoder: pickupRes.provider !== "stored" ? pickupRes.provider : dropoffRes.provider,
          traffic_included: false,
          note: `ETA unavailable: could not geocode ${missing.join(" and ")}.`,
          diagnostics: {
            pickup_provider: pickupRes.provider,
            pickup_status: pickupRes.lastStatus,
            delivery_provider: dropoffRes.provider,
            delivery_status: dropoffRes.lastStatus,
            pickup_queries_tried: pickupRes.tried,
            delivery_queries_tried: dropoffRes.tried,
          },
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const straightKm = haversineKm(pickup, dropoff);
    const addressesDiffer =
      task.pickup_address.trim().toLowerCase() !== task.delivery_address.trim().toLowerCase();

    if (addressesDiffer && straightKm < 0.25) {
      return new Response(
        JSON.stringify({
          available: false,
          provider: "osrm-public",
          traffic_included: false,
          note: "ETA unavailable: geocoded pickup and delivery points are suspiciously close (< 0.25 km) for different addresses.",
          diagnostics: {
            pickup,
            dropoff,
            pickup_provider: pickupRes.provider,
            delivery_provider: dropoffRes.provider,
            straight_line_km: Number(straightKm.toFixed(2)),
          },
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const routing = getRoutingProvider();
    const metrics = await routing.getRoute(pickup, dropoff);
    if (!metrics) {
      return new Response(
        JSON.stringify({
          available: false,
          provider: routing.name,
          traffic_included: false,
          note: "Routing data is temporarily unavailable from the OSRM demo server.",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const eta = await refineEtaWithGemini({
      distanceKm: metrics.distanceKm,
      baseDurationMinutes: metrics.baseDurationMinutes,
      status: task.status,
      pickupAddress: task.pickup_address,
      deliveryAddress: task.delivery_address,
    });

    const arrivalAt = new Date(Date.now() + eta.maxMinutes * 60000).toISOString();

    const usedCentroid =
      pickupRes.provider === "open-meteo" || dropoffRes.provider === "open-meteo";
    const finalNote = usedCentroid
      ? `${eta.note} (Locality-level estimate: exact landmark coordinates are not yet stored for this task.)`
      : eta.note;

    return new Response(
      JSON.stringify({
        available: true,
        distance_km: metrics.distanceKm,
        base_duration_minutes: metrics.baseDurationMinutes,
        estimated_minutes_min: eta.minMinutes,
        estimated_minutes_max: eta.maxMinutes,
        estimated_arrival_at: arrivalAt,
        provider: metrics.provider,
        traffic_included: metrics.trafficIncluded,
        ai_used: eta.aiUsed,
        approximate_locality: usedCentroid,
        note: finalNote,
        diagnostics: {
          pickup,
          dropoff,
          pickup_provider: pickupRes.provider,
          delivery_provider: dropoffRes.provider,
          straight_line_km: Number(straightKm.toFixed(2)),
        },
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Unexpected error." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
