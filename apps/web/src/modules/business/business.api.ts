import { apiSend } from '../../shared/api/http-client';
import type {
  Appointment,
  AppointmentStatus,
  BusinessHours,
  BusinessHoursInterval,
  Conversation,
  ConversationMessage,
  Customer,
  Location,
  LocationType,
  SeriesOccurrence,
  Service,
  SkippedOccurrence,
} from './business.types';

function query(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, value);
    }
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const businessPaths = {
  customers: (q?: string) => `/customers${query({ q, limit: '100' })}`,
  customer: (id: string) => `/customers/${id}`,
  services: '/services',
  locations: '/locations',
  businessHours: '/business-hours',
  appointments: (from: string, to: string) => `/appointments${query({ from, to })}`,
  slots: (serviceId: string, locationId: string, from: string, to?: string) =>
    `/availability/slots${query({ serviceId, locationId, from, to })}`,
  dashboard: '/dashboard/summary',
  assistantStatus: '/assistant/status',
  conversations: '/conversations',
  conversation: (id: string) => `/conversations/${id}`,
};

export interface CustomerInput {
  fullName: string;
  phone: string;
  email: string;
  notes: string;
}

export function createCustomer(input: CustomerInput) {
  return apiSend<{ customer: Customer }>('POST', '/customers', input);
}

export function updateCustomer(id: string, input: Partial<CustomerInput>) {
  return apiSend<{ customer: Customer }>('PATCH', `/customers/${id}`, input);
}

export interface ServiceInput {
  name: string;
  description: string;
  durationMinutes: number;
  priceCents: number;
  active: boolean;
  locationIds: string[];
}

export function createService(input: ServiceInput) {
  return apiSend<{ service: Service }>('POST', '/services', input);
}

export function updateService(id: string, input: Partial<ServiceInput>) {
  return apiSend<{ service: Service }>('PATCH', `/services/${id}`, input);
}

export function deleteService(id: string) {
  return apiSend<null>('DELETE', `/services/${id}`);
}

export interface LocationInput {
  name: string;
  address: string;
  type: LocationType;
  active: boolean;
}

export function createLocation(input: LocationInput) {
  return apiSend<{ location: Location }>('POST', '/locations', input);
}

export function updateLocation(id: string, input: Partial<LocationInput>) {
  return apiSend<{ location: Location }>('PATCH', `/locations/${id}`, input);
}

export function deleteLocation(id: string) {
  return apiSend<null>('DELETE', `/locations/${id}`);
}

export function saveBusinessHours(intervals: BusinessHoursInterval[]) {
  return apiSend<BusinessHours>('PUT', '/business-hours', { intervals });
}

export interface AppointmentInput {
  customerId: string;
  serviceId: string;
  locationId: string;
  startsAt: string;
  notes: string;
}

export function createAppointment(input: AppointmentInput) {
  return apiSend<{ appointment: Appointment }>('POST', '/appointments', input);
}

export interface SeriesRuleInput {
  serviceId: string;
  locationId: string;
  startDate: string;
  time: string;
  weekdays: number[];
  sessionsPerMonth: number | null;
  months: number | null;
  sessions: number | null;
}

export function previewSeries(input: SeriesRuleInput) {
  return apiSend<{ timezone: string; occurrences: SeriesOccurrence[] }>(
    'POST',
    '/appointments/series/preview',
    input,
  );
}

export interface SeriesInput {
  customerId: string;
  serviceId: string;
  locationId: string;
  occurrences: string[];
  notes: string;
}

export function createSeries(input: SeriesInput) {
  return apiSend<{ appointments: Appointment[]; skipped: SkippedOccurrence[] }>(
    'POST',
    '/appointments/series',
    input,
  );
}

export function updateAppointment(
  id: string,
  input: { startsAt?: string; status?: AppointmentStatus; notes?: string },
) {
  return apiSend<{ appointment: Appointment }>('PATCH', `/appointments/${id}`, input);
}

export function cancelAppointment(id: string) {
  return apiSend<{ appointment: Appointment }>('POST', `/appointments/${id}/cancel`);
}

export function createConversation() {
  return apiSend<{ conversation: Conversation }>('POST', '/conversations');
}

export function sendConversationMessage(id: string, content: string) {
  return apiSend<{ conversation: Conversation; messages: ConversationMessage[] }>(
    'POST',
    `/conversations/${id}/messages`,
    { content },
  );
}

export function resumeConversation(id: string) {
  return apiSend<{ conversation: Conversation }>('POST', `/conversations/${id}/resume`);
}
