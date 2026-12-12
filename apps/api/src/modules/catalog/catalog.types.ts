import type { LocationType as LocationTypeDb } from '../../generated/prisma/enums.js';

export const LOCATION_TYPES = ['clinic', 'home_visit', 'other'] as const;
export type LocationType = (typeof LOCATION_TYPES)[number];

const TYPE_TO_DB: Record<LocationType, LocationTypeDb> = {
  clinic: 'CLINIC',
  home_visit: 'HOME_VISIT',
  other: 'OTHER',
};

const TYPE_FROM_DB: Record<LocationTypeDb, LocationType> = {
  CLINIC: 'clinic',
  HOME_VISIT: 'home_visit',
  OTHER: 'other',
};

export function toLocationTypeDb(type: LocationType): LocationTypeDb {
  return TYPE_TO_DB[type];
}

export function fromLocationTypeDb(type: LocationTypeDb): LocationType {
  return TYPE_FROM_DB[type];
}

export interface LocationDto {
  id: string;
  name: string;
  address: string | null;
  type: LocationType;
  active: boolean;
}

export interface ServiceDto {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  priceCents: number;
  active: boolean;
  locations: LocationDto[];
}
