export type Language = 'my' | 'en';

export type AppTab = 'book' | 'charter' | 'fleet' | 'admin';

export type RouteId = 'tgo-ygn' | 'ygn-tgo';

export type SeatLayoutType = '5-seater' | '7-seater';

export type SeatTier = 'front' | 'window' | 'middle';

export type SeatVisualState = 'available' | 'selected' | 'booked' | 'locked';

export type BookingType = 'seat' | 'charter';

export type BookingStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Picked Up'
  | 'Completed'
  | 'Cancelled';

export type PaymentMethod = 'KBZPay' | 'WavePay' | 'AYA Pay' | 'Cash';

export interface SeatDefinition {
  id: string;
  code: string;
  row: number;
  col: number;
  tier: SeatTier;
  labelEn: string;
  labelMy: string;
}

export interface Vehicle {
  id: string;
  name: string;
  model: string;
  plateNumber: string;
  layout: SeatLayoutType;
  batteryRangeKm: number;
  batteryNote: string;
  charterPriceMmk: number;
  photoUrl: string;
  color: string;
  features: string[];
  driverName: string;
  driverPhone: string;
  active: boolean;
}

export interface SeatPricing {
  front: number;
  window: number;
  middle: number;
}

export interface Trip {
  id: string;
  vehicleId: string;
  route: RouteId;
  date: string; // YYYY-MM-DD
  departureTime: string; // HH:mm (24h)
  etaDurationMinutes: number;
  pricing: SeatPricing;
  lockedSeatIds: string[];
  notes?: string;
}

export interface Booking {
  id: string;
  referenceCode: string;
  type: BookingType;
  route: RouteId;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  tripId?: string;
  vehicleId: string;
  seatIds: string[];
  passengerName: string;
  passengerPhone: string;
  pickupPoint: string;
  dropoffPoint: string;
  paymentMethod: PaymentMethod;
  paymentNote?: string;
  totalFareMmk: number;
  status: BookingStatus;
  createdAt: string;
}

export interface AvailabilityConflict {
  kind: 'charter' | 'trip';
  referenceId: string;
  label: string;
  date: string;
  time: string;
  route: RouteId;
}

export interface AvailabilityResult {
  available: boolean;
  conflict?: AvailabilityConflict;
}

export interface DailyAnalytics {
  seatsSold: number;
  totalSeatCapacity: number;
  chartersCount: number;
  occupancyRate: number;
  estimatedRevenueMmk: number;
  pendingCount: number;
  activeTripsCount: number;
}

export interface AppDatabase {
  version: number;
  vehicles: Vehicle[];
  trips: Trip[];
  bookings: Booking[];
  updatedAt: string;
}

export interface AdminSession {
  email: string;
  displayName: string;
  loggedInAt: string;
}
