export type InDriveLang = "fr" | "en" | "ru";

export interface InDrivePerfCopy {
  title: string;
  subtitle: string;
  availableData: (from: string, to: string) => string;
  noDataImported: string;
  synced: (stamp: string) => string;
  portfolio: (mgr: string) => string;
  importInFleet: string;
  importing: string;
  csv: string;
  refresh: string;
  languageAria: string;
  presets: {
    YESTERDAY: string;
    "7D": string;
    THIS_WEEK: string;
    THIS_MONTH: string;
    "30D": string;
  };
  from: string;
  to: string;
  resetZoom: string;
  // KPI cards
  tripsTitle: string;
  orders: string;
  completed: string;
  netGmvTitle: string;
  gross: string;
  madPerTrip: string;
  supplyHoursTitle: string;
  active: string;
  madPerHour: string;
  distanceTitle: string;
  zeroActivity: string;
  madPerKm: string;
  // Chart
  dailyTrendPrefix: string;
  dailyTrendHint: string;
  metrics: {
    netGmvMad: string;
    trips: string;
    supplyHours: string;
    distanceKm: string;
  };
  tripsUnit: string;
  driversUnit: string;
  // Filter bar
  searchPlaceholder: string;
  all: string;
  activeFilter: string;
  zeroFilter: string;
  allManagers: string;
  // Table headers
  colDriverVehicle: string;
  colManager: string;
  colTrips: string;
  colNetGmv: string;
  colSupplyHours: string;
  colDistance: string;
  colMadPerHour: string;
  colActiveDays: string;
  // Row & sub-table
  emptyNoData: string;
  emptyFiltered: string;
  inFleetAliasTitle: string;
  ordersShort: string;
  grossShort: string;
  dayUnit: string;
  kmUnit: string;
  hourUnit: string;
  minUnit: string;
  noActivityRange: (from: string, to: string) => string;
  subDate: string;
  subInDrivePlate: string;
  subTrips: string;
  subOrders: string;
  subNetGmv: string;
  subGrossGmv: string;
  subSupplyHours: string;
  subDistance: string;
  unassignedManager: string;
  // Errors & toasts
  loadError: string;
  networkError: string;
  importFailed: string;
  importError: string;
  importSuccess: (synced: number, drivers: number, min: string, max: string) => string;
  // CSV export header
  csvHeaders: string[];
}

export const INDRIVE_PERF_I18N: Record<InDriveLang, InDrivePerfCopy> = {
  fr: {
    title: "Performance inDrive",
    subtitle: "Suivi interactif des courses, Net GMV, heures en ligne (Supply Hours) et distance par chauffeur.",
    availableData: (from, to) => `Données disponibles : ${from} → ${to}`,
    noDataImported: "Aucune donnée importée",
    synced: (stamp) => `Synchro : ${stamp}`,
    portfolio: (mgr) => `Portefeuille : ${mgr}`,
    importInFleet: "Importer inFleet",
    importing: "Importation...",
    csv: "CSV",
    refresh: "Rafraîchir",
    languageAria: "Langue",
    presets: {
      YESTERDAY: "Dernier jour",
      "7D": "7 jours",
      THIS_WEEK: "Cette semaine",
      THIS_MONTH: "Ce mois",
      "30D": "30 jours",
    },
    from: "Du",
    to: "Au",
    resetZoom: "Vue période",
    tripsTitle: "Courses (Trips)",
    orders: "commandes",
    completed: "complétées",
    netGmvTitle: "Net GMV",
    gross: "Brut :",
    madPerTrip: "MAD/course",
    supplyHoursTitle: "Supply Hours",
    active: "actifs",
    madPerHour: "MAD/h",
    distanceTitle: "Distance",
    zeroActivity: "à 0 activité",
    madPerKm: "MAD/km",
    dailyTrendPrefix: "Évolution journalière —",
    dailyTrendHint: "Cliquez sur une barre pour zoomer sur une journée précise.",
    metrics: {
      netGmvMad: "Net GMV",
      trips: "Courses",
      supplyHours: "Supply Hours",
      distanceKm: "Distance",
    },
    tripsUnit: "courses",
    driversUnit: "chauffeurs",
    searchPlaceholder: "Rechercher chauffeur, téléphone, matricule...",
    all: "Tous",
    activeFilter: "Actifs",
    zeroFilter: "0 activité",
    allManagers: "Tous managers",
    colDriverVehicle: "Chauffeur & Véhicule",
    colManager: "Fleet Manager",
    colTrips: "Courses",
    colNetGmv: "Net GMV (MAD)",
    colSupplyHours: "Supply Hours",
    colDistance: "Distance (km)",
    colMadPerHour: "MAD / h",
    colActiveDays: "Jours Actifs",
    emptyNoData: "Aucune donnée inDrive importée pour le moment. Cliquez sur « Importer inFleet » pour charger le rapport.",
    emptyFiltered: "Aucun chauffeur trouvé pour cette période et ces filtres.",
    inFleetAliasTitle: "Numéro lié sur inDrive / inFleet",
    ordersShort: "cmd",
    grossShort: "Brut",
    dayUnit: "j",
    kmUnit: "km",
    hourUnit: "h",
    minUnit: "m",
    noActivityRange: (from, to) => `Aucune course ni heure en ligne enregistrée sur inDrive du ${from} au ${to}.`,
    subDate: "Date",
    subInDrivePlate: "Matricule inDrive",
    subTrips: "Courses",
    subOrders: "Commandes",
    subNetGmv: "Net GMV (MAD)",
    subGrossGmv: "Brut GMV",
    subSupplyHours: "Supply Hours",
    subDistance: "Distance",
    unassignedManager: "Non assigné",
    loadError: "Erreur de chargement",
    networkError: "Erreur réseau",
    importFailed: "Échec de l'importation",
    importError: "Erreur import inDrive",
    importSuccess: (synced, drivers, min, max) =>
      `${synced} lignes importées (${drivers} chauffeurs · ${min} → ${max})`,
    csvHeaders: [
      "Chauffeur",
      "Téléphone",
      "Matricule",
      "Véhicule",
      "Fleet Manager",
      "Statut GoCab",
      "Courses (Trips)",
      "Commandes",
      "Complétion %",
      "Net GMV (MAD)",
      "Brut GMV (MAD)",
      "Supply Hours",
      "Minutes en ligne",
      "Distance (km)",
      "MAD/Heure",
      "MAD/km",
      "Jours Actifs",
    ],
  },
  en: {
    title: "inDrive Performance",
    subtitle: "Interactive tracking of trips, Net GMV, online Supply Hours, and distance per driver.",
    availableData: (from, to) => `Available data: ${from} → ${to}`,
    noDataImported: "No data imported",
    synced: (stamp) => `Synced: ${stamp}`,
    portfolio: (mgr) => `Portfolio: ${mgr}`,
    importInFleet: "Import inFleet",
    importing: "Importing...",
    csv: "CSV",
    refresh: "Refresh",
    languageAria: "Language",
    presets: {
      YESTERDAY: "Last day",
      "7D": "7 days",
      THIS_WEEK: "This week",
      THIS_MONTH: "This month",
      "30D": "30 days",
    },
    from: "From",
    to: "To",
    resetZoom: "Period view",
    tripsTitle: "Trips",
    orders: "orders",
    completed: "completed",
    netGmvTitle: "Net GMV",
    gross: "Gross:",
    madPerTrip: "MAD/trip",
    supplyHoursTitle: "Supply Hours",
    active: "active",
    madPerHour: "MAD/h",
    distanceTitle: "Distance",
    zeroActivity: "with 0 activity",
    madPerKm: "MAD/km",
    dailyTrendPrefix: "Daily trend —",
    dailyTrendHint: "Click any bar to zoom into a specific day.",
    metrics: {
      netGmvMad: "Net GMV",
      trips: "Trips",
      supplyHours: "Supply Hours",
      distanceKm: "Distance",
    },
    tripsUnit: "trips",
    driversUnit: "drivers",
    searchPlaceholder: "Search driver, phone, plate...",
    all: "All",
    activeFilter: "Active",
    zeroFilter: "0 activity",
    allManagers: "All managers",
    colDriverVehicle: "Driver & Vehicle",
    colManager: "Fleet Manager",
    colTrips: "Trips",
    colNetGmv: "Net GMV (MAD)",
    colSupplyHours: "Supply Hours",
    colDistance: "Distance (km)",
    colMadPerHour: "MAD / h",
    colActiveDays: "Active Days",
    emptyNoData: 'No inDrive data imported yet. Click "Import inFleet" to load the report.',
    emptyFiltered: "No drivers found for this period and filters.",
    inFleetAliasTitle: "Linked phone number on inDrive / inFleet",
    ordersShort: "ord",
    grossShort: "Gross",
    dayUnit: "d",
    kmUnit: "km",
    hourUnit: "h",
    minUnit: "m",
    noActivityRange: (from, to) => `No trips or online hours recorded on inDrive from ${from} to ${to}.`,
    subDate: "Date",
    subInDrivePlate: "inDrive Plate",
    subTrips: "Trips",
    subOrders: "Orders",
    subNetGmv: "Net GMV (MAD)",
    subGrossGmv: "Gross GMV",
    subSupplyHours: "Supply Hours",
    subDistance: "Distance",
    unassignedManager: "Unassigned",
    loadError: "Loading error",
    networkError: "Network error",
    importFailed: "Import failed",
    importError: "inDrive import error",
    importSuccess: (synced, drivers, min, max) =>
      `${synced} rows imported (${drivers} drivers · ${min} → ${max})`,
    csvHeaders: [
      "Driver",
      "Phone",
      "Plate",
      "Vehicle",
      "Fleet Manager",
      "GoCab Status",
      "Trips",
      "Orders",
      "Completion %",
      "Net GMV (MAD)",
      "Gross GMV (MAD)",
      "Supply Hours",
      "Supply Minutes",
      "Distance (km)",
      "MAD/Hour",
      "MAD/km",
      "Active Days",
    ],
  },
  ru: {
    title: "Эффективность inDrive",
    subtitle: "Интерактивный учёт поездок, чистого GMV, часов на линии (Supply Hours) и дистанции по водителям.",
    availableData: (from, to) => `Доступные данные: ${from} → ${to}`,
    noDataImported: "Данные не загружены",
    synced: (stamp) => `Синхр.: ${stamp}`,
    portfolio: (mgr) => `Портфель: ${mgr}`,
    importInFleet: "Импорт inFleet",
    importing: "Импорт...",
    csv: "CSV",
    refresh: "Обновить",
    languageAria: "Язык",
    presets: {
      YESTERDAY: "Последний день",
      "7D": "7 дней",
      THIS_WEEK: "Эта неделя",
      THIS_MONTH: "Этот месяц",
      "30D": "30 дней",
    },
    from: "С",
    to: "По",
    resetZoom: "Весь период",
    tripsTitle: "Поездки",
    orders: "заказов",
    completed: "выполнено",
    netGmvTitle: "Чистый GMV",
    gross: "Валовый:",
    madPerTrip: "MAD/поездка",
    supplyHoursTitle: "Часы на линии",
    active: "активных",
    madPerHour: "MAD/ч",
    distanceTitle: "Дистанция",
    zeroActivity: "без активности",
    madPerKm: "MAD/км",
    dailyTrendPrefix: "Динамика по дням —",
    dailyTrendHint: "Нажмите на столбец, чтобы приблизить конкретный день.",
    metrics: {
      netGmvMad: "Чистый GMV",
      trips: "Поездки",
      supplyHours: "Часы на линии",
      distanceKm: "Дистанция",
    },
    tripsUnit: "поездок",
    driversUnit: "водителей",
    searchPlaceholder: "Поиск: водитель, телефон, номер авто...",
    all: "Все",
    activeFilter: "Активные",
    zeroFilter: "0 активности",
    allManagers: "Все менеджеры",
    colDriverVehicle: "Водитель и авто",
    colManager: "Менеджер флота",
    colTrips: "Поездки",
    colNetGmv: "Чистый GMV (MAD)",
    colSupplyHours: "Часы на линии",
    colDistance: "Дистанция (км)",
    colMadPerHour: "MAD / ч",
    colActiveDays: "Активные дни",
    emptyNoData: "Данные inDrive ещё не загружены. Нажмите «Импорт inFleet», чтобы загрузить отчёт.",
    emptyFiltered: "Водители за этот период и по выбранным фильтрам не найдены.",
    inFleetAliasTitle: "Привязанный номер в inDrive / inFleet",
    ordersShort: "зак.",
    grossShort: "Вал.",
    dayUnit: "д",
    kmUnit: "км",
    hourUnit: "ч",
    minUnit: "м",
    noActivityRange: (from, to) => `С ${from} по ${to} поездок и часов на линии в inDrive не зафиксировано.`,
    subDate: "Дата",
    subInDrivePlate: "Номер в inDrive",
    subTrips: "Поездки",
    subOrders: "Заказы",
    subNetGmv: "Чистый GMV (MAD)",
    subGrossGmv: "Валовый GMV",
    subSupplyHours: "Часы на линии",
    subDistance: "Дистанция",
    unassignedManager: "Не назначен",
    loadError: "Ошибка загрузки",
    networkError: "Ошибка сети",
    importFailed: "Ошибка импорта",
    importError: "Ошибка импорта inDrive",
    importSuccess: (synced, drivers, min, max) =>
      `Импортировано ${synced} строк (${drivers} водителей · ${min} → ${max})`,
    csvHeaders: [
      "Водитель",
      "Телефон",
      "Госномер",
      "Автомобиль",
      "Менеджер флота",
      "Статус GoCab",
      "Поездки",
      "Заказы",
      "Выполнение %",
      "Чистый GMV (MAD)",
      "Валовый GMV (MAD)",
      "Часы на линии",
      "Минуты на линии",
      "Дистанция (км)",
      "MAD/ч",
      "MAD/км",
      "Активные дни",
    ],
  },
};

export function getInDriveLocale(lang: InDriveLang): string {
  if (lang === "ru") return "ru-RU";
  if (lang === "en") return "en-US";
  return "fr-FR";
}

export function formatInDriveDate(dateKey: string, lang: InDriveLang): string {
  const [y, m, d] = dateKey.split("-");
  if (!y || !m || !d) return dateKey;
  if (lang === "en") return `${m}/${d}/${y}`;
  if (lang === "ru") return `${d}.${m}.${y}`;
  return `${d}/${m}/${y}`;
}

export function formatInDriveShortDate(dateKey: string, lang: InDriveLang): string {
  const [, m, d] = dateKey.split("-");
  if (!m || !d) return dateKey;
  if (lang === "en") return `${m}/${d}`;
  if (lang === "ru") return `${d}.${m}`;
  return `${d}/${m}`;
}

export function formatInDriveSupply(minutes: number, lang: InDriveLang): string {
  const safe = Math.max(0, Math.round(Number(minutes) || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  const copy = INDRIVE_PERF_I18N[lang];
  return `${h}${copy.hourUnit} ${String(m).padStart(2, "0")}${copy.minUnit}`;
}

export function formatInDriveMoney(val: number, lang: InDriveLang): string {
  return Math.round(val).toLocaleString(getInDriveLocale(lang));
}

export function formatInDriveDecimal(val: number, decimals: number, lang: InDriveLang): string {
  return val.toLocaleString(getInDriveLocale(lang), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
