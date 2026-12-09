import { z } from "zod";
import type { ICoordinates } from "../property/property.schema";

// GET /api/public/places?q=
export const placeSearchQuerySchema = z.object({ q: z.string().trim().min(2).max(200) });
export type IPlaceSearchQuery = z.infer<typeof placeSearchQuerySchema>;
export interface IPlace extends ICoordinates {
  label: string;
}
export interface IPlaceSearchResponse {
  items: IPlace[];
}

// POST /api/auth/zalo/location
export const zaloLocationPayloadSchema = z.object({ accessToken: z.string().min(1).max(4096), token: z.string().min(1).max(4096) });
export type IZaloLocationPayload = z.infer<typeof zaloLocationPayloadSchema>;
