import { z } from "zod";
import { hasAppAccess } from "@/lib/auth/require-app-access";

const querySchema = z.string().trim().min(2).max(150);
const nominatimResponseSchema = z.array(
  z.object({
    place_id: z.union([z.string(), z.number()]),
    display_name: z.string(),
    lat: z.string(),
    lon: z.string(),
    type: z.string().optional(),
    class: z.string().optional(),
  }),
);

export async function GET(request: Request) {
  if (!(await hasAppAccess())) {
    return Response.json({ error: "Enter the shared password to continue." }, { status: 401 });
  }

  const search = new URL(request.url).searchParams.get("q");
  const parsedQuery = querySchema.safeParse(search);
  if (!parsedQuery.success) {
    return Response.json({ error: "Enter a place name or address." }, { status: 400 });
  }

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "5");
  url.searchParams.set("q", parsedQuery.data);
  url.searchParams.set("addressdetails", "1");
  if (process.env.GEOCODER_CONTACT) {
    url.searchParams.set("email", process.env.GEOCODER_CONTACT);
  }

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "SVAR-family-construction-app/1.0",
        "Accept-Language": "hi,en;q=0.8",
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      console.error("OpenStreetMap place search returned an error.", response.status);
      return Response.json({ error: "Place search is temporarily unavailable." }, { status: 502 });
    }
    const parsedResults = nominatimResponseSchema.safeParse(await response.json());
    if (!parsedResults.success) {
      console.error("OpenStreetMap place search returned unexpected data.");
      return Response.json({ error: "Place search returned invalid results." }, { status: 502 });
    }
    const results = parsedResults.data.flatMap((result) => {
      const latitude = Number(result.lat);
      const longitude = Number(result.lon);
      if (
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180
      ) {
        return [];
      }
      return [{
        id: String(result.place_id),
        displayName: result.display_name,
        latitude,
        longitude,
        category: result.type ?? result.class ?? "place",
      }];
    });
    return Response.json(results);
  } catch (error) {
    console.error(
      "OpenStreetMap place search failed.",
      error instanceof Error ? error.name : "Unknown error",
    );
    return Response.json({ error: "Place search is temporarily unavailable." }, { status: 502 });
  }
}
