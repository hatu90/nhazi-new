import type { IZaloGateway } from "@/server/shared/auth";
import type { IUseCase } from "@/server/shared/usecase";
import type { ICoordinates } from "../property/property.schema";
import type { IPlace, IPlaceSearchQuery, IPlaceSearchResponse, IZaloLocationPayload } from "./location.schema";

export interface IGeocoder {
  /** best matches for a free-text place in Vietnam, best first */
  search(text: string): Promise<IPlace[]>;
}

export class SearchPlacesUseCase implements IUseCase<IPlaceSearchQuery, IPlaceSearchResponse> {
  constructor(private readonly geocoder: IGeocoder) {}
  async execute({ q }: IPlaceSearchQuery) {
    return { items: await this.geocoder.search(q) };
  }
}

/** Exchanges the one-time token from Zalo's `getLocation()` for coordinates. Nothing is stored. */
export class ResolveZaloLocationUseCase implements IUseCase<IZaloLocationPayload, ICoordinates> {
  constructor(private readonly zalo: IZaloGateway) {}
  execute({ accessToken, token }: IZaloLocationPayload) {
    return this.zalo.getLocation(accessToken, token);
  }
}
