import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { isForeignKeyViolation, isRecordNotFound } from '../../shared/database/prisma-errors.js';
import { ConflictError, NotFoundError, ValidationError } from '../../shared/errors/app-error.js';
import type {
  CreateLocationInput,
  CreateServiceInput,
  UpdateLocationInput,
  UpdateServiceInput,
} from './catalog.schemas.js';
import {
  fromLocationTypeDb,
  toLocationTypeDb,
  type LocationDto,
  type ServiceDto,
} from './catalog.types.js';

const LOCATION_SELECT = {
  id: true,
  name: true,
  address: true,
  type: true,
  active: true,
} as const satisfies Prisma.LocationSelect;

const SERVICE_SELECT = {
  id: true,
  name: true,
  description: true,
  durationMinutes: true,
  priceCents: true,
  active: true,
  locations: { select: { location: { select: LOCATION_SELECT } } },
} as const satisfies Prisma.ServiceSelect;

type LocationRow = Prisma.LocationGetPayload<{ select: typeof LOCATION_SELECT }>;
type ServiceRow = Prisma.ServiceGetPayload<{ select: typeof SERVICE_SELECT }>;

function toLocationDto(row: LocationRow): LocationDto {
  return { ...row, type: fromLocationTypeDb(row.type) };
}

function toServiceDto({ locations, ...service }: ServiceRow): ServiceDto {
  return {
    ...service,
    locations: locations
      .map(({ location }) => toLocationDto(location))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
  };
}

/** A service that can be booked at a location right now (both active and linked). */
export interface BookableOffering {
  service: { id: string; name: string; durationMinutes: number; priceCents: number };
  location: { id: string; name: string };
}

export function createCatalogService(prisma: PrismaClient) {
  async function assertLocationsBelong(
    tx: Prisma.TransactionClient,
    organizationId: string,
    locationIds: string[],
  ): Promise<void> {
    if (locationIds.length === 0) {
      return;
    }
    const found = await tx.location.count({ where: { organizationId, id: { in: locationIds } } });
    if (found !== locationIds.length) {
      throw new ValidationError([{ field: 'locationIds', message: 'Local não encontrado.' }]);
    }
  }

  async function listServices(
    organizationId: string,
    options: { activeOnly?: boolean } = {},
  ): Promise<ServiceDto[]> {
    const rows = await prisma.service.findMany({
      where: { organizationId, ...(options.activeOnly ? { active: true } : {}) },
      select: SERVICE_SELECT,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toServiceDto);
  }

  async function getService(organizationId: string, id: string): Promise<ServiceDto> {
    const row = await prisma.service.findUnique({
      where: { organizationId_id: { organizationId, id } },
      select: SERVICE_SELECT,
    });
    if (!row) {
      throw new NotFoundError('Service not found.');
    }
    return toServiceDto(row);
  }

  async function createService(
    organizationId: string,
    { locationIds, ...data }: CreateServiceInput,
  ): Promise<ServiceDto> {
    return prisma.$transaction(async (tx) => {
      await assertLocationsBelong(tx, organizationId, locationIds);
      const service = await tx.service.create({ data: { organizationId, ...data } });
      if (locationIds.length > 0) {
        await tx.serviceLocation.createMany({
          data: locationIds.map((locationId) => ({
            organizationId,
            serviceId: service.id,
            locationId,
          })),
        });
      }
      return toServiceDto(
        await tx.service.findUniqueOrThrow({ where: { id: service.id }, select: SERVICE_SELECT }),
      );
    });
  }

  async function updateService(
    organizationId: string,
    id: string,
    { locationIds, ...data }: UpdateServiceInput,
  ): Promise<ServiceDto> {
    return prisma.$transaction(async (tx) => {
      const exists = await tx.service.count({ where: { organizationId, id } });
      if (exists === 0) {
        throw new NotFoundError('Service not found.');
      }
      if (Object.keys(data).length > 0) {
        await tx.service.update({ where: { organizationId_id: { organizationId, id } }, data });
      }
      if (locationIds !== undefined) {
        await assertLocationsBelong(tx, organizationId, locationIds);
        await tx.serviceLocation.deleteMany({ where: { organizationId, serviceId: id } });
        await tx.serviceLocation.createMany({
          data: locationIds.map((locationId) => ({ organizationId, serviceId: id, locationId })),
        });
      }
      return toServiceDto(
        await tx.service.findUniqueOrThrow({ where: { id }, select: SERVICE_SELECT }),
      );
    });
  }

  /** Services with appointment history cannot be deleted; they can be deactivated instead. */
  async function deleteService(organizationId: string, id: string): Promise<void> {
    try {
      await prisma.service.delete({ where: { organizationId_id: { organizationId, id } } });
    } catch (error) {
      if (isRecordNotFound(error)) {
        throw new NotFoundError('Service not found.');
      }
      if (isForeignKeyViolation(error)) {
        throw new ConflictError(
          'SERVICE_IN_USE',
          'This service has appointments. Deactivate it instead of deleting.',
        );
      }
      throw error;
    }
  }

  async function listLocations(
    organizationId: string,
    options: { activeOnly?: boolean } = {},
  ): Promise<LocationDto[]> {
    const rows = await prisma.location.findMany({
      where: { organizationId, ...(options.activeOnly ? { active: true } : {}) },
      select: LOCATION_SELECT,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toLocationDto);
  }

  async function createLocation(
    organizationId: string,
    input: CreateLocationInput,
  ): Promise<LocationDto> {
    const row = await prisma.location.create({
      data: { organizationId, ...input, type: toLocationTypeDb(input.type) },
      select: LOCATION_SELECT,
    });
    return toLocationDto(row);
  }

  async function updateLocation(
    organizationId: string,
    id: string,
    input: UpdateLocationInput,
  ): Promise<LocationDto> {
    try {
      const row = await prisma.location.update({
        where: { organizationId_id: { organizationId, id } },
        data: {
          ...input,
          type: input.type === undefined ? undefined : toLocationTypeDb(input.type),
        },
        select: LOCATION_SELECT,
      });
      return toLocationDto(row);
    } catch (error) {
      if (isRecordNotFound(error)) {
        throw new NotFoundError('Location not found.');
      }
      throw error;
    }
  }

  async function deleteLocation(organizationId: string, id: string): Promise<void> {
    try {
      await prisma.location.delete({ where: { organizationId_id: { organizationId, id } } });
    } catch (error) {
      if (isRecordNotFound(error)) {
        throw new NotFoundError('Location not found.');
      }
      if (isForeignKeyViolation(error)) {
        throw new ConflictError(
          'LOCATION_IN_USE',
          'This location has appointments. Deactivate it instead of deleting.',
        );
      }
      throw error;
    }
  }

  async function findBookableOffering(
    organizationId: string,
    serviceId: string,
    locationId: string,
    db: Prisma.TransactionClient | PrismaClient = prisma,
  ): Promise<BookableOffering | null> {
    const link = await db.serviceLocation.findFirst({
      where: {
        organizationId,
        serviceId,
        locationId,
        service: { active: true },
        location: { active: true },
      },
      select: {
        service: { select: { id: true, name: true, durationMinutes: true, priceCents: true } },
        location: { select: { id: true, name: true } },
      },
    });
    return link;
  }

  return {
    listServices,
    getService,
    createService,
    updateService,
    deleteService,
    listLocations,
    createLocation,
    updateLocation,
    deleteLocation,
    findBookableOffering,
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;
