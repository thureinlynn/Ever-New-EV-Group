export type Language = 'my' | 'en';

export type AppTab = 'book' | 'charter' | 'orders' | 'profile';

export type CityId = string;

export type RouteId = string;

export interface CityConfig {
  id: CityId;
  code: string;
  nameMm: string;
  nameEn: string;
  hubLabelMm: string;
  hubLabelEn: string;
  defaultPickupMm: string;
  defaultPickupEn: string;
  defaultDropoffMm: string;
  defaultDropoffEn: string;
  charterPickupMm: string;
  charterPickupEn: string;
  mapX: number; // Normalized 0..100 X coordinate on hero map canvas
  mapY: number; // Normalized 0..100 Y coordinate on hero map canvas
  highwayKmFromYangon?: number;
  isActive: boolean;
}

export interface RouteConfig {
  id: RouteId;
  originCityId: CityId;
  destinationCityId: CityId;
  distanceKm: number;
  durationMinutes: number;
  defaultPricing: SeatPricing;
  defaultCharterPriceMmk: number;
  availableSchedules?: string[];
  evHubLabel?: string;
  isActive: boolean;
}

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

export type DispatchStatus =
  | 'unassigned'
  | 'assigned'
  | 'en_route_pickup'
  | 'picked_up'
  | 'completed';

export type DriverSource = 'custom' | 'account';

export type PaymentMethod = 'KBZPay' | 'WavePay' | 'AYA Pay' | 'Cash';

export type PaymentStatus = 'unpaid' | 'paid';

export type UserRole = 'user' | 'admin' | 'owner' | 'driver';

export interface EmergencyContact {
  name: string;
  relation: string;
  phone: string;
}

export interface DriverProfile {
  id: string; // Lowercase email doc id in Firestore `drivers/{email}`
  authUid: string;
  email: string;
  role: 'driver';
  fullName: string;
  photoUrl?: string;
  photoDataUrl?: string; // Resized JPEG data URL stored in Firestore for Spark Plan
  nrc: string;
  licenseNumber: string;
  licenseExpiryDate: string; // YYYY-MM-DD
  phone: string;
  viberNumber: string;
  address: string;
  notes?: string;
  emergencyContacts: EmergencyContact[];
  active: boolean;
  hireDate?: string;
  bloodGroup?: string;
  languageShiftNotes?: string;
  bankPayoutRef?: string;
  assignedVehicleId?: string;
  addedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DriverCashSettlement {
  id: string;
  driverEmail: string;
  driverId: string;
  driverName: string;
  amountMmk: number;
  date: string; // YYYY-MM-DD
  note?: string;
  recordedBy: string;
  createdAt: string;
}

export interface DriverCashBalanceSummary {
  cashCollectedMmk: number;
  cashPendingMmk: number;
  cashClearedMmk: number;
  cashBalanceOwedMmk: number;
  cashCreditOverpaidMmk: number;
  digitalTotalMmk: number;
  totalGrossMmk: number;
  cashTripsCount: number;
  completedTripsCount: number;
}

export interface DriverLiveLocation {
  driverId: string; // Keyed by authUid (or driver id in offline mode)
  driverEmail: string;
  driverName: string;
  vehicleId?: string;
  plateNumber?: string;
  bookingId?: string;
  dispatchStatus?: DispatchStatus;
  lat: number;
  lng: number;
  heading?: number | null;
  speed?: number | null;
  updatedAt: string;
}

export interface SeatDefinition {
  id: string;
  code: string;
  row: number;
  col: number;
  tier: SeatTier;
  labelEn: string;
  labelMy: string;
}

export interface CarConflictSlot {
  bookingId: string;
  type: 'charter' | 'trip';
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  route: RouteId;
  label: string;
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
  photoDataUrl?: string;
  color: string;
  features: string[];
  driverName: string;
  driverPhone: string;
  driverViber?: string;
  driverSource?: DriverSource;
  assignedDriverId?: string;
  assignedDriverEmail?: string;
  assignedDriverName?: string;
  active: boolean;
  activeSlots?: CarConflictSlot[];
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
  originCityId?: CityId;
  destinationCityId?: CityId;
  date: string; // YYYY-MM-DD
  departureTime: string; // HH:mm (24h)
  etaDurationMinutes: number;
  pricing: SeatPricing;
  lockedSeatIds: string[];
  bookedSeatIds?: string[];
  status?: 'active' | 'cancelled';
  notes?: string;
}

export interface Booking {
  id: string;
  referenceCode: string;
  type: BookingType;
  route: RouteId;
  originCityId?: CityId;
  destinationCityId?: CityId;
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
  paymentStatus?: PaymentStatus;
  paidAt?: string;
  paidConfirmedBy?: string;
  totalFareMmk: number;
  status: BookingStatus;
  dispatchStatus?: DispatchStatus;
  assignedDriverId?: string;
  assignedDriverEmail?: string;
  assignedDriverName?: string;
  assignedDriverPhone?: string;
  assignedDriverViber?: string;
  assignedAt?: string;
  approvedAt?: string;
  acceptedAt?: string;
  pickedUpAt?: string;
  completedAt?: string;
  userId?: string;
  userEmail?: string;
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

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  role: UserRole;
  provider: 'password' | 'google' | 'demo';
  createdAt: string;
  updatedAt: string;
}

export interface AdminAccount {
  email: string;
  displayName: string;
  role: 'owner' | 'admin';
  active: boolean;
  addedBy: string;
  createdAt: string;
}

export interface AdminSession {
  email: string;
  displayName: string;
  role: 'owner' | 'admin';
  loggedInAt: string;
}

export type ExpenseCategory =
  | 'Charging'
  | 'Driver'
  | 'Toll'
  | 'Maintenance'
  | 'Gate'
  | 'Other';

export interface ExpenseEntry {
  id: string;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  description: string;
  amountMmk: number;
  paymentMethod: PaymentMethod;
  vehicleId?: string;
  recordedBy: string;
  createdAt: string;
}

export type ErpPeriod = 'today' | 'week' | 'month' | 'all' | 'custom';

export interface PaymentMethodSummary {
  method: PaymentMethod;
  count: number;
  grossMmk: number;
  paidMmk: number;
  pendingMmk: number;
}

export interface VehicleSettlement {
  vehicleId: string;
  vehicleName: string;
  plateNumber: string;
  driverName: string;
  tripsCount: number;
  seatsSold: number;
  chartersCount: number;
  grossRevenueMmk: number;
  collectedMmk: number;
  expensesMmk: number;
  netContributionMmk: number;
}

export interface ErpSummary {
  totalBookings: number;
  seatBookingsCount: number;
  charterBookingsCount: number;
  seatsSold: number;
  grossSalesMmk: number;
  collectedMmk: number;
  pendingMmk: number;
  seatRevenueMmk: number;
  charterRevenueMmk: number;
  expensesMmk: number;
  netProfitMmk: number;
  avgOrderMmk: number;
  cancelledCount: number;
}

export type NotificationAudience = 'user' | 'admin' | 'driver';

export type NotificationKind =
  | 'booking_created'
  | 'booking_confirmed'
  | 'booking_cancelled'
  | 'payment_confirmed'
  | 'driver_assigned'
  | 'driver_en_route'
  | 'driver_picked_up'
  | 'trip_completed';

export interface AppNotification {
  id: string;
  audience: NotificationAudience;
  kind: NotificationKind;
  bookingId: string;
  referenceCode: string;
  bookingType: BookingType;
  route: RouteId;
  date: string;
  time: string;
  passengerName: string;
  passengerPhone?: string;
  seatLabel?: string;
  totalFareMmk: number;
  titleEn: string;
  titleMy: string;
  messageEn: string;
  messageMy: string;
  targetUserId?: string;
  targetUserEmail?: string;
  actorUid?: string;
  read: boolean;
  createdAt: string;
}
