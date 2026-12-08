import { z } from "zod";
import { SavedPlace } from "@/lib/family-records";

const searchResponseSchema = z.array(
  z.object({
    id: z.string(),
    displayName: z.string(),
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
    category: z.string(),
  }),
);

export type PlaceSearchResult = z.infer<typeof searchResponseSchema>[number];

export interface MapProvider {
  search(query: string): Promise<PlaceSearchResult[]>;
  getEmbedUrl(place: Pick<SavedPlace, "latitude" | "longitude">): string | null;
  getDirectionsUrl(place: Pick<SavedPlace, "latitude" | "longitude">): string | null;
}

export const openStreetMapProvider: MapProvider = {
  async search(query) {
    const response = await fetch(`/api/places/search?q=${encodeURIComponent(query)}`);
    const payload: unknown = await response.json();
    if (!response.ok) throw new Error("Place search is unavailable.");
    return searchResponseSchema.parse(payload);
  },

  getEmbedUrl(place) {
    if (place.latitude === null || place.longitude === null) return null;
    const latitude = place.latitude;
    const longitude = place.longitude;
    const boundingBox = [
      longitude - 0.008,
      latitude - 0.005,
      longitude + 0.008,
      latitude + 0.005,
    ].join(",");
    return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(boundingBox)}&layer=mapnik&marker=${latitude}%2C${longitude}`;
  },

  getDirectionsUrl(place) {
    if (place.latitude === null || place.longitude === null) return null;
    return `https://www.openstreetmap.org/directions?to=${place.latitude}%2C${place.longitude}`;
  },
};
