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
    tenders: string;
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
  // M2M API sync & Tenders
  syncApi: string;
  syncingApi: string;
  syncApiSuccess: (synced: number, drivers: number, tenders: number, min: string, max: string) => string;
  syncApiError: string;
  tendersUnit: string;
  tendersShort: string;
  colTenders: string;
  subTenders: string;
  // Tabs & Live Audit
  tabPerformance: string;
  tabAudit: string;
  auditTitle: string;
  auditSubtitle: string;
  auditRefresh: string;
  auditTotal: string;
  auditSynced: string;
  auditBindingIssues: string;
  auditMissingCars: string;
  auditMissingDrivers: string;
  auditPlateMismatch: string;
  auditBulkBtn: string;
  auditBulkRunning: string;
  auditBulkConfirm: (cars: number, binds: number) => string;
  auditBulkDone: (ok: number, skipped: number, err: number) => string;
  auditColCrm: string;
  auditColInDriveCar: string;
  auditColInDriveDriver: string;
  auditColStatus: string;
  auditColAction: string;
  auditPushCar: string;
  auditAddDriver: string;
  auditBind: string;
  auditRebind: string;
  auditAllGood: string;
  auditNoRows: string;
  auditLoading: string;
  auditStatusLabels: {
    SYNCED_OK: string;
    WRONG_BINDING: string;
    UNBOUND: string;
    MISSING_VEHICLE: string;
    MISSING_DRIVER: string;
    MISSING_BOTH: string;
  };
  auditBoundTo: (plate: string) => string;
  auditNoBinding: string;
  auditModalTitle: string;
  auditModalName: string;
  auditModalPhone: string;
  auditModalLicense: string;
  auditModalLicensePlaceholder: string;
  auditModalBindCheck: string;
  auditModalCancel: string;
  auditModalSubmit: string;
  auditModalSubmitting: string;
  auditMissingVin: (plate: string) => string;
  auditErrCreateCar: string;
  auditErrBind: string;
  auditErrAddDriver: string;
  auditErrBulk: string;
  auditPlateLabel: string;
  auditNoPhoneTitle: string;
  auditSuggestedLabel: string;
  syncApiNotConfigured: string;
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
      tenders: "Offres (Tenders)",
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
    syncApi: "Sync API inDrive",
    syncingApi: "Synchro API...",
    syncApiSuccess: (synced, drivers, tenders, min, max) =>
      `API inDrive synchro : ${synced} lignes (${drivers} chauffeurs · ${tenders} offres · ${min} → ${max})`,
    syncApiError: "Erreur synchro API inDrive",
    tendersUnit: "offres",
    tendersShort: "tenders",
    colTenders: "Tenders",
    subTenders: "Tenders",
    tabPerformance: "Performance",
    tabAudit: "Audit & Synchro inDrive",
    auditTitle: "Audit temps réel CRM ↔ inDrive (API M2M)",
    auditSubtitle: "Comparaison directe par VIN, matricule et téléphone entre vos véhicules actifs et inDrive.",
    auditRefresh: "Actualiser audit",
    auditTotal: "Actifs CRM",
    auditSynced: "Synchronisés",
    auditBindingIssues: "Liaison incorrecte / libre",
    auditMissingCars: "Véhicules absents",
    auditMissingDrivers: "Chauffeurs absents",
    auditPlateMismatch: "Écart WW → Y",
    auditBulkBtn: "Synchro voitures & liaisons",
    auditBulkRunning: "Envoi vers inDrive...",
    auditBulkConfirm: (cars, binds) =>
      `Confirmer l'envoi vers inDrive ?\n• ${cars} véhicule(s) à créer (VIN valide)\n• ${binds} liaison(s) chauffeur ↔ véhicule à corriger`,
    auditBulkDone: (ok, skipped, err) =>
      `Synchro groupée terminée : ${ok} OK · ${skipped} ignoré(s) · ${err} erreur(s)`,
    auditColCrm: "CRM (Chauffeur & Véhicule)",
    auditColInDriveCar: "Véhicule inDrive",
    auditColInDriveDriver: "Chauffeur & Liaison inDrive",
    auditColStatus: "Statut",
    auditColAction: "Action",
    auditPushCar: "Créer auto",
    auditAddDriver: "Ajouter chauffeur",
    auditBind: "Lier",
    auditRebind: "Corriger liaison",
    auditAllGood: "OK",
    auditNoRows: "Aucun véhicule actif trouvé pour ce filtre.",
    auditLoading: "Chargement de l'audit temps réel inDrive...",
    auditStatusLabels: {
      SYNCED_OK: "Synchronisé",
      WRONG_BINDING: "Mauvaise voiture",
      UNBOUND: "Non lié",
      MISSING_VEHICLE: "Auto absente",
      MISSING_DRIVER: "Chauffeur absent",
      MISSING_BOTH: "Auto & Chauffeur absents",
    },
    auditBoundTo: (plate) => `Lié à : ${plate}`,
    auditNoBinding: "Aucune voiture liée",
    auditModalTitle: "Ajouter le chauffeur sur inDrive",
    auditModalName: "Chauffeur",
    auditModalPhone: "Téléphone",
    auditModalLicense: "N° Permis de conduire",
    auditModalLicensePlaceholder: "Ex : 51/312123",
    auditModalBindCheck: "Lier automatiquement au véhicule inDrive après création",
    auditModalCancel: "Annuler",
    auditModalSubmit: "Créer sur inDrive",
    auditModalSubmitting: "Création...",
    auditMissingVin: (plate) => `VIN manquant pour ${plate}`,
    auditErrCreateCar: "Erreur création véhicule",
    auditErrBind: "Erreur liaison",
    auditErrAddDriver: "Erreur ajout chauffeur",
    auditErrBulk: "Erreur synchro groupée",
    auditPlateLabel: "Matricule",
    auditNoPhoneTitle: "Numéro de téléphone manquant dans le CRM",
    auditSuggestedLabel: "Lié sur inDrive",
    syncApiNotConfigured: "API inDrive M2M non configurée sur ce serveur",
    csvHeaders: [
      "Chauffeur",
      "Téléphone",
      "Matricule",
      "Véhicule",
      "Fleet Manager",
      "Statut GoCab",
      "Courses (Trips)",
      "Commandes",
      "Tenders (Offres)",
      "Complétion %",
      "Conv. Tenders %",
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
      tenders: "Tenders (Bids)",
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
    syncApi: "Sync inDrive API",
    syncingApi: "Syncing API...",
    syncApiSuccess: (synced, drivers, tenders, min, max) =>
      `inDrive API synced: ${synced} rows (${drivers} drivers · ${tenders} tenders · ${min} → ${max})`,
    syncApiError: "inDrive API sync error",
    tendersUnit: "tenders",
    tendersShort: "tenders",
    colTenders: "Tenders",
    subTenders: "Tenders",
    tabPerformance: "Performance",
    tabAudit: "inDrive Sync & Audit",
    auditTitle: "Real-Time CRM ↔ inDrive Audit (M2M API)",
    auditSubtitle: "Direct VIN, plate, and phone cross-check between active GoCab vehicles and inDrive.",
    auditRefresh: "Refresh audit",
    auditTotal: "Active CRM",
    auditSynced: "Synced OK",
    auditBindingIssues: "Wrong / Unbound",
    auditMissingCars: "Missing Cars",
    auditMissingDrivers: "Missing Drivers",
    auditPlateMismatch: "WW → Y Mismatch",
    auditBulkBtn: "Bulk Sync Cars & Bindings",
    auditBulkRunning: "Pushing to inDrive...",
    auditBulkConfirm: (cars, binds) =>
      `Push changes to inDrive?\n• ${cars} vehicle(s) to create (valid VIN)\n• ${binds} driver ↔ vehicle binding(s) to fix`,
    auditBulkDone: (ok, skipped, err) =>
      `Bulk sync complete: ${ok} OK · ${skipped} skipped · ${err} error(s)`,
    auditColCrm: "CRM (Driver & Vehicle)",
    auditColInDriveCar: "inDrive Vehicle",
    auditColInDriveDriver: "inDrive Driver & Binding",
    auditColStatus: "Status",
    auditColAction: "Action",
    auditPushCar: "Push Car",
    auditAddDriver: "Add Driver",
    auditBind: "Bind",
    auditRebind: "Fix Binding",
    auditAllGood: "OK",
    auditNoRows: "No active vehicles found for this filter.",
    auditLoading: "Loading live inDrive audit...",
    auditStatusLabels: {
      SYNCED_OK: "Synced OK",
      WRONG_BINDING: "Wrong Car",
      UNBOUND: "Unbound",
      MISSING_VEHICLE: "Missing Car",
      MISSING_DRIVER: "Missing Driver",
      MISSING_BOTH: "Missing Both",
    },
    auditBoundTo: (plate) => `Bound to: ${plate}`,
    auditNoBinding: "No car bound",
    auditModalTitle: "Add Driver to inDrive",
    auditModalName: "Driver",
    auditModalPhone: "Phone",
    auditModalLicense: "Driver License Number",
    auditModalLicensePlaceholder: "e.g. 51/312123",
    auditModalBindCheck: "Automatically bind to inDrive vehicle after creation",
    auditModalCancel: "Cancel",
    auditModalSubmit: "Create in inDrive",
    auditModalSubmitting: "Creating...",
    auditMissingVin: (plate) => `Missing VIN for ${plate}`,
    auditErrCreateCar: "Vehicle creation error",
    auditErrBind: "Binding error",
    auditErrAddDriver: "Driver creation error",
    auditErrBulk: "Bulk sync error",
    auditPlateLabel: "Plate",
    auditNoPhoneTitle: "Driver phone number missing in CRM",
    auditSuggestedLabel: "Bound in inDrive",
    syncApiNotConfigured: "inDrive M2M API not configured on this server",
    csvHeaders: [
      "Driver",
      "Phone",
      "Plate",
      "Vehicle",
      "Fleet Manager",
      "GoCab Status",
      "Trips",
      "Orders",
      "Tenders",
      "Completion %",
      "Tender Conv %",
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
      tenders: "Тендеры (ставки)",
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
    syncApi: "Синхр. API inDrive",
    syncingApi: "Синхр. API...",
    syncApiSuccess: (synced, drivers, tenders, min, max) =>
      `API inDrive синхронизирован: ${synced} строк (${drivers} водителей · ${tenders} ставок · ${min} → ${max})`,
    syncApiError: "Ошибка синхронизации API inDrive",
    tendersUnit: "ставок",
    tendersShort: "ставки",
    colTenders: "Ставки",
    subTenders: "Ставки",
    tabPerformance: "Показатели",
    tabAudit: "Аудит и синхр. inDrive",
    auditTitle: "Аудит CRM ↔ inDrive в реальном времени (M2M API)",
    auditSubtitle: "Прямая сверка активных авто GoCab и inDrive по VIN, госномеру и телефону.",
    auditRefresh: "Обновить аудит",
    auditTotal: "Актив CRM",
    auditSynced: "Синхронизировано",
    auditBindingIssues: "Неверная / нет привязки",
    auditMissingCars: "Нет авто",
    auditMissingDrivers: "Нет водителя",
    auditPlateMismatch: "Расхождение WW → Y",
    auditBulkBtn: "Синхр. авто и привязки",
    auditBulkRunning: "Отправка в inDrive...",
    auditBulkConfirm: (cars, binds) =>
      `Отправить изменения в inDrive?\n• ${cars} авто для создания (с VIN)\n• ${binds} привязок водитель ↔ авто`,
    auditBulkDone: (ok, skipped, err) =>
      `Групповая синхр.: ${ok} OK · ${skipped} проп. · ${err} ошибок`,
    auditColCrm: "CRM (Водитель и авто)",
    auditColInDriveCar: "Авто в inDrive",
    auditColInDriveDriver: "Водитель и привязка",
    auditColStatus: "Статус",
    auditColAction: "Действие",
    auditPushCar: "Создать авто",
    auditAddDriver: "Добавить водителя",
    auditBind: "Привязать",
    auditRebind: "Исправить привязку",
    auditAllGood: "OK",
    auditNoRows: "Активных авто по фильтру не найдено.",
    auditLoading: "Загрузка аудита inDrive...",
    auditStatusLabels: {
      SYNCED_OK: "Синхронизировано",
      WRONG_BINDING: "Другое авто",
      UNBOUND: "Не привязан",
      MISSING_VEHICLE: "Нет авто",
      MISSING_DRIVER: "Нет водителя",
      MISSING_BOTH: "Нет авто и водителя",
    },
    auditBoundTo: (plate) => `Привязан к: ${plate}`,
    auditNoBinding: "Авто не привязано",
    auditModalTitle: "Добавить водителя в inDrive",
    auditModalName: "Водитель",
    auditModalPhone: "Телефон",
    auditModalLicense: "Номер водительских прав",
    auditModalLicensePlaceholder: "Напр.: 51/312123",
    auditModalBindCheck: "Автоматически привязать к авто после создания",
    auditModalCancel: "Отмена",
    auditModalSubmit: "Создать в inDrive",
    auditModalSubmitting: "Создание...",
    auditMissingVin: (plate) => `Отсутствует VIN для ${plate}`,
    auditErrCreateCar: "Ошибка создания авто",
    auditErrBind: "Ошибка привязки",
    auditErrAddDriver: "Ошибка добавления водителя",
    auditErrBulk: "Ошибка групповой синхронизации",
    auditPlateLabel: "Госномер",
    auditNoPhoneTitle: "В CRM отсутствует номер телефона водителя",
    auditSuggestedLabel: "Привязан в inDrive",
    syncApiNotConfigured: "API inDrive M2M не настроен на сервере",
    csvHeaders: [
      "Водитель",
      "Телефон",
      "Госномер",
      "Автомобиль",
      "Менеджер флота",
      "Статус GoCab",
      "Поездки",
      "Заказы",
      "Ставки (Tenders)",
      "Выполнение %",
      "Конв. ставок %",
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
