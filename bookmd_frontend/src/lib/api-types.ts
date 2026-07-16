export type {
  Appointment,
  AppointmentList,
  AvailabilitySlot,
  AvailabilityList,
  User,
  UserList,
  ProviderInfo,
  Organization,
  DeferredResponse,
  Pagination,
  LoginRequest,
  LoginResponse,
  CreateUserRequest,
  CreateAppointmentRequest,
  CancelAppointmentRequest,
  RescheduleAppointmentRequest,
  UpdateUserRequest,
  CreateOrganizationRequest,
} from "@/generated/types.gen";

import type { Appointment as A } from "@/generated/types.gen";
export type AppointmentStatus = A["status"];
export type InFlightEvent = NonNullable<A["in_flight_event"]>;
