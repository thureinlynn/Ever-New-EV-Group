import type { Language } from '../types';

export interface TranslationStrings {
  brandTagline: string;
  nav: {
    book: string;
    charter: string;
    orders: string;
    profile: string;
  };
  corridor: {
    title: string;
    distance: string;
    duration: string;
    evExpress: string;
  };
  pwa: {
    bannerTitle: string;
    bannerDesc: string;
    installBtn: string;
    dismiss: string;
    iosGuideTitle: string;
    iosStep1: string;
    iosStep2: string;
    iosStep3: string;
    close: string;
    offlineBadge: string;
  };
  common: {
    today: string;
    tomorrow: string;
    cancel: string;
    confirm: string;
    save: string;
    delete: string;
    edit: string;
    close: string;
    search: string;
    all: string;
    available: string;
    unavailable: string;
    seatsLeft: string;
    from: string;
    dep: string;
    eta: string;
    driver: string;
    range: string;
    plate: string;
    layout: string;
    frontRow: string;
    windowSeat: string;
    middleSeat: string;
  };
  bookSeat: {
    heroTitle: string;
    heroSubtitle: string;
    selectRoute: string;
    selectDate: string;
    scheduledTripsTitle: string;
    noTripsTitle: string;
    noTripsDesc: string;
    selectSeatsBtn: string;
    soldOutBtn: string;
    seatMapTitle: string;
    legendAvailable: string;
    legendSelected: string;
    legendBooked: string;
    legendLocked: string;
    selectedSeats: string;
    noSeatSelected: string;
    totalFare: string;
    passengerFormTitle: string;
    passengerName: string;
    passengerPhone: string;
    pickupPoint: string;
    dropoffPoint: string;
    paymentMethod: string;
    paymentNote: string;
    confirmBookingBtn: string;
    fillRequiredError: string;
    driverLabel: string;
  };
  charter: {
    heroTitle: string;
    heroSubtitle: string;
    dateLabel: string;
    timeLabel: string;
    routeLabel: string;
    conflictNotice: string;
    bookCharterBtn: string;
    blockedReasonTrip: string;
    blockedReasonCharter: string;
    flatRateLabel: string;
    modalTitle: string;
    confirmCharterBtn: string;
    turnaroundHint: string;
  };
  fleet: {
    heroTitle: string;
    heroSubtitle: string;
    charterThisCar: string;
    charterRate: string;
    capacity: string;
    specsTitle: string;
  };
  ticket: {
    confirmedTitle: string;
    charterConfirmedTitle: string;
    referenceCode: string;
    route: string;
    schedule: string;
    vehicle: string;
    seats: string;
    wholeCar: string;
    passenger: string;
    pickupDropoff: string;
    payment: string;
    total: string;
    doneBtn: string;
    copyBtn: string;
    copied: string;
    invoiceTitle: string;
    receiptTitle: string;
    statusPaid: string;
    statusUnpaid: string;
    paidAtLabel: string;
    confirmedByLabel: string;
    printBtn: string;
  };
  admin: {
    loginTitle: string;
    loginSubtitle: string;
    emailLabel: string;
    passwordLabel: string;
    signInBtn: string;
    invalidCreds: string;
    securityNotice: string;
    demoHint: string;
    logoutBtn: string;
    dashboardTitle: string;
    tabBookings: string;
    tabSeatSales: string;
    tabTrips: string;
    tabFleet: string;
    tabErp: string;
    tabAdmins: string;
    tabData: string;
    manageSeatsBtn: string;
    statSeatsSold: string;
    statCharters: string;
    statOccupancy: string;
    statRevenue: string;
    filterSeat: string;
    filterCharter: string;
    addVehicleBtn: string;
    addTripBtn: string;
    exportJsonBtn: string;
    importJsonBtn: string;
    resetDemoBtn: string;
    resetConfirmTitle: string;
    resetConfirmMsg: string;
    deleteVehicleTitle: string;
    deleteVehicleMsg: string;
    conflictWarning: string;
    noBookings: string;
    dataPortabilityDesc: string;
    importSuccess: string;
  };
}

export const TRANSLATIONS: Record<Language, TranslationStrings> = {
  my: {
    brandTagline: 'မြန်မာမြို့ကြီးများ ချိတ်ဆက် EV အမြန်ယာဉ်',
    nav: {
      book: 'ထိုင်ခုံမှာ',
      charter: 'ကားငှား',
      orders: 'အော်ဒါ',
      profile: 'အကောင့်',
    },
    corridor: {
      title: 'Ever New EV အမြန်လမ်း',
      distance: '၂၈၀ ကီလိုမီတာ',
      duration: '၄ နာရီ ၃၀ မိနစ်',
      evExpress: '၁၀၀% လျှပ်စစ်ကား',
    },
    pwa: {
      bannerTitle: 'Ever New EV App ကို ဖုန်းတွင် ထည့်သွင်းပါ',
      bannerDesc: 'လျင်မြန်စွာ ထိုင်ခုံမှာယူရန်နှင့် အင်တာနက်မကောင်းချိန်တွင်ပါ အချိန်ဇယားကြည့်ရန်',
      installBtn: 'App ထည့်သွင်းရန်',
      dismiss: 'နောက်မှ',
      iosGuideTitle: 'iPhone / iPad တွင် ထည့်သွင်းနည်း',
      iosStep1: '၁။ Safari အောက်ခြေရှိ Share (မျှဝေရန်) ခလုတ်ကို နှိပ်ပါ။',
      iosStep2: '၂။ အောက်သို့ ဆွဲချပြီး "Add to Home Screen" ကို ရွေးပါ။',
      iosStep3: '၃။ ညာဘက်အပေါ်ရှိ "Add" ကို နှိပ်ပါ။',
      close: 'ပိတ်မည်',
      offlineBadge: 'Offline အခြေအနေ — သိမ်းဆည်းထားသော အချက်အလက်ကို ပြနေပါသည်',
    },
    common: {
      today: 'ယနေ့',
      tomorrow: 'မနက်ဖြန်',
      cancel: 'မလုပ်တော့ပါ',
      confirm: 'အတည်ပြုမည်',
      save: 'သိမ်းဆည်းမည်',
      delete: 'ဖျက်မည်',
      edit: 'ပြင်ဆင်မည်',
      close: 'ပိတ်မည်',
      search: 'ရှာဖွေရန်...',
      all: 'အားလုံး',
      available: 'ရနိုင်သည်',
      unavailable: 'မရနိုင်ပါ',
      seatsLeft: 'ခုံ ကျန်',
      from: 'အနည်းဆုံး',
      dep: 'ထွက်ချိန်',
      eta: 'ရောက်ချိန်',
      driver: 'ယာဉ်မောင်း',
      range: 'ခရီးအကွာအဝေး',
      plate: 'ကားနံပါတ်',
      layout: 'ထိုင်ခုံပုံစံ',
      frontRow: 'ရှေ့ခန်း (ဘေး)',
      windowSeat: 'ပြတင်းပေါက်ခုံ',
      middleSeat: 'အလယ်ခုံ',
    },
    bookSeat: {
      heroTitle: 'လျှပ်စစ်ကား ထိုင်ခုံ ကြိုတင်မှာယူရန်',
      heroSubtitle: 'ကုမ္ပဏီမှ ထုတ်ပြန်ထားသော ခရီးစဉ်များအတွက် စိတ်ကြိုက်ထိုင်ခုံရွေးချယ်ပြီး ဘိုကင်တင်သွင်းလိုက်ပါ။',
      selectRoute: 'ခရီးလမ်းကြောင်း ရွေးရန်',
      selectDate: 'ရက်စွဲ ရွေးရန်',
      scheduledTripsTitle: 'ထွက်ခွာမည့် ခရီးစဉ်များ',
      noTripsTitle: 'ဤနေ့အတွက် ခရီးစဉ် မရှိသေးပါ',
      noTripsDesc: 'အခြားရက်စွဲကို ရွေးချယ်ကြည့်ပါ သို့မဟုတ် ကားအပြည့်ငှား (Charter) ဝန်ဆောင်မှုကို အသုံးပြုနိုင်ပါသည်။',
      selectSeatsBtn: 'ထိုင်ခုံရွေးမည်',
      soldOutBtn: 'ခုံပြည့်သွားပါပြီ',
      seatMapTitle: 'ထိုင်ခုံ ရွေးချယ်ပါ',
      legendAvailable: 'ရနိုင်',
      legendSelected: 'ရွေးထား',
      legendBooked: 'မှာပြီး',
      legendLocked: 'ပိတ်ထား',
      selectedSeats: 'ရွေးချယ်ထားသော ခုံများ',
      noSeatSelected: 'ထိုင်ခုံပုံစံပေါ်တွင် အနည်းဆုံး ၁ ခုံ ရွေးချယ်ပါ',
      totalFare: 'စုစုပေါင်း ကျသင့်ငွေ',
      passengerFormTitle: 'ခရီးသည် အချက်အလက်',
      passengerName: 'အမည်',
      passengerPhone: 'ဖုန်းနံပါတ်',
      pickupPoint: 'တက်မည့်နေရာ',
      dropoffPoint: 'ဆင်းမည့်နေရာ',
      paymentMethod: 'ငွေပေးချေမှု',
      paymentNote: 'ငွေလွှဲမှတ်ချက် (ရွေးချယ်မှု)',
      confirmBookingBtn: 'ထိုင်ခုံဘိုကင် တင်သွင်းမည်',
      fillRequiredError: 'အမည်၊ ဖုန်းနံပါတ်၊ တက်/ဆင်းနေရာနှင့် ထိုင်ခုံကို ပြည့်စုံစွာ ဖြည့်ပါ။',
      driverLabel: 'ယာဉ်မောင်း',
    },
    charter: {
      heroTitle: 'ကားအပြည့် စင်းလုံးငှားရန် (Charter)',
      heroSubtitle: 'မိသားစု၊ လုပ်ငန်းသုံး သို့မဟုတ် လေဆိပ်ကြိုပို့အတွက် နှစ်သက်ရာ အချိန်ရွေးချယ်ပါ။ စနစ်က အချိန်ထပ်မှုကို အလိုအလျောက် စစ်ဆေးပေးပါမည်။',
      dateLabel: 'ရက်စွဲ',
      timeLabel: 'ထွက်ခွာချိန်',
      routeLabel: 'လမ်းကြောင်း',
      conflictNotice: 'ဤအချိန်ပိုင်းအတွင်း (၅ နာရီ ဝန်းကျင်) ခရီးစဉ် သို့မဟုတ် စင်းလုံးငှား ရှိပြီးသားကားများကို အလိုအလျောက် ပိတ်ထားပါသည်။',
      bookCharterBtn: 'ဤကားကို စင်းလုံးငှားမည်',
      blockedReasonTrip: 'ပုံမှန်ခရီးစဉ် ရှိသည်',
      blockedReasonCharter: 'စင်းလုံးငှား ပြီးပါပြီ',
      flatRateLabel: 'ကားအပြည့် နှုန်းထား',
      modalTitle: 'စင်းလုံးငှား ဘိုကင်တင်သွင်းရန်',
      confirmCharterBtn: 'စင်းလုံးငှား ဘိုကင်တင်သွင်းမည်',
      turnaroundHint: 'ကားအားပြန်သွင်းချိန်နှင့် အသွားအပြန် ကြားခံချိန် ၅ နာရီဖြင့် စစ်ဆေးထားပါသည်။',
    },
    fleet: {
      heroTitle: 'Ever New EV ယာဉ်တန်းများ',
      heroSubtitle: 'မြို့ကြီးများအကြား သက်တောင့်သက်သာရှိပြီး ခရီးဝေးမောင်းနှင်နိုင်သော ခေတ်မီလျှပ်စစ်ကားများ။',
      charterThisCar: 'စင်းလုံးငှား ကြည့်မည်',
      charterRate: 'စင်းလုံးငှား ဈေးနှုန်း',
      capacity: 'လူဦးရေ',
      specsTitle: 'ယာဉ်အချက်အလက်များ',
    },
    ticket: {
      confirmedTitle: 'ထိုင်ခုံ မှာယူမှု အောင်မြင်ပါသည်',
      charterConfirmedTitle: 'စင်းလုံးငှား မှာယူမှု အောင်မြင်ပါသည်',
      referenceCode: 'ဘိုကင်ကုဒ်',
      route: 'လမ်းကြောင်း',
      schedule: 'ရက်စွဲ / အချိန်',
      vehicle: 'ကားအမျိုးအစား',
      seats: 'ထိုင်ခုံနံပါတ်',
      wholeCar: 'ကားအပြည့် (Private Charter)',
      passenger: 'ခရီးသည်',
      pickupDropoff: 'တက်/ဆင်း နေရာ',
      payment: 'ငွေပေးချေမှု',
      total: 'စုစုပေါင်း',
      doneBtn: 'ပြီးပါပြီ',
      copyBtn: 'ကုဒ်ကူးယူမည်',
      copied: 'ကူးယူပြီးပါပြီ',
      invoiceTitle: 'ငွေတောင်းခံလွှာ (Invoice)',
      receiptTitle: 'ငွေပေးချေပြီး ပြေစာ (Receipt)',
      statusPaid: 'ငွေရှင်းပြီး (PAID)',
      statusUnpaid: 'ငွေချေရန်ကျန် (UNPAID)',
      paidAtLabel: 'ငွေချေအတည်ပြုချိန်',
      confirmedByLabel: 'အတည်ပြုသူ',
      printBtn: 'ပြေစာထုတ် / PDF',
    },
    admin: {
      loginTitle: 'ရုံးပိုင်း စီမံခန့်ခွဲမှု ဝင်ရောက်ရန်',
      loginSubtitle: 'Ever New EV Group ဝန်ထမ်းများနှင့် ဂိတ်တာဝန်ခံများအတွက်',
      emailLabel: 'အီးမေးလ်',
      passwordLabel: 'စကားဝှက်',
      signInBtn: 'ဝင်ရောက်မည်',
      invalidCreds: 'အီးမေးလ် သို့မဟုတ် စကားဝှက် မှားယွင်းနေပါသည်။',
      securityNotice: 'လုံခြုံရေး အသိပေးချက်: ဤစနစ်သည် Demo အတွက် localStorage ကို အသုံးပြုထားပါသည်။ အမှန်တကယ် လုပ်ငန်းသုံးချိန်တွင် Firebase Auth / Backend API သို့ ပြောင်းလဲချိတ်ဆက်ရပါမည်။',
      demoHint: 'စမ်းသပ်ရန် အကောင့်အချက်အလက်ကို ကြိုတင်ဖြည့်ထားပါသည်',
      logoutBtn: 'ထွက်မည်',
      dashboardTitle: 'Ever New EV ရုံးပိုင်း စီမံခန့်ခွဲမှု',
      tabBookings: 'ဘိုကင်စာရင်း',
      tabSeatSales: 'ထိုင်ခုံရောင်းချ & စီမံ',
      tabTrips: 'ခရီးစဉ်ထုတ်ပြန်',
      tabFleet: 'EV ကားစာရင်း',
      tabErp: 'ERP / အရောင်းစာရင်း',
      tabAdmins: 'Admin အကောင့်များ',
      tabData: 'Backup နှင့် ဒေတာ',
      manageSeatsBtn: 'ထိုင်ခုံစီမံ',
      statSeatsSold: 'ယနေ့ ရောင်းရခုံ',
      statCharters: 'ယနေ့ စင်းလုံးငှား',
      statOccupancy: 'ခုံပြည့်နှုန်း',
      statRevenue: 'ခန့်မှန်းဝင်ငွေ',
      filterSeat: 'ထိုင်ခုံဘိုကင်',
      filterCharter: 'စင်းလုံးငှား',
      addVehicleBtn: 'EV ကားအသစ် ထည့်မည်',
      addTripBtn: 'ခရီးစဉ်အသစ် ထုတ်ပြန်မည်',
      exportJsonBtn: 'JSON Backup ဒေါင်းလုဒ်',
      importJsonBtn: 'JSON Backup တင်သွင်း',
      resetDemoBtn: 'Demo ဒေတာ ပြန်လည်စတင်',
      resetConfirmTitle: 'Demo ဒေတာကို ပြန်လည်စတင်မည်လား?',
      resetConfirmMsg: 'လက်ရှိ ပြင်ဆင်ထားသော ဘိုကင်များ၊ ခရီးစဉ်များနှင့် ကားစာရင်းများ ပျက်သွားပြီး မူလနမူနာဒေတာ ပြန်ရောက်ပါမည်။',
      deleteVehicleTitle: 'ဤကားကို ဖျက်မည်လား?',
      deleteVehicleMsg: 'ကားစာရင်းမှ ဖယ်ရှားလိုက်ပါမည်။',
      conflictWarning: 'သတိပေးချက်: ဤကားသည် အချိန်ပိုင်းအတွင်း အခြားခရီးစဉ် သို့မဟုတ် စင်းလုံးငှား ရှိနေပါသည်။',
      noBookings: 'ဘိုကင်စာရင်း မရှိသေးပါ',
      dataPortabilityDesc: 'ဘိုကင်နှင့် ကားစာရင်းများကို JSON ဖိုင်အဖြစ် သိမ်းဆည်း/ပြန်သွင်းနိုင်ပါသည်။ နောက်ပိုင်းတွင် Firebase / Supabase သို့ အလွယ်တကူ ပြောင်းလဲနိုင်ရန် repository layer ဖြင့် တည်ဆောက်ထားပါသည်။',
      importSuccess: 'ဒေတာဖိုင်ကို အောင်မြင်စွာ တင်သွင်းပြီးပါပြီ။',
    },
  },
  en: {
    brandTagline: 'Myanmar Multi-City EV Express',
    nav: {
      book: 'Book Seat',
      charter: 'Charter',
      orders: 'Orders',
      profile: 'Profile',
    },
    corridor: {
      title: 'Ever New EV Expressway',
      distance: '280 km',
      duration: '4h 30m',
      evExpress: '100% Electric',
    },
    pwa: {
      bannerTitle: 'Install Ever New EV App',
      bannerDesc: 'Fast one-tap seat booking and offline timetable access right from your home screen.',
      installBtn: 'Install App',
      dismiss: 'Later',
      iosGuideTitle: 'Install on iPhone / iPad',
      iosStep1: '1. Tap the Share button in Safari toolbar.',
      iosStep2: '2. Scroll down and tap "Add to Home Screen".',
      iosStep3: '3. Tap "Add" in the top right corner.',
      close: 'Close',
      offlineBadge: 'Offline Mode — Viewing cached schedules & bookings',
    },
    common: {
      today: 'Today',
      tomorrow: 'Tomorrow',
      cancel: 'Cancel',
      confirm: 'Confirm',
      save: 'Save',
      delete: 'Delete',
      edit: 'Edit',
      close: 'Close',
      search: 'Search...',
      all: 'All',
      available: 'Available',
      unavailable: 'Unavailable',
      seatsLeft: 'seats left',
      from: 'From',
      dep: 'Dep',
      eta: 'ETA',
      driver: 'Driver',
      range: 'Range',
      plate: 'Plate',
      layout: 'Layout',
      frontRow: 'Front Co-pilot',
      windowSeat: 'Window',
      middleSeat: 'Middle',
    },
    bookSeat: {
      heroTitle: 'Reserve Your EV Taxi Seat',
      heroSubtitle: 'Select your departure and destination cities, pick an exact seat, and submit your booking request.',
      selectRoute: 'Route',
      selectDate: 'Travel Date',
      scheduledTripsTitle: 'Published Departures',
      noTripsTitle: 'No published trips for this date',
      noTripsDesc: 'Try another date or book a private whole-car charter anytime.',
      selectSeatsBtn: 'Select Seats',
      soldOutBtn: 'Sold Out',
      seatMapTitle: 'Choose Your Seats',
      legendAvailable: 'Available',
      legendSelected: 'Selected',
      legendBooked: 'Booked',
      legendLocked: 'Locked',
      selectedSeats: 'Selected Seats',
      noSeatSelected: 'Tap at least 1 available seat on the cabin map',
      totalFare: 'Total Fare',
      passengerFormTitle: 'Passenger Details',
      passengerName: 'Full Name',
      passengerPhone: 'Phone Number',
      pickupPoint: 'Pickup Point',
      dropoffPoint: 'Drop-off Point',
      paymentMethod: 'Payment Method',
      paymentNote: 'Payment Note (optional)',
      confirmBookingBtn: 'Submit Booking Request',
      fillRequiredError: 'Please select at least one seat and complete name, phone, pickup, and drop-off.',
      driverLabel: 'Driver',
    },
    charter: {
      heroTitle: 'Whole-Car EV Charter',
      heroSubtitle: 'Private door-to-door trips for families, executives, or airport transfers with strict real-time conflict blocking.',
      dateLabel: 'Date',
      timeLabel: 'Departure Time',
      routeLabel: 'Route',
      conflictNotice: 'Vehicles with an overlapping scheduled trip or charter (within a 5-hour corridor window) are automatically locked.',
      bookCharterBtn: 'Charter This Car',
      blockedReasonTrip: 'Scheduled trip',
      blockedReasonCharter: 'Charter booked',
      flatRateLabel: 'Full-car rate',
      modalTitle: 'Request Whole-Car Charter',
      confirmCharterBtn: 'Submit Charter Request',
      turnaroundHint: 'Conflict engine uses a 5-hour corridor + charging turnaround buffer.',
    },
    fleet: {
      heroTitle: 'Ever New EV Fleet',
      heroSubtitle: 'Long-range electric vehicles maintained for quiet, zero-emission comfort across Myanmar expressway cities.',
      charterThisCar: 'Check Charter Availability',
      charterRate: 'Charter Rate',
      capacity: 'Capacity',
      specsTitle: 'Vehicle Specifications',
    },
    ticket: {
      confirmedTitle: 'Seat Booking Confirmed',
      charterConfirmedTitle: 'Charter Booking Confirmed',
      referenceCode: 'Booking Ref',
      route: 'Route',
      schedule: 'Date & Time',
      vehicle: 'Vehicle',
      seats: 'Seats',
      wholeCar: 'Whole Car (Private Charter)',
      passenger: 'Passenger',
      pickupDropoff: 'Pickup → Drop-off',
      payment: 'Payment',
      total: 'Total Fare',
      doneBtn: 'Done',
      copyBtn: 'Copy Ref',
      copied: 'Copied',
      invoiceTitle: 'Booking Invoice',
      receiptTitle: 'Official Paid Receipt',
      statusPaid: 'PAID',
      statusUnpaid: 'PAYMENT PENDING',
      paidAtLabel: 'Paid At',
      confirmedByLabel: 'Confirmed By',
      printBtn: 'Print / Save PDF',
    },
    admin: {
      loginTitle: 'Staff Admin Sign In',
      loginSubtitle: 'Dispatch console for Ever New EV Group office staff',
      emailLabel: 'Email',
      passwordLabel: 'Password',
      signInBtn: 'Sign In',
      invalidCreds: 'Invalid email or password.',
      securityNotice: 'Security Notice: This demo uses client-side localStorage authentication. Move auth and data storage to a real backend or Firebase Auth before production launch.',
      demoHint: 'Demo staff credentials are pre-filled below',
      logoutBtn: 'Sign Out',
      dashboardTitle: 'Ever New EV Dispatch Console',
      tabBookings: 'Bookings & Dispatch',
      tabSeatSales: 'Seat Sales',
      tabTrips: 'Trip Scheduler',
      tabFleet: 'Fleet Management',
      tabErp: 'ERP & Sales',
      tabAdmins: 'Admins',
      tabData: 'Backup & Data',
      manageSeatsBtn: 'Manage Seats',
      statSeatsSold: "Today's Seats Sold",
      statCharters: "Today's Charters",
      statOccupancy: 'Occupancy Rate',
      statRevenue: 'Est. Revenue',
      filterSeat: 'Seat',
      filterCharter: 'Charter',
      addVehicleBtn: 'Add EV Vehicle',
      addTripBtn: 'Publish Trip',
      exportJsonBtn: 'Export JSON Backup',
      importJsonBtn: 'Import JSON Backup',
      resetDemoBtn: 'Reset Demo Data',
      resetConfirmTitle: 'Reset Demo Data?',
      resetConfirmMsg: 'This will replace all current bookings, trips, and fleet edits with the original sample dataset.',
      deleteVehicleTitle: 'Remove Vehicle?',
      deleteVehicleMsg: 'This car will be removed from the fleet registry.',
      conflictWarning: 'Conflict warning: This car already has an overlapping trip or charter in this time window.',
      noBookings: 'No bookings match your filters.',
      dataPortabilityDesc: 'Export or restore complete local state as JSON. Storage is isolated behind a clean repository service so Firebase or Supabase can be plugged in seamlessly.',
      importSuccess: 'Backup imported successfully.',
    },
  },
};
