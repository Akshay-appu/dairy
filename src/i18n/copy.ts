export type Language = 'en' | 'kn' | 'te' | 'ta' | 'ml' | 'hi';

export const languages: Record<Language, string> = {
  en: 'English',
  kn: 'ಕನ್ನಡ',
  te: 'తెలుగు',
  ta: 'தமிழ்',
  ml: 'മലയാളം',
  hi: 'हिन्दी',
};

export type Copy = {
  brandName: string; vaani: string;
  tagline: string; greeting: string; intro: string; addActivity: string;
  activities: string; plots: string; season: string; recentActivities: string;
  viewAll: string; noActivities: string; startDiary: string; farmerTools: string;
  toolsComingSoon: string; diary: string; diarySubtitle: string; home: string;
  farm: string; records: string; more: string; myFarm: string;
  settingsSubtitle: string; language: string;
  privacyTitle: string; privacyText: string; activityTitle: string;
  activityPlaceholder: string; category: string; notes: string; notesPlaceholder: string;
  saveActivity: string; localNote: string; requiredTitle: string; enterActivity: string;
  deleteEntry: string; deleteConfirm: string; cancel: string; delete: string;

  // Shared form chrome
  save: string; today: string; invalidDate: string; requiredField: string;
  deleteConfirmGeneric: string; editActivity: string; noneOption: string;

  // Farm screen: Profile / Plots / Crops
  profileTab: string; plotsTab: string; cropsTab: string;
  farmName: string; farmNamePlaceholder: string;
  farmerName: string; farmerNamePlaceholder: string;
  village: string; villagePlaceholder: string;
  taluk: string; talukPlaceholder: string;
  district: string; districtPlaceholder: string;
  stateField: string; statePlaceholder: string;
  totalArea: string; unit: string; profileIntro: string;

  addPlot: string; editPlot: string; plotName: string; plotNamePlaceholder: string;
  plotArea: string; noPlotsYet: string; addFirstPlot: string; deletePlot: string; noPlotLinked: string;

  addCrop: string; editCrop: string; cropName: string; cropNamePlaceholder: string;
  seasonField: string; linkToPlot: string; linkToCrop: string; sowingDate: string; expectedHarvestDate: string;
  noCropsYet: string; addFirstCrop: string; deleteCrop: string; noCropLinked: string;

  // Finance
  expenses: string; income: string; addExpense: string; addIncome: string;
  editExpense: string; editIncome: string; amount: string; amountPlaceholder: string;
  financeCategory: string; financeDate: string; invalidAmount: string;
  noExpensesYet: string; addFirstExpense: string; noIncomeYet: string; addFirstIncome: string;
  deleteExpense: string; deleteIncome: string;
  totalExpenses: string; totalIncome: string; netBalance: string; netBalanceNote: string;

  // Harvest
  harvests: string; addHarvest: string; editHarvest: string; harvestDate: string; quantity: string;
  sellingPrice: string; buyer: string; noHarvestsYet: string; addFirstHarvest: string; deleteHarvest: string;
  totalValue: string; valueNotRecorded: string;

  // Records
  recordsOverviewTab: string; financeTab: string; harvestsTab: string;
  totalActivities: string; seasonalHistory: string; noDataYet: string;

  // Backup & restore
  backupRestore: string; exportData: string; exportDescription: string;
  shareBackup: string; copyToClipboard: string; copied: string;
  restoreData: string; restoreDescription: string; pasteBackupPlaceholder: string;
  previewRestore: string; restoreWarningTitle: string; replaceDataWarning: string;
  recordsFoundInBackup: string; currentRecordsOnDevice: string;
  invalidBackupFile: string; restoreSuccess: string; confirmRestore: string;

  // Account / authentication
  account: string; accountIntro: string; signedInAs: string; signOut: string;
  signIn: string; createAccount: string; emailField: string; emailPlaceholder: string;
  passwordField: string; passwordPlaceholder: string; forgotPassword: string;
  resetPasswordSent: string; orDivider: string; continueWithGoogle: string;
  switchToSignIn: string; switchToSignUp: string; cloudSyncNotConfigured: string;
  authErrorInvalidEmail: string; authErrorEmailInUse: string; authErrorWeakPassword: string;
  authErrorWrongCredentials: string; authErrorTooManyRequests: string; authErrorUnauthorizedDomain: string; authErrorNetwork: string;
  authErrorPopupClosed: string; authErrorGeneric: string; authErrorGoogleNeedsDevBuild: string;

  // Claiming pre-existing local data on first sign-in
  claimLocalDataTitle: string; claimLocalDataMessage: string;
  claimLocalDataConfirm: string; claimLocalDataSkip: string;

  // Sync status
  syncNow: string; syncing: string; syncSuccess: string; syncError: string;
  lastSynced: string; neverSynced: string; syncDescription: string;

  // Account deletion
  deleteAccount: string; deleteAccountIntro: string; deleteAccountWarning: string;
  deleteAccountExportFirst: string; deleteAccountExportButton: string;
  deleteAccountPasswordPrompt: string; deleteAccountConfirmField: string;
  deleteAccountConfirmButton: string; deleteAccountCancel: string;
  deleteAccountStepReauth: string; deleteAccountStepCloud: string;
  deleteAccountStepLocal: string; deleteAccountStepAuth: string;
  deleteAccountSuccess: string; deleteAccountPartialFailure: string;
  deleteAccountNeedsPassword: string; deleteAccountGoogleNativeUnsupported: string; deleteAccountDone: string;
  deleteAccountExported: string; deleteAccountStepWaitingSync: string; deleteAccountSyncBusy: string;
  deleteAccountStepLock: string;

  // Workspaces
  workspaces: string; workspacesSubtitle: string; addWorkspace: string; editWorkspace: string;
  workspaceName: string; workspaceNamePlaceholder: string; defaultWorkspaceName: string;
  exportSeasonReport: string;

  // Crop Growth Stage Calendar & Custom Crop
  cropStageCalendarTitle: string;
  cropStageCalendarSubtitle: string;
  cropInputLabel: string;
  cropInputPlaceholder: string;
  sowingDateLabel: string;
  quickPick: string;
  trackedInWorkspace: string;
  newCropPlan: string;
  growthSchedule: string;
  activeNow: string;
  stageCompleted: string;
  stageUpcoming: string;
  irrigation: string;
  fertilizerNutrition: string;
  trackingActive: string;
  deleteSchedule: string;
  deleteScheduleTitle: string;
  deleteScheduleConfirm: string;
  saveScheduleToWorkspace: string;
  savingSchedule: string;
  daysGrowth: string;
  cropMatured: string;
  sowingInDays: string;
  stageLabel: string;
  stageGermination: string;
  stageVegetative: string;
  stageFlowering: string;
  stageHarvest: string;
  voiceInputStart: string;
  voiceInputStop: string;
  voiceListening: string;
  voicePermissionDenied: string;
  voiceExpoGoUnsupported: string;
  voiceUnsupportedBrowser: string;
  voiceUnavailableDevice: string;
  voiceNoSpeech: string;
  voiceNetworkError: string;
  voiceErrorGeneric: string;

  // Farmer Account, Cloud Sync & Notifications
  farmerAccount: string;
  createFarmerAccount: string;
  villageOrFarm: string;
  villageOrFarmPlaceholder: string;
  farmerNamePlaceholderInput: string;
  offlineNotice: string;
  farmerAccountSubtitle: string;
  syncingWithCloud: string;
  syncedJustNow: string;
  syncFailed: string;
  syncStatusActive: string;
  syncStatusFailed: string;
  verificationEmailSent: string;
  verificationEmailRateLimited: string;
  emailNotVerified: string;
  emailVerified: string;
  resendVerificationEmail: string;
  resendVerificationCountdown: string;
  refreshVerificationStatusBtn: string;
  emailVerifiedRefreshedMsg: string;
  emailStillNotVerifiedMsg: string;
  notificationsTitle: string;
  notificationsSubtitle: string;
  dailyReminder: string;
  dailyReminderSubtitle: string;
  dailyReminderNotifTitle: string;
  dailyReminderNotifBody: string;
  notificationPermissionDenied: string;
  cropMilestonesActive: string;
  alarmToneTitle: string;
  alarmToneSubtitle: string;
  chooseAlarmTone: string;
  previewAlarmTone: string;
  alarmTonePreviewing: string;
  alarmTonePreviewTitle: string;
  alarmTonePreviewBody: string;
  morningWeatherAlert: string;
  morningWeatherAlertSubtitle: string;
  morningWeatherAlertNotifTitle: string;
  morningWeatherAlertNotifBody: string;

  // Crop Growth Calendar additions
  daysCultivatedLabel: string;
  daysCultivatedPlaceholder: string;
  totalCropDaysLabel: string;
  totalCropDaysPlaceholder: string;
  defaultDurationHint: string;
  monthsApprox: string;
  popularCropsLabel: string;
  bsjdkSystemLabel: string;
  dayWord: string;
  dayShort: string;
  daysRangeLabel: string;
  daysUnit: string;
  customCropDefault: string;

  // Farmer Tools & Weather & Receipt Vault (EN/KN/HI)
  interactiveHub: string;
  toolWeather: string;
  toolLandUnit: string;
  toolProfitPlanner: string;
  weatherHumidity: string;
  weatherWind: string;
  weatherRainChance: string;
  weatherHighLow: string;
  weatherKmhUnit: string;
  weatherActivePlots: string;
  weatherSprayAdvisoryTitle: string;
  weatherIrrigationAdvisoryTitle: string;
  weatherUpdating: string;
  weatherRefresh: string;
  weatherUseGps: string;
  weatherSearchPlaceholder: string;
  weatherSearchBtn: string;
  weatherLastUpdated: string;
  weatherOfflineCached: string;
  weatherNoData: string;
  weatherGpsFallbackNotice: string;
  weatherLocationNotFound: string;
  weatherClear: string;
  weatherMainlyClear: string;
  weatherPartlyCloudy: string;
  weatherOvercast: string;
  weatherFoggy: string;
  weatherDrizzle: string;
  weatherRain: string;
  weatherHeavyRain: string;
  weatherShowers: string;
  weatherThunderstorm: string;
  weatherSprayAvoidRain: string;
  weatherSprayAvoidWind: string;
  weatherSprayHotDry: string;
  weatherSprayHighHumidity: string;
  weatherSprayOptimal: string;
  weatherIrrigRainExpected: string;
  weatherIrrigWindy: string;
  weatherIrrigHotDry: string;
  weatherIrrigHighHumidity: string;
  weatherIrrigOptimal: string;
  landConverterDesc: string;
  enterArea: string;
  selectUnit: string;
  profitPlannerDesc: string;
  expectedYieldKg: string;
  pricePerKg: string;
  estimatedExpensesLabel: string;
  projectedRevenue: string;
  estimatedExpensesSummary: string;
  netProjectedProfit: string;
  netProjectedLoss: string;
  profitMargin: string;
  vaultTitle: string;
  vaultSubtitle: string;
  vaultTakePhoto: string;
  vaultUploadGallery: string;
  vaultFilterAll: string;
  vaultCatFertilizerBill: string;
  vaultCatMandiSlip: string;
  vaultCatSoilReport: string;
  vaultCatOther: string;
  vaultEmptyTitle: string;
  vaultEmptyAll: string;
  vaultEmptyCategory: string;
  vaultSaveModalTitle: string;
  vaultDocTitleLabel: string;
  vaultDocTitlePlaceholder: string;
  vaultCategoryLabel: string;
  vaultSaveBtn: string;
  vaultSavingBtn: string;
  vaultPermRequiredTitle: string;
  vaultCameraPermMsg: string;
  vaultGalleryPermMsg: string;
  vaultCameraErrorTitle: string;
  vaultCameraErrorMsg: string;
  vaultGalleryErrorTitle: string;
  vaultGalleryErrorMsg: string;
  vaultTitleRequiredTitle: string;
  vaultTitleRequiredMsg: string;
  vaultSaveErrorTitle: string;
  vaultSaveErrorMsg: string;
  vaultDeleteTitle: string;
  vaultDeleteConfirm: string;

  // Export & Share Reports (PDF & Excel/CSV)
  exportShareReportTitle: string;
  exportShareReportSubtitle: string;
  exportReportButton: string;
  exportPdfReport: string;
  exportPdfReportDesc: string;
  exportCsvReport: string;
  exportCsvReportDesc: string;
  exportGeneratingPdf: string;
  exportGeneratingCsv: string;
  exportSuccessPdf: string;
  exportSuccessCsv: string;
  exportErrorGeneric: string;
  exportSharingUnavailable: string;
  sharePdfDialogTitle: string;
  shareCsvDialogTitle: string;
  reportSummaryHeading: string;
  reportFinanceHeading: string;
  reportHarvestsHeading: string;
  reportActivitiesHeading: string;
  reportCropSchedulesHeading: string;
  reportGeneratedOn: string;
  reportNoRecords: string;
  reportWorkspaceLabel: string;

  // Daily Market Ledger & Mandi Patti
  marketTab: string;
  dailyMarket: string;
  dailyMarketSubtitle: string;
  newMarketRecord: string;
  editMarketRecord: string;
  deleteMarketRecord: string;
  noMarketRecordsYet: string;
  addFirstMarketRecord: string;
  liveClockLabel: string;
  marketGrossIncome: string;
  marketTotalExpenses: string;
  marketNetProfit: string;
  marketNetLoss: string;
  pendingBaaki: string;
  pendingCrates: string;
  cratesPendingBadge: string;
  boxesCountLabel: string;
  marketLocationHeading: string;
  marketNameLabel: string;
  marketNamePlaceholder: string;
  marketDateLabel: string;
  marketTimeLabel: string;
  timeNowBtn: string;
  invalidTime: string;
  vegetableBoxesHeading: string;
  addVegetableBox: string;
  quickAddVegetables: string;
  vegetableNameLabel: string;
  vegetableNamePlaceholder: string;
  gradeOptionalLabel: string;
  gradePlaceholder: string;
  weightPerUnitLabel: string;
  ratePerUnitLabel: string;
  lineTotalLabel: string;
  removeItem: string;
  atLeastOneVegetable: string;
  marketExpensesHeading: string;
  addCustomExpense: string;
  expenseLabelPlaceholder: string;
  expenseCommissionPreset: string;
  expenseTransportPreset: string;
  expenseHamaliPreset: string;
  expenseCrateRentPreset: string;
  expensePercentToggle: string;
  expenseFlatToggle: string;
  expensePercentPlaceholder: string;
  settlementHeading: string;
  paymentStatusLabel: string;
  pendingAmountLabel: string;
  agentNameLabel: string;
  agentNamePlaceholder: string;
  cratesSentLabel: string;
  cratesReturnedLabel: string;
  attachPattiPhoto: string;
  pattiCameraBtn: string;
  pattiGalleryBtn: string;
  removePattiPhoto: string;
  darkSlipModeOn: string;
  darkSlipModeOff: string;
  exportMarketLedgerCsv: string;
  exportPattiPdf: string;
  exportDayCsv: string;
  marketPattiTitle: string;
  marketPattiFooter: string;
  shareMarketPdfDialog: string;
  shareMarketCsvDialog: string;
  marketExportNoRecords: string;
  mandiAlarmTitle: string;
  mandiAlarmSubtitle: string;
  mandiAlarmTimeLabel: string;
  mandiAlarmCustomTimePlaceholder: string;
  mandiAlarmSetTimeBtn: string;
  mandiAlarmNotifTitle: string;
  mandiAlarmNotifBody: string;
  mandiAlarmScheduledNote: string;

  // User-Owned Google Drive BYOC Backup & Report Vault
  driveCardTitle: string;
  driveCardSubtitle: string;
  driveConnectBtn: string;
  driveReconnectBtn: string;
  driveDisconnectBtn: string;
  driveConnectedBadge: string;
  driveConnectedAs: string;
  driveLastBackup: string;
  driveNeverBackedUp: string;
  driveBackupNowBtn: string;
  driveBackingUp: string;
  driveBackupSuccess: string;
  driveRestoreBtn: string;
  driveCheckingBackup: string;
  driveRestoreNewerWarning: string;
  saveToMyDrive: string;
  savingToDrive: string;
  savedToDriveSuccess: string;
  saveReportToDriveDesc: string;
  driveErrorNotConfigured: string;
  driveErrorNotConnected: string;
  driveErrorTokenExpired: string;
  driveErrorQuotaExceeded: string;
  driveErrorNetwork: string;
  driveErrorNoBackup: string;
  driveErrorInvalidBackup: string;
  driveErrorCancelled: string;
  driveErrorGeneric: string;
  driveErrorPopupBlocked: string;
  driveErrorRedirectMismatch: string;
  driveErrorAccessDenied: string;
  driveErrorMissingWebClientId: string;
  driveErrorMissingAndroidClientId: string;
  driveErrorMissingIosClientId: string;
  driveErrorRequestNotReady: string;
  driveErrorAuthPopupLocked: string;

  // Warranty Slips, Expiry Alarms & Notification Troubleshooting
  vaultCatWarrantySlip: string;
  warrantyItemNameLabel: string;
  warrantyItemNamePlaceholder: string;
  warrantyExpiryDateLabel: string;
  warrantyQuickDurationLabel: string;
  warrantyAlertBeforeLabel: string;
  warrantyAlertSameDay: string;
  warrantyAlert3Days: string;
  warrantyAlert7Days: string;
  warrantyAlert15Days: string;
  warrantyInvalidExpiryMsg: string;
  warrantyExpiresInDays: string;
  warrantyExpiringToday: string;
  warrantyExpired: string;
  warrantyExpiryNotifTitle: string;
  warrantyExpiryNotifBody: string;
  warrantyPreExpiryNotifTitle: string;
  warrantyPreExpiryNotifBody: string;
  alarmTroubleshootHint: string;

  // Phase 2 Sprint 6 — Slip Reference Code, Buyer/Mandi Insights & Share BS Diary
  marketSlipRefLabel: string;
  marketViewDailySlips: string;
  marketViewByBuyerMarket: string;
  unnamedMarketOrBuyer: string;
  tripsCountLabel: string;
  tripSingleLabel: string;
  unitsCountLabel: string;
  latestTripLabel: string;
  marketSummaryCsvHeading: string;
  tripsColumnLabel: string;
  totalUnitsColumnLabel: string;
  shareAppTitle: string;
  shareAppSubtitle: string;
  shareAppBtn: string;
  shareAppCopyBtn: string;
  shareAppCopied: string;
  shareAppMessage: string;

  // Phase 2 Sprint 7 — Custom Items Box & Buyer/Marketer Income/Expense
  customItemsNoteLabel: string;
  customItemsNotePlaceholder: string;
  buyerMarketerSectionHeading: string;
  buyerMarketerSectionHint: string;
  buyerIncomeLabel: string;
  buyerExpenseLabel: string;
  buyerMarketerNetLabel: string;
  settledAmountLabel: string;
  settledAmountShort: string;
  fillPendingBalanceBtn: string;

  // Quick Customer Billing POS, Owner Payment Setup & Bill QR (Sprint 9)
  quickBillBtn: string;
  quickBillTitle: string;
  quickBillSubtitle: string;
  customerNameOptionalLabel: string;
  customerNamePlaceholder: string;
  billItemsHeading: string;
  addBillItemBtn: string;
  billItemNamePlaceholder: string;
  billItemPricePlaceholder: string;
  billTotalPriceLabel: string;
  showPaymentAndBillQrBtn: string;
  billAtLeastOneItemError: string;
  billInvalidPriceError: string;
  billQrModalTitle: string;
  billQrTabPayUpi: string;
  billQrTabPdfBill: string;
  billQrDynamicUpiOption: string;
  billQrScannerOption: string;
  billQrScanToPayHint: string;
  billQrUpiNotConfigured: string;
  billQrPdfHint: string;
  billQrKeepOpenHint: string;
  billPaymentDoneCloseBtn: string;
  billCancelBtn: string;
  billPaidSuccessToast: string;
  billNumberLabel: string;
  recentBillsHeading: string;
  billStatusPaid: string;
  billStatusPending: string;
  billStatusCancelled: string;
  paymentSetupTitle: string;
  paymentSetupSubtitle: string;
  paymentScannersHeading: string;
  paymentScannerSlotLabel: string;
  paymentScannerUploadBtn: string;
  paymentScannerReplaceBtn: string;
  paymentScannerRemoveBtn: string;
  ownerUpiIdLabel: string;
  ownerUpiIdPlaceholder: string;
  savePaymentSetupBtn: string;
  paymentSetupSavedMsg: string;
  webReceiptTitle: string;
  webReceiptShopLabel: string;
  webReceiptCustomerLabel: string;
  webReceiptDateLabel: string;
  webReceiptItemCol: string;
  webReceiptQtyCol: string;
  webReceiptPriceCol: string;
  webReceiptGrandTotal: string;
  webReceiptDownloadPdfBtn: string;
  webReceiptOpenAppBtn: string;
  webReceiptPoweredBy: string;
  webReceiptInvalidMsg: string;

  // Win-Win Sales Suite: Discounts, Partial/Udhaar, Container Deposits & Fresh Today Share (Sprint 10)
  billDiscountHeading: string;
  billDiscountNone: string;
  billDiscount10Off: string;
  billDiscount20Off: string;
  billDiscountFlatOff: string;
  billDiscountFlatPlaceholder: string;
  billSubtotalLabel: string;
  billClearanceSavingsLabel: string;
  billProduceTotalLabel: string;
  billDepositToggleHeading: string;
  billDepositSeparateHint: string;
  billContainerGunnyBag: string;
  billContainerGunnyBags: string;
  billContainerCrate: string;
  billContainerCrates: string;
  billContainerQtyLabel: string;
  billContainerDepositUnitLabel: string;
  billContainerReturnByLabel: string;
  billReturnTodayEvening: string;
  billReturnTomorrow: string;
  billReturnThreeDays: string;
  billReturnCustomPlaceholder: string;
  billDepositHeldLabel: string;
  billDepositTokenTitle: string;
  billDepositTokenRefundLine: string;
  billDepositReturnByShort: string;
  billOverdueBadge: string;
  billReturnBagsBtn: string;
  billReturnQtyPrompt: string;
  billConfirmReturnBtn: string;
  billRefundHandBackToast: string;
  billBagsOutSummary: string;
  billBagsAllReturned: string;
  billPaymentModeHeading: string;
  billModeFullPaid: string;
  billModePartialPay: string;
  billModeFullUdhaar: string;
  billPaidNowLabel: string;
  billBalanceDueLabel: string;
  billTotalPayableNowLabel: string;
  billCollectingNowLabel: string;
  billPaymentSummaryTitle: string;
  billPaidShort: string;
  billDueShort: string;
  billTabAll: string;
  billTabUdhaarDue: string;
  billTabPendingBags: string;
  billCollectDueBtn: string;
  billCollectAmountLabel: string;
  billConfirmCollectBtn: string;
  billDueCollectedToast: string;
  billDueClearedToast: string;
  billUdhaarSavedToast: string;
  billNoPendingDues: string;
  billNoPendingBags: string;
  freshStockBtn: string;
  freshStockTitle: string;
  freshStockSubtitle: string;
  freshStockAddRowBtn: string;
  freshStockItemPlaceholder: string;
  freshStockRatePlaceholder: string;
  freshStockUnitKg: string;
  freshStockUnitBox: string;
  freshStockUnitCrate: string;
  freshStockUnitBundle: string;
  freshStockNoteLabel: string;
  freshStockNotePlaceholder: string;
  freshStockShareBtn: string;
  freshStockCopyBtn: string;
  freshStockCopiedToast: string;
  freshStockEmptyError: string;
  freshStockMsgHeader: string;
  freshStockMsgLocation: string;
  freshStockMsgFooter: string;

  // Shop / Stall Name, Owner Name & Phone Header on Bills & Receipts
  shopStallNameLabel: string;
  shopStallNamePlaceholder: string;
  shopOwnerNameLabel: string;
  shopOwnerNamePlaceholder: string;
  shopPhoneOptionalLabel: string;
  shopPhonePlaceholder: string;
  billShopHeaderLabel: string;
  billOwnerLabel: string;
  billPhoneLabel: string;

  // Customer Bill PDF / WhatsApp Share & Fresh Stock PDF Export
  billSharePdfWhatsappBtn: string;
  billGeneratingPdf: string;
  billSharePdfDialogTitle: string;
  billCustomerWhatsappLabel: string;
  billCustomerWhatsappPlaceholder: string;
  billSendWhatsappDirectBtn: string;
  billWhatsappShareSuccess: string;
  billWhatsappOpenFailed: string;
  billWhatsappLinkLabel: string;
  freshStockSharePdfBtn: string;
  freshStockGeneratingPdf: string;
  freshStockPdfDialogTitle: string;
  freshStockPdfReadyToast: string;
  freshStockItemCol: string;
  freshStockRateCol: string;
  freshStockRateOnRequest: string;
  rateBookBtn: string;
  rateBookTitle: string;
  rateBookSubtitle: string;
  rateBookItemNameLabel: string;
  rateBookItemNamePlaceholder: string;
  rateBookUnitLabel: string;
  rateBookUnitKg: string;
  rateBookUnitBox: string;
  rateBookUnitCrate: string;
  rateBookUnitBundle: string;
  rateBookUnitPcs: string;
  rateBookRetailRateLabel: string;
  rateBookWholesaleRateLabel: string;
  rateBookAddBtn: string;
  rateBookUpdateBtn: string;
  rateBookCancelEditBtn: string;
  rateBookEditingLabel: string;
  rateBookSavedItemsHeading: string;
  rateBookEmpty: string;
  rateBookNameRequired: string;
  rateBookRateRequired: string;
  rateBookSavedToast: string;
  rateBookDeletedToast: string;
  rateBookDeleteConfirm: string;
  rateBookChipsHeading: string;
  rateBookManageBtn: string;
  rateBookQtyLabel: string;
  rateBookNoDb: string;
  pricingTierLabel: string;
  pricingTierRetail: string;
  pricingTierWholesale: string;
  billPaymentMethodLabel: string;
  billPaymentMethodCash: string;
  billPaymentMethodUpi: string;
  gallaBtn: string;
  gallaTitle: string;
  gallaSubtitle: string;
  gallaToday: string;
  gallaYesterday: string;
  gallaPrevDay: string;
  gallaNextDay: string;
  gallaExpectedCash: string;
  gallaExpectedCashFormula: string;
  gallaCashCollected: string;
  gallaUpiCollected: string;
  gallaTotalSales: string;
  gallaDiscounts: string;
  gallaNetSales: string;
  gallaNewUdhaar: string;
  gallaDepositsHeld: string;
  gallaDepositsRefunded: string;
  gallaContainersLine: string;
  gallaBillsCount: string;
  gallaBillsCountLine: string;
  gallaRetailBills: string;
  gallaWholesaleBills: string;
  gallaTierBreakdown: string;
  gallaPaymentsSection: string;
  gallaSalesSection: string;
  gallaDepositsSection: string;
  gallaNoBills: string;
  gallaExportBtn: string;
  gallaGeneratingPdf: string;
  gallaPdfDialogTitle: string;
  gallaPdfReadyToast: string;
  gallaDateLabel: string;
  gallaNoDb: string;
  khataBtn: string;
  khataTitle: string;
  khataSubtitle: string;
  khataTotalMarketUdhaar: string;
  khataCustomersWithDue: string;
  khataSearchPlaceholder: string;
  khataFilterAll: string;
  khataFilterPendingDue: string;
  khataFilterPendingBags: string;
  khataNoCustomers: string;
  khataNoMatchingCustomers: string;
  khataNoDb: string;
  khataSettledBadge: string;
  khataDueBadge: string;
  khataBagsBadge: string;
  khataBackToList: string;
  khataRunningBalanceDue: string;
  khataPendingBagsTitle: string;
  khataDepositHeldShort: string;
  khataTotalBilledLabel: string;
  khataTotalPaidLabel: string;
  khataRecordPaymentBtn: string;
  khataRecordPaymentTitle: string;
  khataEnterAmountLabel: string;
  khataFullDueBtn: string;
  khataApplyPaymentBtn: string;
  khataInvalidAmountError: string;
  khataPaymentAppliedToast: string;
  khataAccountClearedToast: string;
  khataSendWhatsappBtn: string;
  khataWhatsappPhonePlaceholder: string;
  khataExportPdfBtn: string;
  khataGeneratingPdf: string;
  khataPdfDialogTitle: string;
  khataPdfReadyToast: string;
  khataStatementTitle: string;
  khataBillHistoryHeading: string;
  khataColBill: string;
  khataColDate: string;
  khataColItems: string;
  khataColTotal: string;
  khataColPaid: string;
  khataColBalance: string;
  khataTotalDueLabel: string;
  khataUpiPayLabel: string;
  khataWaGreeting: string;
  khataWaBodyLine: string;
  khataWaPendingBalanceLine: string;
  khataWaPendingBagsLine: string;
  khataWaPayUpiLine: string;
  khataWaClosingLine: string;

  // Phase 2 Sprint 13 — Owner Security & Lock (Fingerprint / Biometric + 4-Digit PIN)
  ownerLockCardTitle: string;
  ownerLockCardSubtitle: string;
  ownerLockStatusActive: string;
  ownerLockStatusOff: string;
  ownerLockEnableLabel: string;
  ownerLockEnableSubtitle: string;
  ownerLockBiometricLabel: string;
  ownerLockBiometricSubtitle: string;
  ownerLockChangePinBtn: string;
  ownerLockLockNowBtn: string;
  ownerLockLockedNowMsg: string;
  ownerLockEnabledMsg: string;
  ownerLockDisabledMsg: string;
  ownerLockPinUpdatedMsg: string;
  ownerLockProtectedHint: string;
  ownerLockSetupTitle: string;
  ownerLockChangeTitle: string;
  ownerLockEnterNewPin: string;
  ownerLockConfirmNewPin: string;
  ownerLockPinMismatch: string;
  ownerLockPinInvalid: string;
  ownerLockUnlockTitle: string;
  ownerLockUnlockSubtitle: string;
  ownerLockUnlockGallaSubtitle: string;
  ownerLockUnlockKhataSubtitle: string;
  ownerLockUnlockDriveSubtitle: string;
  ownerLockDisablePrompt: string;
  ownerLockVerifyChangePinPrompt: string;
  ownerLockWrongPin: string;
  ownerLockUseFingerprintBtn: string;
  ownerLockBiometricPrompt: string;
  ownerLockBiometricFallback: string;
  ownerLockBiometricFailed: string;
  ownerLockStepBack: string;
  accountHubTitle: string;
  accountHubSubtitle: string;
  accountHeaderBtnLabel: string;
  ownerLockUnlockAccountSubtitle: string;

  // Phase 2 Sprint 15 — Cost vs. Selling Price (Real-Time Profit & Margin Tracker)
  rateBookCostPriceLabel: string;
  rateBookCostPricePlaceholder: string;
  rateBookOwnerOnlyBadge: string;
  rateBookMarginPreview: string;
  rateBookCostShort: string;
  billBelowCostWarning: string;
  gallaProfitSection: string;
  gallaOwnerOnlyTag: string;
  gallaProfitRevenueLabel: string;
  gallaProfitCogsLabel: string;
  gallaEstimatedNetProfit: string;
  gallaAverageMargin: string;
  gallaTopProfitableItem: string;
  gallaProfitEmptyHint: string;

  // Phase 2 Sprint 16 — 6 PM Evening Fresh Clearance WhatsApp Status Generator
  clearanceBtn: string;
  clearanceTitle: string;
  clearanceSubtitle: string;
  clearanceBannerBadge: string;
  clearanceDiscountPresetLabel: string;
  clearancePreset10: string;
  clearancePreset20: string;
  clearancePreset30: string;
  clearancePresetCustomPct: string;
  clearancePresetDirectPrice: string;
  clearanceCustomPctInputLabel: string;
  clearanceFromRateBook: string;
  clearanceRegularPriceLabel: string;
  clearanceDealPriceLabel: string;
  clearanceAvailQtyPlaceholder: string;
  clearanceAddCustomItemBtn: string;
  clearanceValidUntilLabel: string;
  clearanceValid9Pm: string;
  clearanceValid8Pm: string;
  clearanceValidWhileStockLasts: string;
  clearanceValidCustom: string;
  clearanceValidCustomPlaceholder: string;
  clearanceValidPrefix: string;
  clearanceNoteLabel: string;
  clearanceNotePlaceholder: string;
  clearancePreviewHeading: string;
  clearanceSharePdfBtn: string;
  clearanceCopyStatusBtn: string;
  clearancePdfDialogTitle: string;
  clearancePdfReadyToast: string;
  clearanceCopiedToast: string;
  clearanceEmptyError: string;
  clearanceOrigRateCol: string;
  clearanceDealRateCol: string;
  clearanceDiscountCol: string;
  clearanceAvailQtyCol: string;
  clearanceWasLabel: string;
  clearanceOffWord: string;
  clearanceQtyShort: string;

  // Phase 2 Sprint 17 — Loose-Change ("Chillar") & Repeat-Customer Wallet
  walletBalanceLabel: string;
  walletApplyBtn: string;
  walletAppliedBtn: string;
  walletUsedLabel: string;
  walletCreditedLabel: string;
  walletUpdatedBalanceLabel: string;
  walletReceiptHeading: string;
  walletChillarHeading: string;
  walletChillarCustomBtn: string;
  walletChillarCustomPlaceholder: string;
  walletPhoneRequiredHint: string;
  walletChillarShort: string;
  walletNetPayableLabel: string;
  walletKhataCardTitle: string;
  walletKhataCreditHint: string;
  walletCreditBadge: string;
  walletCreditShort: string;
  walletRecentHistoryHeading: string;
  walletTxnCreditLabel: string;
  walletTxnRedeemLabel: string;

  // Phase 3 Sprint 18: Farmer Operations Pack (Crop Break-Even, Labour Register, Spray PHI Safety)
  saving: string;
  confirmDelete: string;
  date: string;
  notesOptional: string;
  farmOpsSectionTitle: string;
  farmOpsLoadError: string;
  farmOpsSaveError: string;

  // Crop Break-Even Ledger
  cropOpBtnTitle: string;
  cropOpBtnSub: string;
  cropOpTitle: string;
  cropOpSubtitle: string;
  cropOpNewBatch: string;
  cropOpCreateBatchTitle: string;
  cropOpCropNameLabel: string;
  cropOpCropNamePlaceholder: string;
  cropOpSeasonLabel: string;
  cropOpSeasonKharif: string;
  cropOpSeasonRabi: string;
  cropOpSeasonSummer: string;
  cropOpAreaLabel: string;
  cropOpUnitAcre: string;
  cropOpUnitGunta: string;
  cropOpExpectedYieldLabel: string;
  cropOpExpectedShort: string;
  cropOpSaveBatch: string;
  cropOpStatusActive: string;
  cropOpStatusHarvested: string;
  cropOpEmptyTitle: string;
  cropOpEmptySub: string;
  cropOpTotalInvestment: string;
  cropOpTotalRevenue: string;
  cropOpNetProfitLoss: string;
  cropOpCostPerKg: string;
  cropOpBreakEvenRate: string;
  cropOpHarvestedBasis: string;
  cropOpAvgSellRate: string;
  cropOpExpectedBasis: string;
  cropOpNoYieldBasis: string;
  cropOpAddExpense: string;
  cropOpAddHarvestSale: string;
  cropOpCategoryLabel: string;
  cropOpCatSeeds: string;
  cropOpCatFertilizer: string;
  cropOpCatLabour: string;
  cropOpCatDiesel: string;
  cropOpCatTransport: string;
  cropOpCatOther: string;
  cropOpHarvestSale: string;
  cropOpHarvestQtyLabel: string;
  cropOpExpenseAmountLabel: string;
  cropOpSaleAmountLabel: string;
  cropOpNotePlaceholder: string;
  cropOpSaveExpense: string;
  cropOpSaveHarvestSale: string;
  cropOpLedgerHistory: string;
  cropOpNoEntriesYet: string;
  cropOpErrCropName: string;
  cropOpErrValidNumber: string;
  cropOpErrAmount: string;
  cropOpErrHarvestQty: string;
  cropOpErrDate: string;

  // Labour Attendance & Wage Register
  labourBtnTitle: string;
  labourBtnSub: string;
  labourTitle: string;
  labourSubtitle: string;
  labourAddWorker: string;
  labourAddWorkerTitle: string;
  labourWorkerNameLabel: string;
  labourWorkerNamePlaceholder: string;
  labourDailyWageLabel: string;
  labourPhoneOptional: string;
  labourSaveWorker: string;
  labourTotalPending: string;
  labourWorkersCount: string;
  labourToday: string;
  labourYesterday: string;
  labourEmptyTitle: string;
  labourEmptySub: string;
  labourDayUnit: string;
  labourNetPayable: string;
  labourFullShort: string;
  labourHalfShort: string;
  labourEarned: string;
  labourAdvances: string;
  labourAllSettled: string;
  labourDateAlreadySettled: string;
  labourMarkForDate: string;
  labourFullDay: string;
  labourHalfDay: string;
  labourAbsent: string;
  labourAdvancePlaceholder: string;
  labourSaveAdvance: string;
  labourAdvanceSaved: string;
  labourShareSlip: string;
  labourSlipHeader: string;
  labourSlipCopied: string;
  labourMarkSettled: string;
  labourConfirmSettled: string;
  labourSettledToast: string;
  labourErrName: string;
  labourErrWage: string;

  // Spray & Harvest Safety (PHI)
  sprayBtnTitle: string;
  sprayBtnSub: string;
  sprayTitle: string;
  spraySubtitle: string;
  sprayLogNew: string;
  sprayAddFormTitle: string;
  sprayPlotOptionalLabel: string;
  sprayPlotPlaceholder: string;
  sprayChemicalLabel: string;
  sprayChemicalPlaceholder: string;
  sprayDateLabel: string;
  sprayPhiDaysLabel: string;
  sprayDaysUnit: string;
  spraySafeHarvestOn: string;
  sprayReminderHint: string;
  sprayNotePlaceholder: string;
  spraySaveBtn: string;
  spraySavedToast: string;
  spraySavedWithReminder: string;
  sprayActiveAlertBanner: string;
  sprayActiveAlertSub: string;
  sprayEmptyTitle: string;
  sprayEmptySub: string;
  sprayDaysLeftBadge: string;
  spraySafeToHarvest: string;
  sprayDoNotHarvestUntil: string;
  spraySafeSince: string;
  spraySprayedOn: string;
  sprayReminderScheduled: string;
  sprayErrCrop: string;
  sprayErrChemical: string;
  sprayErrPhiDays: string;
  sprayPhiNotifTitle: string;
  sprayPhiNotifBody: string;

  // Phase 3 Sprint 19: Mandi Patti Settlement Tracker & Harvest Tomorrow Pre-Book Card
  pattiBtnTitle: string;
  pattiBtnSub: string;
  pattiTitle: string;
  pattiSubtitle: string;
  pattiNewBtn: string;
  pattiFormTitle: string;
  pattiTotalPending: string;
  pattiTotalReceived: string;
  pattiAgentNameLabel: string;
  pattiAgentNamePlaceholder: string;
  pattiMandiNameLabel: string;
  pattiMandiPlaceholder: string;
  pattiAgentPhoneLabel: string;
  pattiUnitLabel: string;
  pattiUnitKg: string;
  pattiUnitCrates: string;
  pattiUnitBags: string;
  pattiQtyLabel: string;
  pattiRateLabel: string;
  pattiDeductionsHeading: string;
  pattiCommissionPctLabel: string;
  pattiHamaliLabel: string;
  pattiWeighingLabel: string;
  pattiTransportLabel: string;
  pattiOtherDedLabel: string;
  pattiGrossAmount: string;
  pattiTotalDeductions: string;
  pattiDeductionsShort: string;
  pattiNetReceivable: string;
  pattiHighDeductionAlert: string;
  pattiHighDeductionBadge: string;
  pattiInitialReceivedLabel: string;
  pattiPhotoOptional: string;
  pattiTakePhoto: string;
  pattiChoosePhoto: string;
  pattiNotePlaceholder: string;
  pattiSaveBtn: string;
  pattiSavedToast: string;
  pattiPaymentRecordedToast: string;
  pattiDriveArchivedToast: string;
  pattiDriveArchivedBadge: string;
  pattiArchiveToDriveBtn: string;
  pattiTabList: string;
  pattiTabByAgent: string;
  pattiEmptyTitle: string;
  pattiEmptySub: string;
  pattiStatusPending: string;
  pattiStatusPartial: string;
  pattiStatusSettled: string;
  pattiReceivedLabel: string;
  pattiPendingBalance: string;
  pattiPendingShort: string;
  pattiRecordPaymentBtn: string;
  pattiMarkFullPaid: string;
  pattiWaFollowUpBtn: string;
  pattiWaReminderText: string;
  pattiErrAgent: string;
  pattiErrQtyRate: string;

  prebookBtnTitle: string;
  prebookBtnSub: string;
  prebookTitle: string;
  prebookSubtitle: string;
  prebookNewBtn: string;
  prebookFormTitle: string;
  prebookCardBadge: string;
  prebookFromFarm: string;
  prebookGradeLabel: string;
  prebookGradeA: string;
  prebookGradeB: string;
  prebookGradeMix: string;
  prebookAvailQtyLabel: string;
  prebookFarmGateRateLabel: string;
  prebookEstLotValue: string;
  prebookHarvestDateLabel: string;
  prebookTomorrow: string;
  prebookDayAfter: string;
  prebookPickupWindowLabel: string;
  prebookLocationLabel: string;
  prebookLocationPlaceholder: string;
  prebookContactLabel: string;
  prebookNotePlaceholder: string;
  prebookSaveBtn: string;
  prebookSavedToast: string;
  prebookEmptyTitle: string;
  prebookEmptySub: string;
  prebookSharePdfBtn: string;
  prebookCopyWaBtn: string;
  prebookShareWaLabel: string;
  prebookCopiedToast: string;
  prebookWaCallToAction: string;
  prebookPdfDialogTitle: string;

  // Phase 3 Sprint 20: Tank-Mix Calculator, Livestock Calendar, Cold Storage Tracker
  tankCalcBtnTitle: string;
  tankCalcBtnSub: string;
  tankCalcTitle: string;
  tankCalcSubtitle: string;
  tankCalcSprayMode: string;
  tankCalcFertMode: string;
  tankCalcPlotSizeLabel: string;
  tankCalcGuntaConversionHint: string;
  tankCalcChemicalOptional: string;
  tankCalcTankSizeLabel: string;
  tankCalcWaterPerAcreLabel: string;
  tankCalcRecDoseLabel: string;
  tankCalcPricePerLitreOptional: string;
  tankCalcPricePerKgOptional: string;
  tankCalcFertNameLabel: string;
  tankCalcRecKgPerAcre: string;
  tankCalcBagPriceOptional: string;
  tankCalcResultsTitle: string;
  tankCalcDosePerTank: string;
  tankCalcTotalTanks: string;
  tankCalcTotalWater: string;
  tankCalcTotalChemical: string;
  tankCalcTotalFertKg: string;
  tankCalcBags50Kg: string;
  tankCalcEstimatedCost: string;
  tankCalcCopyBtn: string;
  tankCalcShareWaBtn: string;
  tankCalcCopiedToast: string;

  livestockBtnTitle: string;
  livestockBtnSub: string;
  livestockTitle: string;
  livestockSubtitle: string;
  livestockAddBtn: string;
  livestockFormTitle: string;
  livestockNameTagLabel: string;
  livestockNameTagPlaceholder: string;
  livestockSpeciesLabel: string;
  livestockSpeciesCow: string;
  livestockSpeciesBuffalo: string;
  livestockSpeciesGoat: string;
  livestockSpeciesSheep: string;
  livestockSpeciesOther: string;
  livestockBreedOptional: string;
  livestockBreedPlaceholder: string;
  livestockAiDateOptional: string;
  livestockExpectedCalving: string;
  livestockVaccinationLabel: string;
  livestockVaccinePlaceholder: string;
  livestockLastVacDateLabel: string;
  livestockNextVacDateLabel: string;
  livestockNotePlaceholder: string;
  livestockSaveBtn: string;
  livestockSavedToast: string;
  livestockSavedWithReminder: string;
  livestockVacUpdatedToast: string;
  livestockUpcomingBanner: string;
  livestockEmptyTitle: string;
  livestockEmptySub: string;
  livestockCalvingShort: string;
  livestockVaccineShort: string;
  livestockAiShort: string;
  livestockDoneShort: string;
  livestockNextShort: string;
  livestockDueInDays: string;
  livestockDueToday: string;
  livestockOverdueDays: string;
  livestockLogVacBtn: string;
  livestockErrName: string;
  livestockErrVaccineName: string;
  livestockCalvingNotifTitle: string;
  livestockCalvingNotifBody: string;
  livestockVaccineNotifTitle: string;
  livestockVaccineNotifBody: string;

  storageBtnTitle: string;
  storageBtnSub: string;
  storageTitle: string;
  storageSubtitle: string;
  storageNewLotBtn: string;
  storageFormTitle: string;
  storageGodownNameLabel: string;
  storageGodownPlaceholder: string;
  storageCropPlaceholder: string;
  storageLotNumberOptional: string;
  storageEntryDateLabel: string;
  storageTotalBagsLabel: string;
  storageBagWeightOptional: string;
  storageMonthlyRentLabel: string;
  storageCostPerKgOptional: string;
  storageNotePlaceholder: string;
  storageSaveBtn: string;
  storageSavedToast: string;
  storageWithdrawnToast: string;
  storageRemainingBags: string;
  storageDaysStored: string;
  storageAccumulatedRent: string;
  storageEnteredOn: string;
  storageMonthShort: string;
  storageStatusStored: string;
  storageStatusPartial: string;
  storageStatusCleared: string;
  storageBreakEvenLabel: string;
  storageWithdrawBtn: string;
  storageAllBags: string;
  storageConfirmWithdraw: string;
  storageEmptyTitle: string;
  storageEmptySub: string;
  storageErrGodown: string;
  storageErrBags: string;
  storageErrRent: string;

  // Phase 3 Sprint 21: Independent Voice Language Pill & Biometric Status
  voiceLangSwitchLabel: string;
  ownerLockBiometricAvailableBadge: string;
  ownerLockBiometricWebBadge: string;
  ownerLockBiometricNotEnrolledBadge: string;
  ownerLockBiometricWebNote: string;
  ownerLockBiometricNotEnrolledNote: string;

  // Phase 3 Sprint 23: Safe-Harvest Passport QR
  passportBtnTitle: string;
  passportBtnSub: string;
  passportTitle: string;
  passportSubtitle: string;
  passportNewBtn: string;
  passportCreateTitle: string;
  passportCardHeader: string;
  passportCodeLabel: string;
  passportGradeNatural: string;
  passportQtyLabel: string;
  passportHarvestDateLabel: string;
  passportFarmerLabel: string;
  passportVillageLabel: string;
  passportPhoneOptionalLabel: string;
  passportNotePlaceholder: string;
  passportGenerateBtn: string;
  passportSavedToast: string;
  passportCopiedToast: string;
  passportEmptyTitle: string;
  passportEmptySub: string;
  passportPhiStatusLabel: string;
  passportLastSprayLabel: string;
  passportPhiPassedTitle: string;
  passportPhiPassedShort: string;
  passportPhiPassedSub: string;
  passportPhiNoSprayTitle: string;
  passportPhiNoSprayShort: string;
  passportPhiNoSpraySub: string;
  passportPhiActiveTitle: string;
  passportPhiActiveShort: string;
  passportPhiActiveBanner: string;
  passportPhiActiveSub: string;
  passportShowQrBtn: string;
  passportHideQrBtn: string;
  passportScanToVerify: string;
  passportCrateStickerHint: string;
  passportSharePdfBtn: string;
  passportCopyWaBtn: string;
  passportPdfDialogTitle: string;
  passportErrCrop: string;
  passportErrQty: string;
  passportErrFarmer: string;
  passportErrVillage: string;
  sprayCreatePassportQrBtn: string;

  // Phase 3 Sprint 24: Muddy-Hands Single-Sentence Voice Splitter
  muddyBtnTitle: string;
  muddyBtnSub: string;
  muddyBtnSubShort: string;
  muddyTitle: string;
  muddySubtitle: string;
  muddySelectVoiceLang: string;
  muddyTapToSpeak: string;
  muddyListeningStop: string;
  muddySpeakOneSentenceHint: string;
  muddySpokenSentenceLabel: string;
  muddyTryExampleBtn: string;
  muddyClearBtn: string;
  muddyExampleEn: string;
  muddyExampleKn: string;
  muddyExampleHi: string;
  muddyDetectedCount: string;
  muddyEmptyTitle: string;
  muddyEmptySub: string;
  muddyKindLabour: string;
  muddyKindSpray: string;
  muddyKindFinance: string;
  muddyKindDiary: string;
  muddyAmountInrLabel: string;
  muddyWageTypeLabel: string;
  muddyModeAdvance: string;
  muddyDiaryTitleLabel: string;
  muddyDefaultSprayChem: string;
  muddySaveAllBtn: string;
  muddySavedAllToast: string;
  muddyErrEmpty: string;
  muddyErrWorkerName: string;
  muddyErrCropName: string;
  muddyErrAmount: string;
  muddyErrTitle: string;
};

const baseCopy: Record<'en' | 'kn' | 'hi', Copy> = {
  en: {
    brandName: 'BS VAANI', vaani: 'Vaani',
    tagline: "Every Farm's Story, All in One Diary",
    greeting: 'Your farm, your story.',
    intro: 'Keep your daily farm activities, expenses and season records together.',
    addActivity: 'Add Activity', activities: 'Activities', plots: 'Plots', season: 'Current season',
    recentActivities: 'Recent activities', viewAll: 'View all', noActivities: 'No activities yet',
    startDiary: 'Add your first farm activity to start your diary.', farmerTools: 'Farmer tools',
    toolsComingSoon: 'Weather advice, land conversion and farm profit planning will be connected in a later phase.',
    diary: 'Farm Diary', diarySubtitle: 'A simple record of the work happening on your farm.',
    home: 'Home', farm: 'Farm', records: 'Records', more: 'More', myFarm: 'My Farm',
    settingsSubtitle: 'Language and app preferences', language: 'App language',
    privacyTitle: 'Your data, your control', privacyText: 'Diary entries are always stored on this device first and work fully offline. Signing in is optional and only backs up your records to your own account.',
    activityTitle: 'Activity name', activityPlaceholder: 'e.g. Watered soybean plot',
    category: 'Activity type', notes: 'Notes (optional)', notesPlaceholder: 'Quantity, cost or other details…',
    saveActivity: 'Save activity', localNote: 'Saved on this device, and backed up to your account if you are signed in.',
    requiredTitle: 'Activity required', enterActivity: 'Enter an activity name to continue.',
    deleteEntry: 'Delete activity?', deleteConfirm: 'This activity will be removed from this device.',
    cancel: 'Cancel', delete: 'Delete',

    save: 'Save', today: 'Today', invalidDate: 'Enter a valid date as YYYY-MM-DD.',
    requiredField: 'This field is required.',
    deleteConfirmGeneric: 'This record will be removed from this device.',
    editActivity: 'Edit Activity', noneOption: 'None',

    profileTab: 'Profile', plotsTab: 'Plots', cropsTab: 'Crops',
    farmName: 'Farm name', farmNamePlaceholder: 'e.g. Green Valley Farm',
    farmerName: 'Farmer name', farmerNamePlaceholder: 'e.g. Ramesh Kumar',
    village: 'Village', villagePlaceholder: 'e.g. Hosahalli',
    taluk: 'Taluk', talukPlaceholder: 'e.g. Nanjangud',
    district: 'District', districtPlaceholder: 'e.g. Mysuru',
    stateField: 'State', statePlaceholder: 'e.g. Karnataka',
    totalArea: 'Total land area', unit: 'Unit',
    profileIntro: 'This information stays on this device and helps personalize your diary.',

    addPlot: 'Add Plot', editPlot: 'Edit Plot', plotName: 'Plot name', plotNamePlaceholder: 'e.g. North field',
    plotArea: 'Area', noPlotsYet: 'No plots yet', addFirstPlot: 'Add your first plot to start mapping your farm.',
    deletePlot: 'Delete plot?', noPlotLinked: 'No plot linked',

    addCrop: 'Add Crop', editCrop: 'Edit Crop', cropName: 'Crop name', cropNamePlaceholder: 'e.g. Soybean',
    seasonField: 'Season', linkToPlot: 'Plot (optional)', linkToCrop: 'Crop (optional)',
    sowingDate: 'Sowing date', expectedHarvestDate: 'Expected harvest date (optional)',
    noCropsYet: 'No crops yet', addFirstCrop: 'Add your first crop to start tracking a season.',
    deleteCrop: 'Delete crop?', noCropLinked: 'No crop linked',

    expenses: 'Expenses', income: 'Income', addExpense: 'Add Expense', addIncome: 'Add Income',
    editExpense: 'Edit Expense', editIncome: 'Edit Income', amount: 'Amount (₹)', amountPlaceholder: 'e.g. 1500',
    financeCategory: 'Category', financeDate: 'Date', invalidAmount: 'Enter a valid amount greater than zero.',
    noExpensesYet: 'No expenses yet', addFirstExpense: 'Add your first expense to track farm spending.',
    noIncomeYet: 'No income yet', addFirstIncome: 'Add your first income to track farm earnings.',
    deleteExpense: 'Delete expense?', deleteIncome: 'Delete income?',
    totalExpenses: 'Total expenses', totalIncome: 'Total income', netBalance: 'Net balance',
    netBalanceNote: 'Calculated from recorded expenses and income only.',

    harvests: 'Harvests', addHarvest: 'Add Harvest', editHarvest: 'Edit Harvest', harvestDate: 'Harvest date',
    quantity: 'Quantity', sellingPrice: 'Selling price per unit (optional)', buyer: 'Buyer (optional)',
    noHarvestsYet: 'No harvests yet', addFirstHarvest: 'Add your first harvest record after a crop is gathered.',
    deleteHarvest: 'Delete harvest?', totalValue: 'Total value', valueNotRecorded: 'Not recorded',

    recordsOverviewTab: 'Overview', financeTab: 'Expenses & Income', harvestsTab: 'Harvests',
    totalActivities: 'Total activities', seasonalHistory: 'Seasonal history', noDataYet: 'No data yet',

    backupRestore: 'Export Reports & Restore',
    exportData: 'Export & Share Report',
    exportDescription: 'Generate and share a formatted PDF report or Excel (.csv) spreadsheet of your farm summary, activities, expenses, harvests, and crop schedules.',
    shareBackup: 'Export & Share Report (PDF / Excel)', copyToClipboard: 'Copy to clipboard', copied: 'Copied to clipboard.',
    restoreData: 'Restore from backup',
    restoreDescription: 'Paste a previously exported backup below to preview it before restoring.',
    pasteBackupPlaceholder: 'Paste backup text here…',
    previewRestore: 'Preview restore',
    restoreWarningTitle: 'Replace all data?',
    replaceDataWarning: 'This will permanently replace all existing data on this device with the contents of this backup. This cannot be undone.',
    recordsFoundInBackup: 'Records found in backup', currentRecordsOnDevice: 'Current records on this device',
    invalidBackupFile: "This doesn't look like a valid BhoomiShakti backup.", restoreSuccess: 'Data restored successfully.',
    confirmRestore: 'Replace and restore',

    account: 'Account', accountIntro: 'Sign in to back up your farm data to the cloud and use it on another device. The app keeps working offline either way.',
    signedInAs: 'Signed in as', signOut: 'Sign out',
    signIn: 'Sign in', createAccount: 'Create account', emailField: 'Email', emailPlaceholder: 'you@example.com',
    passwordField: 'Password', passwordPlaceholder: 'At least 6 characters', forgotPassword: 'Forgot password?',
    resetPasswordSent: 'If an account exists for this email, a reset link has been sent.',
    orDivider: 'or', continueWithGoogle: 'Continue with Google',
    switchToSignIn: 'Already have an account? Sign in', switchToSignUp: "Don't have an account? Create one",
    cloudSyncNotConfigured: 'Cloud sync is not set up for this app yet.',
    authErrorInvalidEmail: 'Enter a valid email address.',
    authErrorEmailInUse: 'An account with this email already exists. Try signing in instead.',
    authErrorWeakPassword: 'Choose a password with at least 6 characters.',
    authErrorWrongCredentials: 'Incorrect email or password.',
    authErrorTooManyRequests: 'Too many attempts. Please wait a bit and try again.',
    authErrorUnauthorizedDomain: 'Verification link domain is not authorized in Firebase Auth settings. Add this domain under Authorized domains in Firebase Console and try again.',
    authErrorNetwork: 'Network error. Check your connection and try again.',
    authErrorPopupClosed: 'Sign-in was cancelled.',
    authErrorGeneric: 'Something went wrong. Please try again.',
    authErrorGoogleNeedsDevBuild: 'Google sign-in on this device needs a development build of the app, not Expo Go. It works on the web version right now.',

    claimLocalDataTitle: 'Use your existing data?',
    claimLocalDataMessage: 'You have farm records saved on this device from before signing in. Add them to your account so they back up to the cloud?',
    claimLocalDataConfirm: 'Yes, use this data', claimLocalDataSkip: 'No, start fresh',

    syncNow: 'Sync now', syncing: 'Syncing…', syncSuccess: 'Up to date', syncError: 'Sync failed, will retry',
    lastSynced: 'Last synced', neverSynced: 'Never synced',
    syncDescription: 'Your farm records are backed up to your account and available if you sign in on another device.',
    deleteAccount: 'Delete Account',
    deleteAccountIntro: 'This permanently deletes your account, your cloud backup, and this device\'s copy of your farm data. It cannot be undone.',
    deleteAccountWarning: 'We recommend exporting a backup before you continue.',
    deleteAccountExportFirst: 'Export a backup first',
    deleteAccountExportButton: 'Export backup',
    deleteAccountPasswordPrompt: 'Enter your password to confirm.',
    deleteAccountConfirmField: 'Current password',
    deleteAccountConfirmButton: 'Permanently delete my account',
    deleteAccountCancel: 'Cancel',
    deleteAccountStepReauth: 'Confirming your identity…',
    deleteAccountStepCloud: 'Deleting your cloud data…',
    deleteAccountStepLocal: 'Removing data from this device…',
    deleteAccountStepAuth: 'Deleting your account…',
    deleteAccountSuccess: 'Your account and data have been deleted.',
    deleteAccountPartialFailure: 'Some steps did not complete. It is safe to try again — nothing already deleted will be duplicated or lost.',
    deleteAccountNeedsPassword: 'Enter your password to continue.',
    deleteAccountGoogleNativeUnsupported: 'Deleting a Google-signed-in account from this device isn\'t supported yet. Please use the web app to delete this account.',
    deleteAccountDone: 'Done',
    deleteAccountExported: 'Backup exported.',
    deleteAccountStepWaitingSync: 'Finishing a pending sync before continuing…',
    deleteAccountSyncBusy: 'A sync is taking longer than expected to finish. Please try again in a moment.',
    deleteAccountStepLock: 'Securing your account for deletion…',

    workspaces: 'Workspaces',
    workspacesSubtitle: 'Manage different farm plots as separate workspaces.',
    addWorkspace: 'Add Workspace',
    editWorkspace: 'Edit Workspace',
    workspaceName: 'Workspace name',
    workspaceNamePlaceholder: 'e.g. South farm / Organic plot',
    defaultWorkspaceName: 'Default',
    exportSeasonReport: 'Export Season Report (PDF)',

    cropStageCalendarTitle: 'Automated Crop Growth Calendar',
    cropStageCalendarSubtitle: 'Workspace-scoped stage milestones & agronomic reminders',
    cropInputLabel: 'Crop Name',
    cropInputPlaceholder: 'Type your crop name (e.g. Paddy, Wheat, Cotton, Maize…)',
    sowingDateLabel: 'Sowing Date (YYYY-MM-DD)',
    quickPick: 'Quick Pick:',
    trackedInWorkspace: 'Tracked In Workspace:',
    newCropPlan: '＋ New Crop',
    growthSchedule: 'Growth Schedule',
    activeNow: 'Active Now',
    stageCompleted: 'Completed',
    stageUpcoming: 'Upcoming',
    irrigation: 'Irrigation',
    fertilizerNutrition: 'Fertilizer & Nutrition',
    trackingActive: '✓ Tracking active in this workspace',
    deleteSchedule: 'Delete Schedule',
    deleteScheduleTitle: 'Delete Schedule',
    deleteScheduleConfirm: 'Delete the growth stage calendar for {name}?',
    saveScheduleToWorkspace: 'Save Schedule to Workspace',
    savingSchedule: 'Saving…',
    daysGrowth: 'Total Growth Days',
    cropMatured: 'Crop Matured',
    sowingInDays: 'Sowing in',
    stageLabel: 'Stage',
    stageGermination: 'Germination',
    stageVegetative: 'Vegetative',
    stageFlowering: 'Flowering/Fruiting',
    stageHarvest: 'Harvest',
    voiceInputStart: 'Start voice input',
    voiceInputStop: 'Stop voice input',
    voiceListening: 'Listening… tap mic to stop',
    voicePermissionDenied: 'Microphone permission denied. Please allow microphone access in settings to use voice typing.',
    voiceExpoGoUnsupported: 'Voice typing on mobile requires an installed or development build (not supported in Expo Go).',
    voiceUnsupportedBrowser: 'Voice typing is not supported in this browser. Please use Chrome or Edge, or type manually.',
    voiceUnavailableDevice: 'Speech recognition service is not available on this device. Please enable Google Speech Services.',
    voiceNoSpeech: 'No speech detected. Tap the mic and speak clearly.',
    voiceNetworkError: 'Voice typing requires an internet connection or an offline language pack.',
    voiceErrorGeneric: 'Voice input stopped unexpectedly. Please try again.',
    farmerAccount: 'Farmer Account & Cloud Sync',
    createFarmerAccount: 'Create Farmer Account',
    villageOrFarm: 'Village / Farm Name',
    villageOrFarmPlaceholder: 'e.g. Rampur Farm, Mandya',
    farmerNamePlaceholderInput: 'e.g. Ramesh Patil',
    offlineNotice: 'Your diary works 100% offline. Data is saved safely in your phone’s local SQLite database and automatically syncs to the cloud when signed in.',
    farmerAccountSubtitle: 'Back up your diary records, crop schedules, and farm data securely to the cloud.',
    syncingWithCloud: 'Syncing your farm records to cloud…',
    syncedJustNow: 'Synced just now',
    syncFailed: 'Cloud sync could not complete. Your local SQLite records are safe.',
    syncStatusActive: 'Active',
    syncStatusFailed: 'Failed',
    verificationEmailSent: 'Verification email sent. Check your inbox or spam folder, then tap Refresh Status.',
    verificationEmailRateLimited: 'Too many attempts. Please wait a few minutes before requesting another verification email.',
    emailNotVerified: 'Email not yet verified',
    emailVerified: 'Verified',
    resendVerificationEmail: 'Resend verification email',
    resendVerificationCountdown: 'Resend in {sec}s',
    refreshVerificationStatusBtn: 'Refresh Status',
    emailVerifiedRefreshedMsg: 'Email verified! Your account status is updated.',
    emailStillNotVerifiedMsg: 'Email not verified yet. Open the verification link in your inbox or spam folder, then tap Refresh Status.',
    notificationsTitle: 'Farm Reminders & Notifications',
    notificationsSubtitle: 'Automated morning alerts for crop stages and daily evening diary reminders.',
    dailyReminder: 'Daily 7:00 PM Farm Diary Reminder',
    dailyReminderSubtitle: 'Gentle reminder every evening at 7:00 PM to record your day’s activities, expenses, and harvests.',
    dailyReminderNotifTitle: 'Daily Farm Diary Reminder',
    dailyReminderNotifBody: 'Take a moment to record today’s farm activities, expenses, and harvests before resting.',
    notificationPermissionDenied: 'Notification permission was not granted. Please enable notifications in your phone settings.',
    cropMilestonesActive: 'Crop stage morning alerts scheduled at 7:00 AM on milestone dates.',
    alarmToneTitle: 'Alarm Tone: Farm Chime',
    alarmToneSubtitle: 'Tap Choose Alarm Tone to select your phone’s own loud alarm tone, or preview the built-in Farm Chime.',
    chooseAlarmTone: 'Choose Alarm Tone',
    previewAlarmTone: 'Preview Tone',
    alarmTonePreviewing: 'Alarm tone preview triggered — check your sound and volume!',
    alarmTonePreviewTitle: 'BS Vaani Alarm Tone',
    alarmTonePreviewBody: 'Farm Chime alarm preview. Tap Choose Alarm Tone anytime to pick your device alarm sound.',
    morningWeatherAlert: 'Morning Weather & Spray Alert (6:30 AM)',
    morningWeatherAlertSubtitle: 'Daily 6:30 AM alert to check local wind, rain risk, and safe spraying conditions before field work.',
    morningWeatherAlertNotifTitle: 'Morning Weather & Spray Alert',
    morningWeatherAlertNotifBody: 'Check wind speed, rain risk, and today’s safe spraying window in BS Vaani before heading to your field.',

    daysCultivatedLabel: 'Days Already Cultivated',
    daysCultivatedPlaceholder: 'e.g. 45',
    totalCropDaysLabel: 'Total Crop Growth Days',
    totalCropDaysPlaceholder: 'e.g. 150 (5+ months)',
    defaultDurationHint: 'Default: {days} days',
    monthsApprox: '~{months} mo',
    popularCropsLabel: 'Popular Crops:',
    bsjdkSystemLabel: 'BSJDK Nutrition & Care',
    dayWord: 'Day',
    dayShort: 'd',
    daysRangeLabel: 'Days',
    daysUnit: 'days',
    customCropDefault: 'Custom Crop',

    interactiveHub: 'Interactive Hub',
    toolWeather: 'Weather',
    toolLandUnit: 'Land Unit',
    toolProfitPlanner: 'Profit Planner',
    weatherHumidity: 'Humidity',
    weatherWind: 'Wind',
    weatherRainChance: 'Rain Chance',
    weatherHighLow: 'H {high}° / L {low}°',
    weatherKmhUnit: 'km/h',
    weatherActivePlots: 'Active Plots',
    weatherSprayAdvisoryTitle: 'Spray & Field Advisory',
    weatherIrrigationAdvisoryTitle: 'Irrigation Advisory',
    weatherUpdating: 'Updating live weather…',
    weatherRefresh: 'Refresh',
    weatherUseGps: 'Use GPS',
    weatherSearchPlaceholder: 'Village / District (e.g. Mandya)',
    weatherSearchBtn: 'Check',
    weatherLastUpdated: 'Last updated',
    weatherOfflineCached: 'Offline — showing saved weather',
    weatherNoData: 'Connect to the internet or enter your village/district to fetch live weather.',
    weatherGpsFallbackNotice: 'Location permission denied — showing weather for your farm area.',
    weatherLocationNotFound: 'Could not find weather for that area. Try district name.',
    weatherClear: 'Clear Sky',
    weatherMainlyClear: 'Mainly Clear',
    weatherPartlyCloudy: 'Partly Cloudy',
    weatherOvercast: 'Overcast',
    weatherFoggy: 'Fog / Mist',
    weatherDrizzle: 'Light Drizzle',
    weatherRain: 'Rain',
    weatherHeavyRain: 'Heavy Rain',
    weatherShowers: 'Rain Showers',
    weatherThunderstorm: 'Thunderstorm',
    weatherSprayAvoidRain: 'Avoid spraying BSJDK foliar sprays, bio-inputs, or crop protectants today due to rain or high rain probability.',
    weatherSprayAvoidWind: 'Winds are brisk (≥18 km/h) — avoid foliar spraying to prevent spray drift. Wait for calm early morning or evening hours.',
    weatherSprayHotDry: 'Hot and dry conditions — avoid midday spraying to prevent leaf scorch and evaporation. Spray early morning before 9 AM.',
    weatherSprayHighHumidity: 'High humidity (≥85%) — inspect dense crop canopies for fungal leaf spots and ensure good airflow.',
    weatherSprayOptimal: 'Calm wind and favorable conditions — good window for BSJDK JeevaDhara foliar sprays and weeding.',
    weatherIrrigRainExpected: 'Rain is expected or ongoing — pause scheduled irrigation and ensure field drainage channels are clear.',
    weatherIrrigWindy: 'Moderately windy — irrigate via drip or furrow in early morning to reduce evaporation loss.',
    weatherIrrigHotDry: 'High heat & evaporation — provide light, timely evening or early-morning irrigation and retain soil mulch.',
    weatherIrrigHighHumidity: 'Moisture is elevated — reduce irrigation frequency and avoid waterlogging around roots.',
    weatherIrrigOptimal: 'Balanced weather — continue stage-wise irrigation and BSJDK soil moisture mulching as scheduled.',
    landConverterDesc: 'Convert land measurements dynamically across regional and standard units.',
    enterArea: 'Enter Area',
    selectUnit: 'Select Unit',
    profitPlannerDesc: 'Calculate projected revenue, expenses, and net profit for your harvest.',
    expectedYieldKg: 'Expected Yield (Kg)',
    pricePerKg: 'Price per Kg (₹)',
    estimatedExpensesLabel: 'Estimated Expenses (₹)',
    projectedRevenue: 'Projected Revenue',
    estimatedExpensesSummary: 'Estimated Expenses',
    netProjectedProfit: 'Net Projected Profit',
    netProjectedLoss: 'Net Projected Loss',
    profitMargin: 'Margin',
    vaultTitle: 'Receipt & Soil Report Vault',
    vaultSubtitle: 'Workspace-scoped storage for bills, mandi slips & test reports',
    vaultTakePhoto: 'Take Photo',
    vaultUploadGallery: 'Upload from Gallery',
    vaultFilterAll: 'All',
    vaultCatFertilizerBill: 'Fertilizer Bill',
    vaultCatMandiSlip: 'Mandi Slip',
    vaultCatSoilReport: 'Soil Report',
    vaultCatOther: 'Other',
    vaultEmptyTitle: 'No documents saved',
    vaultEmptyAll: 'Capture an input bill or soil report photo to securely archive it in this workspace.',
    vaultEmptyCategory: 'No documents under "{category}".',
    vaultSaveModalTitle: 'Save Document to Vault',
    vaultDocTitleLabel: 'Document Title *',
    vaultDocTitlePlaceholder: 'e.g. BSJDK / Input Bill - May 2026',
    vaultCategoryLabel: 'Category *',
    vaultSaveBtn: 'Save to Vault',
    vaultSavingBtn: 'Saving…',
    vaultPermRequiredTitle: 'Permission Required',
    vaultCameraPermMsg: 'Camera access is required to capture photos of bills and soil reports.',
    vaultGalleryPermMsg: 'Gallery access is required to select photos of bills and soil reports.',
    vaultCameraErrorTitle: 'Camera Error',
    vaultCameraErrorMsg: 'Could not open camera. Please try again.',
    vaultGalleryErrorTitle: 'Gallery Error',
    vaultGalleryErrorMsg: 'Could not open gallery. Please try again.',
    vaultTitleRequiredTitle: 'Title Required',
    vaultTitleRequiredMsg: 'Please enter a title or description for this document.',
    vaultSaveErrorTitle: 'Save Error',
    vaultSaveErrorMsg: 'Could not save the document to the vault. Please try again.',
    vaultDeleteTitle: 'Delete Document',
    vaultDeleteConfirm: 'Delete "{title}"? This will permanently remove the image and record.',

    exportShareReportTitle: 'Export & Share Farm Report',
    exportShareReportSubtitle: 'Share clean daily or season farm reports via WhatsApp, Email, or Google Drive.',
    exportReportButton: 'Export Report',
    exportPdfReport: 'Export PDF Report',
    exportPdfReportDesc: 'Formatted summary with income, expenses, daily activities, harvests & crop stages.',
    exportCsvReport: 'Export Excel (.csv) Sheet',
    exportCsvReportDesc: 'Spreadsheet compatible with Microsoft Excel and Google Sheets.',
    exportGeneratingPdf: 'Generating PDF report…',
    exportGeneratingCsv: 'Generating Excel (.csv) sheet…',
    exportSuccessPdf: 'PDF report ready to share.',
    exportSuccessCsv: 'Excel (.csv) sheet ready to share.',
    exportErrorGeneric: 'Could not export report. Please try again.',
    exportSharingUnavailable: 'File sharing is not supported on this device.',
    sharePdfDialogTitle: 'Share BS Vaani (BhoomiShakti) PDF Report',
    shareCsvDialogTitle: 'Share BS Vaani (BhoomiShakti) Excel (.csv) Sheet',
    reportSummaryHeading: 'Farm Overview & Financial Summary',
    reportFinanceHeading: 'Income & Expenses',
    reportHarvestsHeading: 'Harvest Records',
    reportActivitiesHeading: 'Daily Farm Activities',
    reportCropSchedulesHeading: 'Automated Crop Growth Schedules',
    reportGeneratedOn: 'Generated on',
    reportNoRecords: 'No records recorded yet.',
    reportWorkspaceLabel: 'Workspace',

    marketTab: 'Market',
    dailyMarket: 'Daily Market',
    dailyMarketSubtitle: 'Log early-morning mandi sales, vegetable boxes, expenses & net profit.',
    newMarketRecord: 'New Market Record',
    editMarketRecord: 'Edit Market Record',
    deleteMarketRecord: 'Delete market record?',
    noMarketRecordsYet: 'No market records yet',
    addFirstMarketRecord: 'Tap "+ New Market Record" to log today’s vegetable boxes, mandi expenses, and net profit.',
    liveClockLabel: 'Live',
    marketGrossIncome: 'Gross Income',
    marketTotalExpenses: 'Market Expenses',
    marketNetProfit: 'Net Profit',
    marketNetLoss: 'Net Loss',
    pendingBaaki: 'Pending Baaki',
    pendingCrates: 'Pending Crates',
    cratesPendingBadge: '{count} crates pending',
    boxesCountLabel: '{count} items',
    marketLocationHeading: 'Market Location & Time',
    marketNameLabel: 'Market / APMC Name',
    marketNamePlaceholder: 'e.g. KR Market / APMC Yard',
    marketDateLabel: 'Market Date',
    marketTimeLabel: 'Market Time (24h)',
    timeNowBtn: 'Now',
    invalidTime: 'Enter a valid time as HH:MM (00:00–23:59).',
    vegetableBoxesHeading: 'Vegetable Boxes',
    addVegetableBox: 'Add Vegetable Box',
    quickAddVegetables: 'Quick tap to add:',
    vegetableNameLabel: 'Vegetable Name',
    vegetableNamePlaceholder: 'e.g. Tomato, Beans, Chilli…',
    gradeOptionalLabel: 'Grade (optional)',
    gradePlaceholder: 'e.g. Grade A / Local',
    weightPerUnitLabel: 'Wt/Unit kg (opt)',
    ratePerUnitLabel: 'Rate / Unit (₹)',
    lineTotalLabel: 'Line Total',
    removeItem: 'Remove',
    atLeastOneVegetable: 'Add at least one vegetable box with a name.',
    marketExpensesHeading: 'Market Expenses',
    addCustomExpense: 'Add Custom Expense',
    expenseLabelPlaceholder: 'e.g. Entry fee, Weighbridge…',
    expenseCommissionPreset: 'Mandi Commission / Dalali',
    expenseTransportPreset: 'Transport / Tempo',
    expenseHamaliPreset: 'Hamali / Unloading',
    expenseCrateRentPreset: 'Crate Rent',
    expensePercentToggle: '% of Gross',
    expenseFlatToggle: 'Flat ₹',
    expensePercentPlaceholder: 'e.g. 8',
    settlementHeading: 'Settlement, Crates & Patti Photo',
    paymentStatusLabel: 'Payment Status',
    pendingAmountLabel: 'Pending Amount (₹)',
    agentNameLabel: 'Agent / Buyer Name (optional)',
    agentNamePlaceholder: 'e.g. Sri Lakshmi Traders',
    cratesSentLabel: 'Crates Sent',
    cratesReturnedLabel: 'Crates Returned',
    attachPattiPhoto: 'Attach Patti Photo (optional)',
    pattiCameraBtn: 'Camera',
    pattiGalleryBtn: 'Gallery',
    removePattiPhoto: 'Remove Photo',
    darkSlipModeOn: 'Dark Slip',
    darkSlipModeOff: 'Light Slip',
    exportMarketLedgerCsv: 'Export Ledger (Excel/CSV)',
    exportPattiPdf: 'PDF Patti',
    exportDayCsv: 'Excel (.csv)',
    marketPattiTitle: 'DAILY MARKET PATTI',
    marketPattiFooter: 'BhoomiShakti Daily Market Ledger · bhoomishakti.in',
    shareMarketPdfDialog: 'Share BhoomiShakti Market Patti (PDF)',
    shareMarketCsvDialog: 'Share BhoomiShakti Market Sheet (Excel/CSV)',
    marketExportNoRecords: 'No market records to export yet.',
    mandiAlarmTitle: 'Mandi Morning Wake-Up Alarm',
    mandiAlarmSubtitle: 'Loud daily wake-up alarm before early-morning market loading and travel.',
    mandiAlarmTimeLabel: 'Alarm Time',
    mandiAlarmCustomTimePlaceholder: 'HH:MM (e.g. 03:15)',
    mandiAlarmSetTimeBtn: 'Set Time',
    mandiAlarmNotifTitle: 'Mandi Morning Alarm',
    mandiAlarmNotifBody: 'Time to prepare for the morning mandi! Open BS Vaani to log today’s vegetable boxes.',
    mandiAlarmScheduledNote: 'Scheduled daily at {time}',

    driveCardTitle: 'My Google Drive Backup (15 GB Free)',
    driveCardSubtitle: 'Back up your entire diary privately to your own Google Drive and archive Market Pattis in your "BS Diary" folder.',
    driveConnectBtn: 'Connect Google Drive',
    driveReconnectBtn: 'Reconnect Drive',
    driveDisconnectBtn: 'Disconnect',
    driveConnectedBadge: 'Connected',
    driveConnectedAs: 'Connected to Google Drive',
    driveLastBackup: 'Last Drive backup',
    driveNeverBackedUp: 'Not backed up to Drive yet',
    driveBackupNowBtn: 'Back Up Now to My Drive',
    driveBackingUp: 'Backing up to Google Drive…',
    driveBackupSuccess: 'Backed up {count} workspace(s) safely to your Google Drive.',
    driveRestoreBtn: 'Restore from My Drive',
    driveCheckingBackup: 'Checking backup in Google Drive…',
    driveRestoreNewerWarning: 'Note: This device has newer local edits than the Drive backup. Review carefully before restoring.',
    saveToMyDrive: 'Save to My Drive',
    savingToDrive: 'Saving to Drive…',
    savedToDriveSuccess: 'Saved to your "BS Diary" folder in Google Drive.',
    saveReportToDriveDesc: 'Archive this farm report directly inside your "BS Diary" Google Drive folder.',
    driveErrorNotConfigured: 'Google Drive OAuth Client IDs are not configured in this build yet.',
    driveErrorNotConnected: 'Connect your Google Drive first to use Drive backup and archiving.',
    driveErrorTokenExpired: 'Your Google Drive session expired. Tap Connect Google Drive to sign in again.',
    driveErrorQuotaExceeded: 'Your 15 GB Google Drive storage is full. Your records remain safely saved on this device.',
    driveErrorNetwork: 'No internet connection. Your records stay safely saved on this device until you are back online.',
    driveErrorNoBackup: 'No backup file was found in your Google Drive for this workspace yet.',
    driveErrorInvalidBackup: 'The backup file in Google Drive could not be read.',
    driveErrorCancelled: 'Google Drive sign-in was cancelled.',
    driveErrorGeneric: 'Google Drive sign-in or sync failed',
    driveErrorPopupBlocked: 'Browser blocked the Google sign-in popup. Allow popups for this site and try again.',
    driveErrorRedirectMismatch: 'OAuth redirect_uri_mismatch: add this exact URL to Authorized redirect URIs in Google Cloud Console',
    driveErrorAccessDenied: 'Google Drive access was denied. Approve the Drive permission prompt, or add your email under Test Users in Google Cloud OAuth Consent Screen.',
    driveErrorMissingWebClientId: 'Missing EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in your app environment configuration.',
    driveErrorMissingAndroidClientId: 'Missing EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID in your app build configuration.',
    driveErrorMissingIosClientId: 'Missing EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID in your app build configuration.',
    driveErrorRequestNotReady: 'Google sign-in is still initializing. Wait a moment and tap Connect again.',
    driveErrorAuthPopupLocked: 'Another Google sign-in window is already open. Complete or close it first.',

    vaultCatWarrantySlip: 'Warranty Slip',
    warrantyItemNameLabel: 'Equipment / Item Name',
    warrantyItemNamePlaceholder: 'e.g. Borewell Motor, Battery Sprayer, Tractor…',
    warrantyExpiryDateLabel: 'Warranty Expiry Date (YYYY-MM-DD)',
    warrantyQuickDurationLabel: 'Quick warranty duration:',
    warrantyAlertBeforeLabel: 'Expiry Alarm Reminder',
    warrantyAlertSameDay: 'Same Day',
    warrantyAlert3Days: '3 Days Before',
    warrantyAlert7Days: '7 Days Before',
    warrantyAlert15Days: '15 Days Before',
    warrantyInvalidExpiryMsg: 'Please enter a valid warranty expiry date as YYYY-MM-DD.',
    warrantyExpiresInDays: 'Expires in {days}d',
    warrantyExpiringToday: 'Expiring Today',
    warrantyExpired: 'Expired',
    warrantyExpiryNotifTitle: 'Warranty Expires Today · BS Vaani',
    warrantyExpiryNotifBody: 'Your warranty for {item} expires today ({date}). Open BS Vaani Vault to check the warranty slip.',
    warrantyPreExpiryNotifTitle: 'Warranty Expiring in {days} Days · BS Vaani',
    warrantyPreExpiryNotifBody: 'Your warranty for {item} expires on {date} ({days} days left). Check your slip in BS Vaani Vault.',
    alarmTroubleshootHint: 'Tip: Keep your phone Alarm volume up and allow BS Vaani notifications in Android Settings so alarms ring and vibrate loudly.',

    marketSlipRefLabel: 'Slip Ref',
    marketViewDailySlips: 'Daily Slips',
    marketViewByBuyerMarket: 'By Market / Buyer',
    unnamedMarketOrBuyer: 'General Market / Direct Sale',
    tripsCountLabel: '{count} trips',
    tripSingleLabel: '1 trip',
    unitsCountLabel: '{count} boxes/units',
    latestTripLabel: 'Latest',
    marketSummaryCsvHeading: 'Summary by Market / Buyer',
    tripsColumnLabel: 'Trips',
    totalUnitsColumnLabel: 'Total Boxes/Units',
    shareAppTitle: 'Share BS Vaani',
    shareAppSubtitle: 'Invite fellow farmers to track daily farm work, mandi pattis, and crop growth offline.',
    shareAppBtn: 'Share BS Vaani',
    shareAppCopyBtn: 'Copy Invite',
    shareAppCopied: 'Share message copied to clipboard.',
    shareAppMessage: 'BS Vaani by BhoomiShakti — Track daily farm activities, mandi sales pattis, crop stages, and expenses offline.\nOpen App: https://app.bhoomishakti.in\nWebsite: https://www.bhoomishakti.in/',

    customItemsNoteLabel: 'Custom Items / Extra Details (Optional)',
    customItemsNotePlaceholder: 'e.g. 2 bags loose chilli, sample crates, mixed lot details…',
    buyerMarketerSectionHeading: 'Buyer / Marketer Income & Expenses (Optional)',
    buyerMarketerSectionHint: 'Optional for traders, agents, or marketers to track their own margin on this slip.',
    buyerIncomeLabel: 'Buyer/Marketer Income (₹)',
    buyerExpenseLabel: 'Buyer/Marketer Expenses (₹)',
    buyerMarketerNetLabel: 'Buyer/Marketer Net',
    settledAmountLabel: 'Amount Settled / Paid (₹)',
    settledAmountShort: 'Settled',
    fillPendingBalanceBtn: 'Fill balance',

    quickBillBtn: 'Quick Bill POS',
    quickBillTitle: 'Quick Customer Bill',
    quickBillSubtitle: 'Add items by typing or voice, then show Payment & PDF Bill QR.',
    customerNameOptionalLabel: 'Customer Name (Optional)',
    customerNamePlaceholder: 'e.g. Suresh / Walk-in Customer',
    billItemsHeading: 'Items',
    addBillItemBtn: 'Add Item',
    billItemNamePlaceholder: 'Item name (e.g. Tomato)',
    billItemPricePlaceholder: 'Price ₹',
    billTotalPriceLabel: 'Total Price',
    showPaymentAndBillQrBtn: 'Show Payment & Bill QR',
    billAtLeastOneItemError: 'Please add at least one item with a name or price.',
    billInvalidPriceError: 'Enter a valid price greater than 0 to generate payment QR.',
    billQrModalTitle: 'Customer Checkout QR',
    billQrTabPayUpi: 'Pay {amount} (UPI QR)',
    billQrTabPdfBill: 'Customer PDF Bill QR',
    billQrDynamicUpiOption: 'Dynamic UPI',
    billQrScannerOption: 'Scanner {num}',
    billQrScanToPayHint: 'Customer can scan with PhonePe, GPay, Paytm or any UPI app to pay exact total.',
    billQrUpiNotConfigured: 'Add your UPI ID or upload payment scanner images under More → Owner Payment Setup.',
    billQrPdfHint: 'Customer can scan with Google Lens or Phone Camera to view & download their PDF bill instantly.',
    billQrKeepOpenHint: 'Screen stays locked until you tap Payment Done or Cancel Bill.',
    billPaymentDoneCloseBtn: 'Payment Done / Close',
    billCancelBtn: 'Cancel Bill',
    billPaidSuccessToast: 'Bill marked paid. Ready for next customer.',
    billNumberLabel: 'Bill No.',
    recentBillsHeading: 'Recent Customer Bills',
    billStatusPaid: 'Paid',
    billStatusPending: 'Pending',
    billStatusCancelled: 'Cancelled',
    paymentSetupTitle: 'Owner Payment & Scanner Setup',
    paymentSetupSubtitle: 'Upload up to 3 payment QR scanner images and set your UPI ID for Quick Customer Billing.',
    paymentScannersHeading: 'Payment QR Scanners (Up to 3)',
    paymentScannerSlotLabel: 'Scanner {num}',
    paymentScannerUploadBtn: 'Upload',
    paymentScannerReplaceBtn: 'Replace',
    paymentScannerRemoveBtn: 'Remove',
    ownerUpiIdLabel: 'Owner UPI ID',
    ownerUpiIdPlaceholder: 'e.g. farmname@upi',
    savePaymentSetupBtn: 'Save Payment Setup',
    paymentSetupSavedMsg: 'Payment settings saved on this device.',
    webReceiptTitle: 'BS Vaani Customer Bill',
    webReceiptShopLabel: 'Shop / Farm',
    webReceiptCustomerLabel: 'Customer',
    webReceiptDateLabel: 'Date',
    webReceiptItemCol: 'Item',
    webReceiptQtyCol: 'Qty',
    webReceiptPriceCol: 'Price',
    webReceiptGrandTotal: 'Grand Total',
    webReceiptDownloadPdfBtn: 'Download PDF Bill',
    webReceiptOpenAppBtn: 'Open BS Vaani App',
    webReceiptPoweredBy: 'Generated with BS Vaani · BhoomiShakti',
    webReceiptInvalidMsg: 'This bill link is incomplete or expired.',

    billDiscountHeading: 'Evening Clearance / Quick Discount',
    billDiscountNone: 'No Discount',
    billDiscount10Off: '10% Off',
    billDiscount20Off: '20% Off',
    billDiscountFlatOff: 'Flat ₹ Off',
    billDiscountFlatPlaceholder: 'Enter ₹ discount',
    billSubtotalLabel: 'Items Subtotal',
    billClearanceSavingsLabel: 'Clearance Discount',
    billProduceTotalLabel: 'Produce Net Total',
    billDepositToggleHeading: 'Gunny Bag / Crate Deposit (Optional)',
    billDepositSeparateHint: 'Tracked separately from produce profit; refunded on container return.',
    billContainerGunnyBag: 'Gunny Bag',
    billContainerGunnyBags: 'Gunny Bags',
    billContainerCrate: 'Crate',
    billContainerCrates: 'Crates',
    billContainerQtyLabel: 'Qty',
    billContainerDepositUnitLabel: 'Deposit / Unit (₹)',
    billContainerReturnByLabel: 'Return By Deadline',
    billReturnTodayEvening: 'Today Evening',
    billReturnTomorrow: 'Tomorrow',
    billReturnThreeDays: '3 Days',
    billReturnCustomPlaceholder: 'YYYY-MM-DD HH:mm',
    billDepositHeldLabel: 'Refundable Deposit',
    billDepositTokenTitle: 'Refundable Deposit Token',
    billDepositTokenRefundLine: 'Full {amount} refunded on return',
    billDepositReturnByShort: 'Return By',
    billOverdueBadge: 'Overdue',
    billReturnBagsBtn: 'Return Bags',
    billReturnQtyPrompt: 'Returning Now (Qty)',
    billConfirmReturnBtn: 'Confirm Return & Refund',
    billRefundHandBackToast: 'Returned {qty} · Refund {amount} to customer.',
    billBagsOutSummary: '{remaining}/{total} out · Deposit held {amount}',
    billBagsAllReturned: 'All returned & refunded',
    billPaymentModeHeading: 'Payment Mode',
    billModeFullPaid: 'Full Paid',
    billModePartialPay: 'Partial Pay',
    billModeFullUdhaar: 'Full Udhaar',
    billPaidNowLabel: 'Paid Now (₹)',
    billBalanceDueLabel: 'Balance Due (₹)',
    billTotalPayableNowLabel: 'Total Payable Now',
    billCollectingNowLabel: 'Collecting Now',
    billPaymentSummaryTitle: 'Payment Summary',
    billPaidShort: 'Paid',
    billDueShort: 'Balance Due',
    billTabAll: 'All',
    billTabUdhaarDue: 'Udhaar / Due',
    billTabPendingBags: 'Pending Bags',
    billCollectDueBtn: 'Collect Due',
    billCollectAmountLabel: 'Amount Collected Now (₹)',
    billConfirmCollectBtn: 'Save Payment',
    billDueCollectedToast: 'Collected {amount} · Remaining due {due}.',
    billDueClearedToast: 'Collected {amount} · Bill fully settled.',
    billUdhaarSavedToast: 'Bill saved with due {due}. Ready for next customer.',
    billNoPendingDues: 'No pending Udhaar dues right now.',
    billNoPendingBags: 'No unreturned gunny bags or crates pending.',
    freshStockBtn: "Share Today's Fresh Stock",
    freshStockTitle: "Fresh Today Pre-Order Stock",
    freshStockSubtitle: 'List freshly harvested produce with rates and share on WhatsApp for quick pre-orders.',
    freshStockAddRowBtn: 'Add Stock Item',
    freshStockItemPlaceholder: 'Produce (e.g. Fresh Tomato)',
    freshStockRatePlaceholder: 'Rate ₹',
    freshStockUnitKg: 'kg',
    freshStockUnitBox: 'box',
    freshStockUnitCrate: 'crate',
    freshStockUnitBundle: 'bundle',
    freshStockNoteLabel: 'Pickup / Delivery Note (Optional)',
    freshStockNotePlaceholder: 'e.g. Available from 6:30 AM at farm gate',
    freshStockShareBtn: 'Share on WhatsApp / Share',
    freshStockCopyBtn: 'Copy Text',
    freshStockCopiedToast: 'Fresh stock message copied to clipboard.',
    freshStockEmptyError: 'Add at least one fresh item before sharing.',
    freshStockMsgHeader: 'FRESH TODAY - DIRECT FARM HARVEST',
    freshStockMsgLocation: 'Location',
    freshStockMsgFooter: 'Reply or call to reserve your order before stock sells out.',

    shopStallNameLabel: 'Shop / Stall Name',
    shopStallNamePlaceholder: 'e.g. Sri Basaveshwara Fresh Vegetables',
    shopOwnerNameLabel: 'Owner Name',
    shopOwnerNamePlaceholder: 'e.g. Ramesh Patil',
    shopPhoneOptionalLabel: 'Shop Phone (Optional)',
    shopPhonePlaceholder: 'e.g. 9876543210',
    billShopHeaderLabel: 'Shop / Stall',
    billOwnerLabel: 'Owner',
    billPhoneLabel: 'Phone',

    billSharePdfWhatsappBtn: 'Share Bill (WhatsApp / PDF)',
    billGeneratingPdf: 'Preparing Bill PDF…',
    billSharePdfDialogTitle: 'Share Customer Bill PDF',
    billCustomerWhatsappLabel: 'Customer WhatsApp Number (Optional)',
    billCustomerWhatsappPlaceholder: '10-digit WhatsApp number (optional)',
    billSendWhatsappDirectBtn: 'WhatsApp',
    billWhatsappShareSuccess: 'Bill PDF ready to share.',
    billWhatsappOpenFailed: 'Could not open WhatsApp on this device.',
    billWhatsappLinkLabel: 'View / Download PDF Bill',
    freshStockSharePdfBtn: 'Share Stock PDF (WhatsApp)',
    freshStockGeneratingPdf: 'Preparing Stock PDF…',
    freshStockPdfDialogTitle: 'Share Fresh Today Stock PDF',
    freshStockPdfReadyToast: 'Fresh stock PDF ready to share.',
    freshStockItemCol: 'Fresh Produce',
    freshStockRateCol: 'Rate / Unit',
    freshStockRateOnRequest: 'Ask for rate',
    rateBookBtn: 'Rate Book',
    rateBookTitle: 'Saved Rate Book',
    rateBookSubtitle: 'Save your daily items once with Retail and Wholesale rates. Tap them in Quick Bill to auto-fill prices.',
    rateBookItemNameLabel: 'Item Name',
    rateBookItemNamePlaceholder: 'e.g. Tomato',
    rateBookUnitLabel: 'Unit',
    rateBookUnitKg: '/kg',
    rateBookUnitBox: '/box',
    rateBookUnitCrate: '/crate',
    rateBookUnitBundle: '/bundle',
    rateBookUnitPcs: '/pcs',
    rateBookRetailRateLabel: 'Retail Rate (₹)',
    rateBookWholesaleRateLabel: 'Wholesale Rate (₹)',
    rateBookAddBtn: 'Save to Rate Book',
    rateBookUpdateBtn: 'Update Item',
    rateBookCancelEditBtn: 'Cancel Edit',
    rateBookEditingLabel: 'Editing saved item',
    rateBookSavedItemsHeading: 'Saved Items',
    rateBookEmpty: 'No saved items yet. Add your first item above.',
    rateBookNameRequired: 'Please enter an item name.',
    rateBookRateRequired: 'Enter at least a Retail or Wholesale rate.',
    rateBookSavedToast: 'Saved to Rate Book.',
    rateBookDeletedToast: 'Item removed from Rate Book.',
    rateBookDeleteConfirm: 'Delete this item?',
    rateBookChipsHeading: 'From Rate Book',
    rateBookManageBtn: 'Manage',
    rateBookQtyLabel: 'Qty',
    rateBookNoDb: 'Rate Book needs local storage. Please reopen the app.',
    pricingTierLabel: 'Pricing',
    pricingTierRetail: 'Retail',
    pricingTierWholesale: 'Wholesale',
    billPaymentMethodLabel: 'Received via',
    billPaymentMethodCash: 'Cash',
    billPaymentMethodUpi: 'UPI',
    gallaBtn: "Today's Galla / Closing",
    gallaTitle: 'Galla Closing Summary',
    gallaSubtitle: 'End-of-day cash drawer check from your Quick Bills.',
    gallaToday: 'Today',
    gallaYesterday: 'Yesterday',
    gallaPrevDay: 'Previous day',
    gallaNextDay: 'Next day',
    gallaExpectedCash: 'Expected Cash in Drawer',
    gallaExpectedCashFormula: 'Cash Collected + Cash Deposits Held - Deposits Refunded',
    gallaCashCollected: 'Cash Collected',
    gallaUpiCollected: 'UPI Collected',
    gallaTotalSales: 'Total Produce Sales',
    gallaDiscounts: 'Clearance Discounts Given',
    gallaNetSales: 'Net Sales after discount',
    gallaNewUdhaar: 'New Udhaar Given',
    gallaDepositsHeld: 'Bag / Crate Deposits Held',
    gallaDepositsRefunded: 'Deposits Refunded',
    gallaContainersLine: '{out} out · {returned} returned',
    gallaBillsCount: 'Bills',
    gallaBillsCountLine: '{count} bills',
    gallaRetailBills: 'Retail Bills',
    gallaWholesaleBills: 'Wholesale Bills',
    gallaTierBreakdown: 'Retail vs Wholesale',
    gallaPaymentsSection: 'Collections',
    gallaSalesSection: 'Sales & Udhaar',
    gallaDepositsSection: 'Gunny Bag / Crate Deposits',
    gallaNoBills: 'No bills recorded on this date.',
    gallaExportBtn: 'Export / Share Closing PDF',
    gallaGeneratingPdf: 'Preparing Closing PDF…',
    gallaPdfDialogTitle: 'Share Galla Closing PDF',
    gallaPdfReadyToast: 'Closing PDF ready to share.',
    gallaDateLabel: 'Date',
    gallaNoDb: 'Galla summary needs local storage. Please reopen the app.',
    khataBtn: 'Customer Khata',
    khataTitle: 'Customer Khata',
    khataSubtitle: 'Grouped Udhaar ledger, lump-sum settlements, and 1-tap WhatsApp reminders.',
    khataTotalMarketUdhaar: 'Total Market Udhaar Due',
    khataCustomersWithDue: 'Customers with Pending Dues',
    khataSearchPlaceholder: 'Search customer name or phone…',
    khataFilterAll: 'All Customers',
    khataFilterPendingDue: 'Pending Due',
    khataFilterPendingBags: 'Pending Bags',
    khataNoCustomers: 'No customer khata records yet. Save a Quick Bill with customer name or phone to start.',
    khataNoMatchingCustomers: 'No customers match your search or filter.',
    khataNoDb: 'Customer Khata needs local storage. Please reopen the app.',
    khataSettledBadge: 'Settled',
    khataDueBadge: 'Due',
    khataBagsBadge: '{count} bags out',
    khataBackToList: 'All Customers',
    khataRunningBalanceDue: 'Running Balance Due',
    khataPendingBagsTitle: 'Pending Bags / Crates',
    khataDepositHeldShort: 'Deposit held',
    khataTotalBilledLabel: 'Total Billed',
    khataTotalPaidLabel: 'Total Paid',
    khataRecordPaymentBtn: 'Record Lump-Sum Payment',
    khataRecordPaymentTitle: 'Lump-Sum Payment (Oldest Bills First)',
    khataEnterAmountLabel: 'Amount Received (₹)',
    khataFullDueBtn: 'Full Due',
    khataApplyPaymentBtn: 'Apply Payment',
    khataInvalidAmountError: 'Enter a valid payment amount greater than 0.',
    khataPaymentAppliedToast: 'Applied {amount} across {count} bill(s). Remaining due: {due}.',
    khataAccountClearedToast: 'Applied {amount}. Customer account fully cleared!',
    khataSendWhatsappBtn: 'Send WhatsApp Reminder',
    khataWhatsappPhonePlaceholder: 'Customer WhatsApp number (optional)',
    khataExportPdfBtn: 'Export Statement PDF',
    khataGeneratingPdf: 'Preparing Statement PDF…',
    khataPdfDialogTitle: 'Share Customer Khata Statement PDF',
    khataPdfReadyToast: 'Customer statement PDF ready to share.',
    khataStatementTitle: 'Customer Khata Statement',
    khataBillHistoryHeading: 'Bill History',
    khataColBill: 'Bill #',
    khataColDate: 'Date',
    khataColItems: 'Items',
    khataColTotal: 'Total',
    khataColPaid: 'Paid',
    khataColBalance: 'Balance',
    khataTotalDueLabel: 'Total Balance Due',
    khataUpiPayLabel: 'Pay via UPI ID',
    khataWaGreeting: 'Namaste {customer},',
    khataWaBodyLine: 'Friendly payment reminder from {shop}.',
    khataWaPendingBalanceLine: 'Pending Udhaar Balance: {amount}',
    khataWaPendingBagsLine: 'Pending Gunny Bags / Crates: {count} (Deposit held: {deposit})',
    khataWaPayUpiLine: 'Pay directly via UPI: {upi}',
    khataWaClosingLine: 'Thank you for your business.',

    ownerLockCardTitle: 'Owner Security & Lock',
    ownerLockCardSubtitle: 'Protect Galla cash totals, Customer Khata, and Google Drive backups with a 4-digit PIN or Fingerprint.',
    ownerLockStatusActive: 'Protected',
    ownerLockStatusOff: 'Off',
    ownerLockEnableLabel: 'Enable Owner Lock',
    ownerLockEnableSubtitle: 'Require Owner PIN or Fingerprint before opening sensitive financial screens.',
    ownerLockBiometricLabel: 'Unlock with Fingerprint / Face ID',
    ownerLockBiometricSubtitle: 'Use your device biometric sensor for fast 1-tap owner unlock.',
    ownerLockChangePinBtn: 'Change 4-Digit PIN',
    ownerLockLockNowBtn: 'Lock Now',
    ownerLockLockedNowMsg: 'Owner session locked. Sensitive screens now require PIN or Fingerprint.',
    ownerLockEnabledMsg: 'Owner Lock enabled. Sensitive owner screens are now protected.',
    ownerLockDisabledMsg: 'Owner Lock turned off.',
    ownerLockPinUpdatedMsg: '4-digit Owner PIN updated.',
    ownerLockProtectedHint: 'Quick Bill POS stays open so shop helpers can bill customers. Today’s Galla, Customer Khata, and Google Drive Backup stay locked and auto-relock after 5 minutes.',
    ownerLockSetupTitle: 'Set 4-Digit Owner PIN',
    ownerLockChangeTitle: 'Change 4-Digit Owner PIN',
    ownerLockEnterNewPin: 'Enter a new 4-digit PIN for owner-only screens.',
    ownerLockConfirmNewPin: 'Re-enter the same 4-digit PIN to confirm.',
    ownerLockPinMismatch: 'PINs did not match. Please enter the same 4 digits.',
    ownerLockPinInvalid: 'Please enter a valid 4-digit numeric PIN.',
    ownerLockUnlockTitle: 'Owner Verification Required',
    ownerLockUnlockSubtitle: 'Enter your 4-digit Owner PIN or use Fingerprint to continue.',
    ownerLockUnlockGallaSubtitle: 'Verify with Fingerprint or 4-digit Owner PIN to open Today’s Galla.',
    ownerLockUnlockKhataSubtitle: 'Verify with Fingerprint or 4-digit Owner PIN to open Customer Khata.',
    ownerLockUnlockDriveSubtitle: 'Verify with Fingerprint or 4-digit Owner PIN to manage Google Drive Backup.',
    ownerLockDisablePrompt: 'Verify with Fingerprint or 4-digit Owner PIN before turning off Owner Lock.',
    ownerLockVerifyChangePinPrompt: 'Verify your current Owner PIN or Fingerprint before setting a new PIN.',
    ownerLockWrongPin: 'Incorrect PIN. Please try again.',
    ownerLockUseFingerprintBtn: 'Use Fingerprint',
    ownerLockBiometricPrompt: 'Unlock Owner Area',
    ownerLockBiometricFallback: 'Use 4-Digit PIN',
    ownerLockBiometricFailed: 'Biometric check did not succeed. Enter your 4-digit Owner PIN below.',
    ownerLockStepBack: 'Enter a different PIN',
    accountHubTitle: 'Account & Owner Security',
    accountHubSubtitle: 'Cloud Sync, Owner Lock, Payment Scanners & Google Drive',
    accountHeaderBtnLabel: 'Open Account and Owner Security',
    ownerLockUnlockAccountSubtitle: 'Verify with Fingerprint or 4-digit Owner PIN to open Account & Security.',

    rateBookCostPriceLabel: 'Buy / Cost Price (₹)',
    rateBookCostPricePlaceholder: 'Optional (e.g. 38)',
    rateBookOwnerOnlyBadge: 'Owner Only (hidden from bills)',
    rateBookMarginPreview: 'Margin: {amount}{unit} ({pct}%)',
    rateBookCostShort: 'Cost',
    billBelowCostWarning: 'Below cost price',
    gallaProfitSection: 'Profit & Margin Summary',
    gallaOwnerOnlyTag: 'Owner Only',
    gallaProfitRevenueLabel: 'Total Sales (Revenue)',
    gallaProfitCogsLabel: 'Tracked Cost of Goods (COGS)',
    gallaEstimatedNetProfit: 'Estimated Net Profit',
    gallaAverageMargin: 'Average Margin',
    gallaTopProfitableItem: 'Top Profitable Item Today',
    gallaProfitEmptyHint: 'Add optional Buy/Cost prices in your Rate Book to track daily net profit automatically.',

    clearanceBtn: 'Evening Fresh Clearance',
    clearanceTitle: 'Evening Fresh Clearance',
    clearanceSubtitle: 'Create a 6 PM deal card and WhatsApp Status post to clear remaining fresh stock fast.',
    clearanceBannerBadge: 'EVENING FRESH CLEARANCE',
    clearanceDiscountPresetLabel: 'Quick Discount Preset',
    clearancePreset10: '10% Off',
    clearancePreset20: '20% Off',
    clearancePreset30: '30% Off',
    clearancePresetCustomPct: 'Custom %',
    clearancePresetDirectPrice: 'Direct ₹',
    clearanceCustomPctInputLabel: 'Custom Discount (%)',
    clearanceFromRateBook: 'Pick from Rate Book',
    clearanceRegularPriceLabel: 'Regular Rate (₹)',
    clearanceDealPriceLabel: 'Clearance Rate (₹)',
    clearanceAvailQtyPlaceholder: 'Qty left (e.g. 15 kg)',
    clearanceAddCustomItemBtn: 'Add Custom Item',
    clearanceValidUntilLabel: 'Offer Valid Until',
    clearanceValid9Pm: 'Today till 9:00 PM',
    clearanceValid8Pm: 'Today till 8:00 PM',
    clearanceValidWhileStockLasts: 'While stock lasts',
    clearanceValidCustom: 'Custom',
    clearanceValidCustomPlaceholder: 'e.g. Today till 10:00 PM',
    clearanceValidPrefix: 'Valid till:',
    clearanceNoteLabel: 'Pickup / Shop Note (optional)',
    clearanceNotePlaceholder: 'e.g. Fresh harvest at counter, call before coming',
    clearancePreviewHeading: 'WhatsApp Status Preview',
    clearanceSharePdfBtn: 'Share Deal Card (PDF / WhatsApp)',
    clearanceCopyStatusBtn: 'Copy WhatsApp Status Text',
    clearancePdfDialogTitle: 'Share Evening Fresh Clearance Deal Card',
    clearancePdfReadyToast: 'Evening clearance deal card PDF ready to share.',
    clearanceCopiedToast: 'WhatsApp Status deal text copied!',
    clearanceEmptyError: 'Add at least one item with a clearance price first.',
    clearanceOrigRateCol: 'Regular',
    clearanceDealRateCol: 'Clearance',
    clearanceDiscountCol: 'Off',
    clearanceAvailQtyCol: 'Avail. Qty',
    clearanceWasLabel: 'was',
    clearanceOffWord: 'OFF',
    clearanceQtyShort: 'Qty',

    walletBalanceLabel: 'Wallet Balance',
    walletApplyBtn: 'Apply Wallet ({amount})',
    walletAppliedBtn: 'Wallet Applied',
    walletUsedLabel: 'Wallet Used',
    walletCreditedLabel: 'Wallet Credited (Chillar)',
    walletUpdatedBalanceLabel: 'Updated Wallet Balance',
    walletReceiptHeading: 'Customer Wallet Summary',
    walletChillarHeading: 'Add Loose Change ("Chillar") to Wallet',
    walletChillarCustomBtn: 'Custom ₹',
    walletChillarCustomPlaceholder: 'Enter Chillar amount (₹)',
    walletPhoneRequiredHint: 'Enter customer phone number above to save Chillar to their wallet.',
    walletChillarShort: 'To Wallet',
    walletNetPayableLabel: 'Net Payable',
    walletKhataCardTitle: 'Customer Wallet (Credit)',
    walletKhataCreditHint: 'Advance / Chillar credit available for next bill — separate from Udhaar dues.',
    walletCreditBadge: 'Credit',
    walletCreditShort: 'Wallet',
    walletRecentHistoryHeading: 'Recent Wallet Activity',
    walletTxnCreditLabel: 'Chillar / Wallet Credit',
    walletTxnRedeemLabel: 'Wallet Redeemed',

    // Phase 3 Sprint 18: Farmer Operations Pack
    saving: 'Saving...',
    confirmDelete: 'Tap to Delete',
    date: 'Date',
    notesOptional: 'Notes (optional)',
    farmOpsSectionTitle: 'Farmer Operations',
    farmOpsLoadError: 'Could not load farm operations data.',
    farmOpsSaveError: 'Could not save changes. Please try again.',

    // Crop Break-Even Ledger
    cropOpBtnTitle: 'Crop Break-Even',
    cropOpBtnSub: 'Cost/kg & profit',
    cropOpTitle: 'Crop Break-Even Ledger',
    cropOpSubtitle: 'Track season investment, harvest & minimum mandi rate',
    cropOpNewBatch: 'New Batch',
    cropOpCreateBatchTitle: 'Start a Crop Batch',
    cropOpCropNameLabel: 'Crop Name',
    cropOpCropNamePlaceholder: 'e.g. Tomato, Onion, Chilli',
    cropOpSeasonLabel: 'Season',
    cropOpSeasonKharif: 'Kharif',
    cropOpSeasonRabi: 'Rabi',
    cropOpSeasonSummer: 'Summer',
    cropOpAreaLabel: 'Plot Area',
    cropOpUnitAcre: 'Acre',
    cropOpUnitGunta: 'Gunta',
    cropOpExpectedYieldLabel: 'Expected Yield (kg, optional)',
    cropOpExpectedShort: 'Est. Yield',
    cropOpSaveBatch: 'Create Crop Batch',
    cropOpStatusActive: 'Active',
    cropOpStatusHarvested: 'Harvested',
    cropOpEmptyTitle: 'No crop batches yet',
    cropOpEmptySub: 'Create a season batch to calculate cost per kg and your break-even mandi price.',
    cropOpTotalInvestment: 'Total Investment',
    cropOpTotalRevenue: 'Harvest Revenue',
    cropOpNetProfitLoss: 'Net Profit / Loss',
    cropOpCostPerKg: 'Cost per kg',
    cropOpBreakEvenRate: 'Break-Even Rate',
    cropOpHarvestedBasis: 'Harvested',
    cropOpAvgSellRate: 'Avg Sale',
    cropOpExpectedBasis: 'Based on expected yield',
    cropOpNoYieldBasis: 'Add expected yield or log a harvest sale to calculate break-even rate per kg.',
    cropOpAddExpense: 'Input Expense',
    cropOpAddHarvestSale: 'Harvest Sale',
    cropOpCategoryLabel: 'Expense Category',
    cropOpCatSeeds: 'Seeds',
    cropOpCatFertilizer: 'Fertilizer',
    cropOpCatLabour: 'Labour',
    cropOpCatDiesel: 'Diesel',
    cropOpCatTransport: 'Transport',
    cropOpCatOther: 'Other',
    cropOpHarvestSale: 'Harvest Sale',
    cropOpHarvestQtyLabel: 'Harvest Quantity (kg)',
    cropOpExpenseAmountLabel: 'Expense Amount (₹)',
    cropOpSaleAmountLabel: 'Sale Amount (₹)',
    cropOpNotePlaceholder: 'Shop name, mandi, or remark',
    cropOpSaveExpense: 'Add Expense',
    cropOpSaveHarvestSale: 'Add Harvest Sale',
    cropOpLedgerHistory: 'Batch Ledger Entries',
    cropOpNoEntriesYet: 'No expenses or harvest sales recorded in this batch yet.',
    cropOpErrCropName: 'Please enter a crop name.',
    cropOpErrValidNumber: 'Please enter a valid number.',
    cropOpErrAmount: 'Please enter an amount greater than 0.',
    cropOpErrHarvestQty: 'Please enter harvest quantity in kg.',
    cropOpErrDate: 'Please enter a valid date (YYYY-MM-DD).',

    // Labour Attendance & Wage Register
    labourBtnTitle: 'Labour Register',
    labourBtnSub: 'Coolie & wages',
    labourTitle: 'Labour & Wage Register',
    labourSubtitle: 'Daily attendance, advances & weekly coolie settlement',
    labourAddWorker: 'Add Worker',
    labourAddWorkerTitle: 'Add Farm Worker',
    labourWorkerNameLabel: 'Worker Name',
    labourWorkerNamePlaceholder: 'e.g. Ramesh, Savita',
    labourDailyWageLabel: 'Daily Wage (₹)',
    labourPhoneOptional: 'Phone (optional)',
    labourSaveWorker: 'Save Worker',
    labourTotalPending: 'Total Unsettled Payable',
    labourWorkersCount: 'Workers',
    labourToday: 'Today',
    labourYesterday: 'Yesterday',
    labourEmptyTitle: 'No workers added yet',
    labourEmptySub: 'Add farm workers with their daily wage to mark 1-tap attendance and settle weekly pay.',
    labourDayUnit: 'day',
    labourNetPayable: 'Net Payable',
    labourFullShort: 'Full',
    labourHalfShort: 'Half',
    labourEarned: 'Earned',
    labourAdvances: 'Advance',
    labourAllSettled: 'All wages settled',
    labourDateAlreadySettled: 'Already settled for this date',
    labourMarkForDate: 'Attendance for',
    labourFullDay: 'Full Day',
    labourHalfDay: 'Half Day',
    labourAbsent: 'Absent',
    labourAdvancePlaceholder: 'Cash advance given today (₹)',
    labourSaveAdvance: 'Save Advance',
    labourAdvanceSaved: 'Cash advance updated.',
    labourShareSlip: 'Wage Slip',
    labourSlipHeader: 'Farm Wage Slip',
    labourSlipCopied: 'Wage slip copied to clipboard.',
    labourMarkSettled: 'Mark Settled / Paid',
    labourConfirmSettled: 'Confirm Paid?',
    labourSettledToast: 'Wages marked as settled.',
    labourErrName: 'Please enter worker name.',
    labourErrWage: 'Please enter a daily wage greater than 0.',

    // Spray & Harvest Safety (PHI)
    sprayBtnTitle: 'Spray PHI Safety',
    sprayBtnSub: 'Safe harvest wait',
    sprayTitle: 'Spray & Harvest Safety (PHI)',
    spraySubtitle: 'Track pesticide waiting periods & safe harvest dates',
    sprayLogNew: 'Log Spray',
    sprayAddFormTitle: 'Log Chemical Spray',
    sprayPlotOptionalLabel: 'Plot / Field (optional)',
    sprayPlotPlaceholder: 'e.g. North Plot, Borewell Field',
    sprayChemicalLabel: 'Pesticide / Fungicide Name',
    sprayChemicalPlaceholder: 'e.g. Imidacloprid, Mancozeb',
    sprayDateLabel: 'Spray Date',
    sprayPhiDaysLabel: 'Safe Wait Period (PHI Days)',
    sprayDaysUnit: 'Days',
    spraySafeHarvestOn: 'Safe to Harvest From',
    sprayReminderHint: 'A 7:00 AM local reminder is automatically set for the safe harvest date on mobile.',
    sprayNotePlaceholder: 'Dosage, sprayer tank count, or weather note',
    spraySaveBtn: 'Save Spray Log',
    spraySavedToast: 'Spray log saved.',
    spraySavedWithReminder: 'Spray log saved and safe harvest reminder scheduled.',
    sprayActiveAlertBanner: '{count} spray wait period(s) currently active',
    sprayActiveAlertSub: 'Do not harvest restricted crops until the safe harvest date.',
    sprayEmptyTitle: 'No spray logs recorded',
    sprayEmptySub: 'Log pesticide or fungicide sprays with PHI waiting days to ensure residue-safe harvests.',
    sprayDaysLeftBadge: '{days}d left',
    spraySafeToHarvest: 'Safe to Harvest',
    sprayDoNotHarvestUntil: 'Do Not Harvest Until',
    spraySafeSince: 'Safe to harvest since',
    spraySprayedOn: 'Sprayed',
    sprayReminderScheduled: 'Reminder set (7:00 AM)',
    sprayErrCrop: 'Please enter a crop name.',
    sprayErrChemical: 'Please enter the pesticide or chemical name.',
    sprayErrPhiDays: 'Please enter valid PHI waiting days (0-180).',
    sprayPhiNotifTitle: 'Safe to Harvest: {crop}',
    sprayPhiNotifBody: 'The {days}-day PHI waiting period for {chemical} on {crop} is complete today.',

    // Phase 3 Sprint 19: Mandi Patti Settlement Tracker
    pattiBtnTitle: 'Mandi Patti',
    pattiBtnSub: 'Agent cuts & dues',
    pattiTitle: 'Mandi Patti Settlement',
    pattiSubtitle: 'Track APMC sales, deductions & agent pending dues',
    pattiNewBtn: 'New Patti',
    pattiFormTitle: 'Record Mandi Patti',
    pattiTotalPending: 'Pending from Agents',
    pattiTotalReceived: 'Total Received',
    pattiAgentNameLabel: 'Commission Agent / Dalal Name',
    pattiAgentNamePlaceholder: 'e.g. Sri Basaveshwara Traders',
    pattiMandiNameLabel: 'APMC / Mandi Name (optional)',
    pattiMandiPlaceholder: 'e.g. Kolar APMC, Yeshwanthpur',
    pattiAgentPhoneLabel: 'Agent Phone (optional)',
    pattiUnitLabel: 'Unit',
    pattiUnitKg: 'kg',
    pattiUnitCrates: 'Crates',
    pattiUnitBags: 'Bags',
    pattiQtyLabel: 'Quantity',
    pattiRateLabel: 'Rate',
    pattiDeductionsHeading: 'Mandi Deductions',
    pattiCommissionPctLabel: 'Commission (%)',
    pattiHamaliLabel: 'Hamali (₹)',
    pattiWeighingLabel: 'Weighing (₹)',
    pattiTransportLabel: 'Transport (₹)',
    pattiOtherDedLabel: 'Other Cuts (₹)',
    pattiGrossAmount: 'Gross Amount',
    pattiTotalDeductions: 'Total Deductions',
    pattiDeductionsShort: 'Deductions',
    pattiNetReceivable: 'Net Receivable',
    pattiHighDeductionAlert: 'High Deduction Alert: Total cuts are {pct}% (above 12% of gross).',
    pattiHighDeductionBadge: 'High Deduction: {pct}% of gross (>12%)',
    pattiInitialReceivedLabel: 'Amount Received Now (₹, optional)',
    pattiPhotoOptional: 'Patti Photo (optional)',
    pattiTakePhoto: 'Take Photo',
    pattiChoosePhoto: 'Gallery',
    pattiNotePlaceholder: 'Lot number, vehicle, or settlement remark',
    pattiSaveBtn: 'Save Mandi Patti',
    pattiSavedToast: 'Mandi patti saved.',
    pattiPaymentRecordedToast: 'Agent payment recorded.',
    pattiDriveArchivedToast: 'Patti photo archived to BS Diary folder on Google Drive.',
    pattiDriveArchivedBadge: 'Archived in BS Diary',
    pattiArchiveToDriveBtn: 'Archive to Drive (BS Diary)',
    pattiTabList: 'Pattis',
    pattiTabByAgent: 'By Agent',
    pattiEmptyTitle: 'No mandi pattis recorded',
    pattiEmptySub: 'Record APMC/dalal pattis to verify deductions and track pending settlements.',
    pattiStatusPending: 'Pending',
    pattiStatusPartial: 'Partial',
    pattiStatusSettled: 'Settled',
    pattiReceivedLabel: 'Received',
    pattiPendingBalance: 'Pending',
    pattiPendingShort: 'Due',
    pattiRecordPaymentBtn: 'Add Payment',
    pattiMarkFullPaid: 'Mark Paid',
    pattiWaFollowUpBtn: 'Send WhatsApp Balance Reminder',
    pattiWaReminderText: 'Namaste {agent}, gentle reminder regarding pending Mandi Patti settlement of {amount}. Please confirm payment date.',
    pattiErrAgent: 'Please enter the agent or dalal name.',
    pattiErrQtyRate: 'Please enter valid quantity and rate greater than 0.',

    // Harvest Tomorrow Pre-Book Card
    prebookBtnTitle: 'Harvest Tomorrow',
    prebookBtnSub: 'Direct buyer card',
    prebookTitle: 'Harvest Tomorrow Pre-Book',
    prebookSubtitle: 'Share farm-gate harvest lots directly with local shops & buyers',
    prebookNewBtn: 'New Card',
    prebookFormTitle: 'Create Harvest Pre-Book Card',
    prebookCardBadge: 'HARVEST TOMORROW - PRE-BOOK',
    prebookFromFarm: 'Farm',
    prebookGradeLabel: 'Quality Grade',
    prebookGradeA: 'Grade A',
    prebookGradeB: 'Grade B',
    prebookGradeMix: 'Mix',
    prebookAvailQtyLabel: 'Available Qty',
    prebookFarmGateRateLabel: 'Farm-Gate Rate',
    prebookEstLotValue: 'Est. Lot Value',
    prebookHarvestDateLabel: 'Harvest / Pickup Date',
    prebookTomorrow: 'Tomorrow',
    prebookDayAfter: 'Day After',
    prebookPickupWindowLabel: 'Pickup Window',
    prebookLocationLabel: 'Farm Location (optional)',
    prebookLocationPlaceholder: 'Village, landmark, or taluk',
    prebookContactLabel: 'Contact Phone (optional)',
    prebookNotePlaceholder: 'Freshly harvested, crates provided, bulk discount, etc.',
    prebookSaveBtn: 'Create Pre-Book Card',
    prebookSavedToast: 'Harvest pre-book card created.',
    prebookEmptyTitle: 'No pre-book cards yet',
    prebookEmptySub: 'Create a Harvest Tomorrow card to share farm-gate rates with wholesalers and retail shops.',
    prebookSharePdfBtn: 'Share Card (PDF)',
    prebookCopyWaBtn: 'Copy WhatsApp',
    prebookShareWaLabel: 'Open in WhatsApp',
    prebookCopiedToast: 'WhatsApp pre-book message copied.',
    prebookWaCallToAction: 'Direct Farm-Gate Supply - Call or WhatsApp to pre-book your lot.',
    prebookPdfDialogTitle: 'Share Harvest Pre-Book Card',

    // Phase 3 Sprint 20: Tank-Mix Calculator, Livestock Calendar, Cold Storage Tracker
    tankCalcBtnTitle: 'Tank-Mix Calc',
    tankCalcBtnSub: 'Spray & fertiliser',
    tankCalcTitle: 'Tank-Mix & Fertiliser Calculator',
    tankCalcSubtitle: 'Exact chemical dose per tank & fertiliser bags per plot',
    tankCalcSprayMode: 'Spray Tank-Mix',
    tankCalcFertMode: 'Fertiliser Dosage',
    tankCalcPlotSizeLabel: 'Plot Size',
    tankCalcGuntaConversionHint: '40 Guntas = 1 Acre',
    tankCalcChemicalOptional: 'Chemical / Spray Name (optional)',
    tankCalcTankSizeLabel: 'Sprayer Tank Size',
    tankCalcWaterPerAcreLabel: 'Water per Acre',
    tankCalcRecDoseLabel: 'Recommended Dose',
    tankCalcPricePerLitreOptional: 'Product Price (₹ / Litre, optional)',
    tankCalcPricePerKgOptional: 'Product Price (₹ / kg, optional)',
    tankCalcFertNameLabel: 'Fertiliser Name',
    tankCalcRecKgPerAcre: 'Recommended (kg/acre)',
    tankCalcBagPriceOptional: '50 kg Bag Price (₹, optional)',
    tankCalcResultsTitle: 'Calculated Dosage',
    tankCalcDosePerTank: 'Dose per Tank',
    tankCalcTotalTanks: 'Total Tanks',
    tankCalcTotalWater: 'Total Water',
    tankCalcTotalChemical: 'Total Chemical Needed',
    tankCalcTotalFertKg: 'Total Fertiliser',
    tankCalcBags50Kg: '50 kg Bags Needed',
    tankCalcEstimatedCost: 'Estimated Cost',
    tankCalcCopyBtn: 'Copy Calculation',
    tankCalcShareWaBtn: 'Share WhatsApp',
    tankCalcCopiedToast: 'Dosage calculation copied to clipboard.',

    livestockBtnTitle: 'Livestock Care',
    livestockBtnSub: 'Calving & vaccines',
    livestockTitle: 'Livestock & Dairy Calendar',
    livestockSubtitle: 'Track AI dates, expected calving & vaccination reminders',
    livestockAddBtn: 'Add Animal',
    livestockFormTitle: 'Add Livestock Record',
    livestockNameTagLabel: 'Animal Name / Ear Tag',
    livestockNameTagPlaceholder: 'e.g. Gauri #102, Lakshmi',
    livestockSpeciesLabel: 'Species',
    livestockSpeciesCow: 'Cow',
    livestockSpeciesBuffalo: 'Buffalo',
    livestockSpeciesGoat: 'Goat',
    livestockSpeciesSheep: 'Sheep',
    livestockSpeciesOther: 'Other',
    livestockBreedOptional: 'Breed (optional)',
    livestockBreedPlaceholder: 'e.g. HF, Gir, Murrah',
    livestockAiDateOptional: 'AI / Breeding Date (optional)',
    livestockExpectedCalving: 'Expected Calving',
    livestockVaccinationLabel: 'Vaccination Details',
    livestockVaccinePlaceholder: 'e.g. FMD, HS, BQ, Deworming',
    livestockLastVacDateLabel: 'Last Vaccination Date',
    livestockNextVacDateLabel: 'Next Due Date',
    livestockNotePlaceholder: 'Milk yield, vet doctor, or health note',
    livestockSaveBtn: 'Save Animal',
    livestockSavedToast: 'Livestock record saved.',
    livestockSavedWithReminder: 'Livestock saved and reminders scheduled.',
    livestockVacUpdatedToast: 'Vaccination updated and reminder rescheduled.',
    livestockUpcomingBanner: '{count} upcoming calving or vaccination alert(s)',
    livestockEmptyTitle: 'No livestock added yet',
    livestockEmptySub: 'Add cows, buffaloes, goats, or sheep to track calving countdowns and vaccination due dates.',
    livestockCalvingShort: 'Calving',
    livestockVaccineShort: 'Vaccine',
    livestockAiShort: 'AI',
    livestockDoneShort: 'Done',
    livestockNextShort: 'Next',
    livestockDueInDays: 'Due in {days} days',
    livestockDueToday: 'Due today',
    livestockOverdueDays: 'Overdue by {days}d',
    livestockLogVacBtn: 'Log Vaccination',
    livestockErrName: 'Please enter animal name or ear tag.',
    livestockErrVaccineName: 'Please enter the vaccine name.',
    livestockCalvingNotifTitle: 'Calving Due Soon: {name}',
    livestockCalvingNotifBody: '{name} is expected to calve on {date} (in 7 days). Prepare shelter & care.',
    livestockVaccineNotifTitle: 'Vaccination Due: {name}',
    livestockVaccineNotifBody: '{vaccine} vaccination is due today ({date}) for {name}.',

    storageBtnTitle: 'Cold Storage',
    storageBtnSub: 'Godown stock & rent',
    storageTitle: 'Cold Storage & Godown Tracker',
    storageSubtitle: 'Track stored bags, live monthly rent & break-even price',
    storageNewLotBtn: 'Store Lot',
    storageFormTitle: 'Log Cold Storage / Godown Lot',
    storageGodownNameLabel: 'Cold Storage / Godown Name',
    storageGodownPlaceholder: 'e.g. Sri Venkateshwara Cold Storage',
    storageCropPlaceholder: 'e.g. Onion, Potato, Dry Chilli',
    storageLotNumberOptional: 'Lot / Receipt No. (optional)',
    storageEntryDateLabel: 'Entry Date',
    storageTotalBagsLabel: 'Total Bags Stored',
    storageBagWeightOptional: 'Bag Weight (kg, optional)',
    storageMonthlyRentLabel: 'Monthly Rent / Bag (₹)',
    storageCostPerKgOptional: 'Cost / Purchase Rate (₹/kg, opt)',
    storageNotePlaceholder: 'Chamber number, quality grade, or remark',
    storageSaveBtn: 'Save Storage Lot',
    storageSavedToast: 'Cold storage lot saved.',
    storageWithdrawnToast: 'Bag withdrawal recorded.',
    storageRemainingBags: 'Remaining Bags',
    storageDaysStored: 'Days Stored',
    storageAccumulatedRent: 'Accumulated Rent',
    storageEnteredOn: 'Stored on',
    storageMonthShort: 'mo',
    storageStatusStored: 'Stored',
    storageStatusPartial: 'Partial',
    storageStatusCleared: 'Cleared',
    storageBreakEvenLabel: 'Break-Even Selling Price',
    storageWithdrawBtn: 'Withdraw Bags',
    storageAllBags: 'All',
    storageConfirmWithdraw: 'Withdraw',
    storageEmptyTitle: 'No stored lots yet',
    storageEmptySub: 'Log onion, potato, chilli, or grain lots to monitor accumulated rent and break-even price.',
    storageErrGodown: 'Please enter the godown or cold storage name.',
    storageErrBags: 'Please enter total bags greater than 0.',
    storageErrRent: 'Please enter a valid monthly rent per bag.',

    // Phase 3 Sprint 21: Independent Voice Language Pill & Biometric Status
    voiceLangSwitchLabel: 'Switch voice dictation language',
    ownerLockBiometricAvailableBadge: 'Available',
    ownerLockBiometricWebBadge: 'PIN Only (Web)',
    ownerLockBiometricNotEnrolledBadge: 'Not Enrolled',
    ownerLockBiometricWebNote: 'Fingerprint unlock works on Android & iOS apps. On web browsers, unlock with your 4-digit Owner PIN.',
    ownerLockBiometricNotEnrolledNote: 'Set up Fingerprint or Biometrics in your phone Settings to enable 1-tap unlock. Your 4-digit PIN always works.',

    // Phase 3 Sprint 23: Safe-Harvest Passport QR
    passportBtnTitle: 'Safe-Harvest QR',
    passportBtnSub: 'Crate & buyer trust tag',
    passportTitle: 'Safe-Harvest Passport QR',
    passportSubtitle: 'Zero-cost residue-safe harvest badge for buyers & crates',
    passportNewBtn: 'New QR',
    passportCreateTitle: 'Create Safe-Harvest Passport',
    passportCardHeader: 'SAFE-HARVEST PASSPORT',
    passportCodeLabel: 'Passport ID',
    passportGradeNatural: 'Natural / Zero-Spray',
    passportQtyLabel: 'Lot Quantity',
    passportHarvestDateLabel: 'Harvest Date',
    passportFarmerLabel: 'Farmer Name',
    passportVillageLabel: 'Village / Farm Location',
    passportPhoneOptionalLabel: 'Contact Phone (Optional)',
    passportNotePlaceholder: 'Fresh morning pick, sorted crates, farm-gate lot...',
    passportGenerateBtn: 'Generate Safe-Harvest QR',
    passportSavedToast: 'Safe-Harvest Passport QR created.',
    passportCopiedToast: 'WhatsApp verification text copied.',
    passportEmptyTitle: 'No Safe-Harvest Passports Yet',
    passportEmptySub: 'Create a scannable QR badge linked to your Spray PHI safety log to build instant buyer trust on crates and WhatsApp.',
    passportPhiStatusLabel: 'PHI Safety Status',
    passportLastSprayLabel: 'Last Spray',
    passportPhiPassedTitle: 'PHI Passed — Verified Safe to Harvest',
    passportPhiPassedShort: 'PHI Passed',
    passportPhiPassedSub: 'Last spray: {chemical} on {date} ({days} days ago). Waiting period completed.',
    passportPhiNoSprayTitle: 'No Chemical Spray Logged',
    passportPhiNoSprayShort: 'No Spray Logged',
    passportPhiNoSpraySub: 'Zero chemical spray entries found for this crop in your Spray Safety log.',
    passportPhiActiveTitle: 'Warning: PHI Wait Period Active',
    passportPhiActiveShort: 'PHI Wait Active',
    passportPhiActiveBanner: 'Warning: PHI Wait Period Active (Wait {days} Days)',
    passportPhiActiveSub: 'Last spray: {chemical}. Safe harvest begins on {date}.',
    passportShowQrBtn: 'Show Scannable QR Code',
    passportHideQrBtn: 'Hide QR Code',
    passportScanToVerify: 'Scan QR to Verify Harvest Safety',
    passportCrateStickerHint: 'Print & paste on crates or share with buyers on WhatsApp',
    passportSharePdfBtn: 'Share Card / Sticker (PDF)',
    passportCopyWaBtn: 'Copy WhatsApp Text',
    passportPdfDialogTitle: 'Share Safe-Harvest Passport PDF',
    passportErrCrop: 'Please enter the crop name.',
    passportErrQty: 'Please enter a lot quantity greater than 0.',
    passportErrFarmer: 'Please enter the farmer name.',
    passportErrVillage: 'Please enter the village or farm location.',
    sprayCreatePassportQrBtn: 'Create Safe-Harvest QR',

    // Phase 3 Sprint 24: Muddy-Hands Single-Sentence Voice Splitter
    muddyBtnTitle: 'Muddy-Hands Voice Log',
    muddyBtnSub: 'Speak 1 sentence to log coolie, spray & expenses together',
    muddyBtnSubShort: '1-sentence multi-log',
    muddyTitle: 'Muddy-Hands Voice Log',
    muddySubtitle: 'Speak one sentence — auto-splits into Labour, Spray & Expenses',
    muddySelectVoiceLang: 'Select Speech Language (Independent of App Language)',
    muddyTapToSpeak: 'Tap to Speak',
    muddyListeningStop: 'Listening... Tap to Stop',
    muddySpeakOneSentenceHint: 'Say wages, sprays, purchases, or farm notes in one go',
    muddySpokenSentenceLabel: 'Spoken Sentence (Editable)',
    muddyTryExampleBtn: 'Try example',
    muddyClearBtn: 'Clear',
    muddyExampleEn: 'Paid Ramesh 500 coolie, sprayed Tomato 2 acres and bought fertilizer 1200',
    muddyExampleKn: 'ರಮೇಶ್ಗೆ 500 ರೂಪಾಯಿ ಕೂಲಿ ಕೊಟ್ಟೆ ಮತ್ತು ಟೊಮೆಟೊಗೆ ಔಷಧಿ ಹೊಡೆದೆ ಮತ್ತು ಗೊಬ್ಬರ 1200 ರೂಪಾಯಿ',
    muddyExampleHi: 'रमेश को 500 रुपये मजदूरी दी और टमाटर पर दवा छिड़की और खाद 1200 रुपये',
    muddyDetectedCount: 'Detected {count} Ready-to-Save Entries',
    muddyEmptyTitle: 'Speak or Type One Sentence Above',
    muddyEmptySub: 'Separate actions with "and", commas, "ಮತ್ತು", or "और" to split labour, spray PHI, expenses, and diary notes automatically.',
    muddyKindLabour: 'Labour / Wage',
    muddyKindSpray: 'Spray PHI',
    muddyKindFinance: 'Expense / Income',
    muddyKindDiary: 'Farm Diary',
    muddyAmountInrLabel: 'Amount (₹)',
    muddyWageTypeLabel: 'Attendance / Payment Type',
    muddyModeAdvance: 'Advance',
    muddyDiaryTitleLabel: 'Activity Title',
    muddyDefaultSprayChem: 'Spray Medicine',
    muddySaveAllBtn: 'Save All ({count}) Entries',
    muddySavedAllToast: 'Saved {count} farm entries to your diary & registers.',
    muddyErrEmpty: 'Speak or enter at least one activity before saving.',
    muddyErrWorkerName: 'Entry #{num}: Please enter the worker name.',
    muddyErrCropName: 'Entry #{num}: Please enter the crop name.',
    muddyErrAmount: 'Entry #{num}: Please enter a valid ₹ amount.',
    muddyErrTitle: 'Entry #{num}: Please enter an activity title.',
  },
  kn: {
    brandName: 'ಬಿಎಸ್ ವಾಣಿ', vaani: 'ವಾಣಿ',
    tagline: 'ಪ್ರತಿ ಹೊಲದ ಕಥೆ, ಒಂದೇ ಡೈರಿಯಲ್ಲಿ',
    greeting: 'ನಿಮ್ಮ ಹೊಲ, ನಿಮ್ಮ ಕಥೆ.',
    intro: 'ನಿಮ್ಮ ದೈನಂದಿನ ಕೃಷಿ ಕೆಲಸಗಳು, ಖರ್ಚುಗಳು ಮತ್ತು ಋತುವಿನ ದಾಖಲೆಗಳನ್ನು ಒಂದೇ ಸ್ಥಳದಲ್ಲಿ ಇಡಿ.',
    addActivity: 'ಚಟುವಟಿಕೆ ಸೇರಿಸಿ', activities: 'ಚಟುವಟಿಕೆಗಳು', plots: 'ಹೊಲದ ಭಾಗಗಳು', season: 'ಪ್ರಸ್ತುತ ಋತು',
    recentActivities: 'ಇತ್ತೀಚಿನ ಚಟುವಟಿಕೆಗಳು', viewAll: 'ಎಲ್ಲವನ್ನೂ ನೋಡಿ', noActivities: 'ಇನ್ನೂ ಚಟುವಟಿಕೆಗಳಿಲ್ಲ',
    startDiary: 'ನಿಮ್ಮ ಡೈರಿಯನ್ನು ಪ್ರಾರಂಭಿಸಲು ಮೊದಲ ಕೃಷಿ ಚಟುವಟಿಕೆಯನ್ನು ಸೇರಿಸಿ.', farmerTools: 'ರೈತರ ಸಾಧನಗಳು',
    toolsComingSoon: 'ಹವಾಮಾನ ಸಲಹೆ, ಭೂಮಿ ಅಳತೆ ಪರಿವರ್ತನೆ ಮತ್ತು ಲಾಭ ಯೋಜನೆ ಮುಂದಿನ ಹಂತದಲ್ಲಿ ಸೇರಿಸಲಾಗುತ್ತದೆ.',
    diary: 'ಕೃಷಿ ಡೈರಿ', diarySubtitle: 'ನಿಮ್ಮ ಹೊಲದಲ್ಲಿ ನಡೆಯುವ ಕೆಲಸಗಳ ಸರಳ ದಾಖಲೆ.',
    home: 'ಮುಖಪುಟ', farm: 'ಹೊಲ', records: 'ದಾಖಲೆಗಳು', more: 'ಇನ್ನಷ್ಟು', myFarm: 'ನನ್ನ ಹೊಲ',
    settingsSubtitle: 'ಭಾಷೆ ಮತ್ತು ಅಪ್ಲಿಕೇಶನ್ ಆದ್ಯತೆಗಳು', language: 'ಅಪ್ಲಿಕೇಶನ್ ಭಾಷೆ',
    privacyTitle: 'ನಿಮ್ಮ ಡೇಟಾ, ನಿಮ್ಮ ನಿಯಂತ್ರಣ', privacyText: 'ಡೈರಿ ನಮೂದುಗಳು ಯಾವಾಗಲೂ ಮೊದಲು ಈ ಸಾಧನದಲ್ಲಿ ಸಂಗ್ರಹವಾಗುತ್ತವೆ ಮತ್ತು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಸಂಪೂರ್ಣವಾಗಿ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತವೆ. ಸೈನ್ ಇನ್ ಮಾಡುವುದು ಐಚ್ಛಿಕವಾಗಿದ್ದು, ಇದು ನಿಮ್ಮ ದಾಖಲೆಗಳನ್ನು ನಿಮ್ಮ ಸ್ವಂತ ಖಾತೆಗೆ ಮಾತ್ರ ಬ್ಯಾಕಪ್ ಮಾಡುತ್ತದೆ.',
    activityTitle: 'ಚಟುವಟಿಕೆಯ ಹೆಸರು', activityPlaceholder: 'ಉದಾ. ಸೋಯಾಬೀನ್ ಹೊಲಕ್ಕೆ ನೀರು ಹಾಕಿದೆ',
    category: 'ಚಟುವಟಿಕೆಯ ಪ್ರಕಾರ', notes: 'ಟಿಪ್ಪಣಿಗಳು (ಐಚ್ಛಿಕ)', notesPlaceholder: 'ಪ್ರಮಾಣ, ಖರ್ಚು ಅಥವಾ ಇತರ ವಿವರಗಳು…',
    saveActivity: 'ಚಟುವಟಿಕೆ ಉಳಿಸಿ', localNote: 'ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗುತ್ತದೆ, ಮತ್ತು ನೀವು ಸೈನ್ ಇನ್ ಆಗಿದ್ದರೆ ನಿಮ್ಮ ಖಾತೆಗೆ ಬ್ಯಾಕಪ್ ಆಗುತ್ತದೆ.',
    requiredTitle: 'ಚಟುವಟಿಕೆ ಅಗತ್ಯ', enterActivity: 'ಮುಂದುವರಿಯಲು ಚಟುವಟಿಕೆಯ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
    deleteEntry: 'ಚಟುವಟಿಕೆಯನ್ನು ಅಳಿಸಬೇಕೇ?', deleteConfirm: 'ಈ ಸಾಧನದಿಂದ ಚಟುವಟಿಕೆಯನ್ನು ತೆಗೆದುಹಾಕಲಾಗುತ್ತದೆ.',
    cancel: 'ರದ್ದುಮಾಡಿ', delete: 'ಅಳಿಸಿ',

    save: 'ಉಳಿಸಿ', today: 'ಇಂದು', invalidDate: 'ಸರಿಯಾದ ದಿನಾಂಕವನ್ನು YYYY-MM-DD ರೂಪದಲ್ಲಿ ನಮೂದಿಸಿ.',
    requiredField: 'ಈ ಕ್ಷೇತ್ರ ಅಗತ್ಯವಿದೆ.',
    deleteConfirmGeneric: 'ಈ ದಾಖಲೆಯನ್ನು ಈ ಸಾಧನದಿಂದ ತೆಗೆದುಹಾಕಲಾಗುತ್ತದೆ.',
    editActivity: 'ಚಟುವಟಿಕೆ ಸಂಪಾದಿಸಿ', noneOption: 'ಯಾವುದೂ ಇಲ್ಲ',

    profileTab: 'ಪ್ರೊಫೈಲ್', plotsTab: 'ಹೊಲದ ಭಾಗಗಳು', cropsTab: 'ಬೆಳೆಗಳು',
    farmName: 'ಹೊಲದ ಹೆಸರು', farmNamePlaceholder: 'ಉದಾ. ಹಸಿರು ಕಣಿವೆ ಫಾರ್ಮ್',
    farmerName: 'ರೈತರ ಹೆಸರು', farmerNamePlaceholder: 'ಉದಾ. ರಮೇಶ್ ಕುಮಾರ್',
    village: 'ಗ್ರಾಮ', villagePlaceholder: 'ಉದಾ. ಹೊಸಹಳ್ಳಿ',
    taluk: 'ತಾಲ್ಲೂಕು', talukPlaceholder: 'ಉದಾ. ನಂಜನಗೂಡು',
    district: 'ಜಿಲ್ಲೆ', districtPlaceholder: 'ಉದಾ. ಮೈಸೂರು',
    stateField: 'ರಾಜ್ಯ', statePlaceholder: 'ಉದಾ. ಕರ್ನಾಟಕ',
    totalArea: 'ಒಟ್ಟು ಭೂಮಿಯ ವಿಸ್ತೀರ್ಣ', unit: 'ಅಳತೆ ಘಟಕ',
    profileIntro: 'ಈ ಮಾಹಿತಿ ಈ ಸಾಧನದಲ್ಲೇ ಉಳಿಯುತ್ತದೆ ಮತ್ತು ನಿಮ್ಮ ಡೈರಿಯನ್ನು ವೈಯಕ್ತಿಕಗೊಳಿಸಲು ಸಹಾಯ ಮಾಡುತ್ತದೆ.',

    addPlot: 'ಹೊಲದ ಭಾಗ ಸೇರಿಸಿ', editPlot: 'ಹೊಲದ ಭಾಗ ಸಂಪಾದಿಸಿ', plotName: 'ಭಾಗದ ಹೆಸರು', plotNamePlaceholder: 'ಉದಾ. ಉತ್ತರ ಹೊಲ',
    plotArea: 'ವಿಸ್ತೀರ್ಣ', noPlotsYet: 'ಇನ್ನೂ ಹೊಲದ ಭಾಗಗಳಿಲ್ಲ', addFirstPlot: 'ನಿಮ್ಮ ಹೊಲವನ್ನು ಗುರುತಿಸಲು ಮೊದಲ ಭಾಗವನ್ನು ಸೇರಿಸಿ.',
    deletePlot: 'ಹೊಲದ ಭಾಗವನ್ನು ಅಳಿಸಬೇಕೇ?', noPlotLinked: 'ಯಾವುದೇ ಭಾಗ ಜೋಡಿಸಿಲ್ಲ',

    addCrop: 'ಬೆಳೆ ಸೇರಿಸಿ', editCrop: 'ಬೆಳೆ ಸಂಪಾದಿಸಿ', cropName: 'ಬೆಳೆಯ ಹೆಸರು', cropNamePlaceholder: 'ಉದಾ. ಸೋಯಾಬೀನ್',
    seasonField: 'ಋತು', linkToPlot: 'ಹೊಲದ ಭಾಗ (ಐಚ್ಛಿಕ)', linkToCrop: 'ಬೆಳೆ (ಐಚ್ಛಿಕ)',
    sowingDate: 'ಬಿತ್ತನೆ ದಿನಾಂಕ', expectedHarvestDate: 'ನಿರೀಕ್ಷಿತ ಕೊಯ್ಲು ದಿನಾಂಕ (ಐಚ್ಛಿಕ)',
    noCropsYet: 'ಇನ್ನೂ ಬೆಳೆಗಳಿಲ್ಲ', addFirstCrop: 'ಋತುವನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಲು ಮೊದಲ ಬೆಳೆಯನ್ನು ಸೇರಿಸಿ.',
    deleteCrop: 'ಬೆಳೆಯನ್ನು ಅಳಿಸಬೇಕೇ?', noCropLinked: 'ಯಾವುದೇ ಬೆಳೆ ಜೋಡಿಸಿಲ್ಲ',

    expenses: 'ಖರ್ಚುಗಳು', income: 'ಆದಾಯ', addExpense: 'ಖರ್ಚು ಸೇರಿಸಿ', addIncome: 'ಆದಾಯ ಸೇರಿಸಿ',
    editExpense: 'ಖರ್ಚು ಸಂಪಾದಿಸಿ', editIncome: 'ಆದಾಯ ಸಂಪಾದಿಸಿ', amount: 'ಮೊತ್ತ (₹)', amountPlaceholder: 'ಉದಾ. 1500',
    financeCategory: 'ವರ್ಗ', financeDate: 'ದಿನಾಂಕ', invalidAmount: 'ಸೊನ್ನೆಗಿಂತ ಹೆಚ್ಚಿನ ಸರಿಯಾದ ಮೊತ್ತವನ್ನು ನಮೂದಿಸಿ.',
    noExpensesYet: 'ಇನ್ನೂ ಖರ್ಚುಗಳಿಲ್ಲ', addFirstExpense: 'ಹೊಲದ ಖರ್ಚನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಲು ಮೊದಲ ಖರ್ಚನ್ನು ಸೇರಿಸಿ.',
    noIncomeYet: 'ಇನ್ನೂ ಆದಾಯವಿಲ್ಲ', addFirstIncome: 'ಹೊಲದ ಆದಾಯವನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಲು ಮೊದಲ ಆದಾಯವನ್ನು ಸೇರಿಸಿ.',
    deleteExpense: 'ಖರ್ಚನ್ನು ಅಳಿಸಬೇಕೇ?', deleteIncome: 'ಆದಾಯವನ್ನು ಅಳಿಸಬೇಕೇ?',
    totalExpenses: 'ಒಟ್ಟು ಖರ್ಚು', totalIncome: 'ಒಟ್ಟು ಆದಾಯ', netBalance: 'ನಿವ್ವಳ ಬ್ಯಾಲೆನ್ಸ್',
    netBalanceNote: 'ದಾಖಲಿಸಿದ ಖರ್ಚು ಮತ್ತು ಆದಾಯದಿಂದ ಮಾತ್ರ ಲೆಕ್ಕಹಾಕಲಾಗಿದೆ.',

    harvests: 'ಕೊಯ್ಲುಗಳು', addHarvest: 'ಕೊಯ್ಲು ಸೇರಿಸಿ', editHarvest: 'ಕೊಯ್ಲು ಸಂಪಾದಿಸಿ', harvestDate: 'ಕೊಯ್ಲು ದಿನಾಂಕ',
    quantity: 'ಪ್ರಮಾಣ', sellingPrice: 'ಪ್ರತಿ ಘಟಕದ ಮಾರಾಟ ಬೆಲೆ (ಐಚ್ಛಿಕ)', buyer: 'ಖರೀದಿದಾರ (ಐಚ್ಛಿಕ)',
    noHarvestsYet: 'ಇನ್ನೂ ಕೊಯ್ಲುಗಳಿಲ್ಲ', addFirstHarvest: 'ಬೆಳೆ ಕೊಯ್ಲು ಮಾಡಿದ ನಂತರ ಮೊದಲ ದಾಖಲೆಯನ್ನು ಸೇರಿಸಿ.',
    deleteHarvest: 'ಕೊಯ್ಲನ್ನು ಅಳಿಸಬೇಕೇ?', totalValue: 'ಒಟ್ಟು ಮೌಲ್ಯ', valueNotRecorded: 'ದಾಖಲಾಗಿಲ್ಲ',

    recordsOverviewTab: 'ಸಾರಾಂಶ', financeTab: 'ಖರ್ಚು ಮತ್ತು ಆದಾಯ', harvestsTab: 'ಕೊಯ್ಲುಗಳು',
    totalActivities: 'ಒಟ್ಟು ಚಟುವಟಿಕೆಗಳು', seasonalHistory: 'ಋತುವಿನ ಇತಿಹಾಸ', noDataYet: 'ಇನ್ನೂ ಡೇಟಾ ಇಲ್ಲ',

    backupRestore: 'ವರದಿ ರಫ್ತು ಮತ್ತು ಮರುಸ್ಥಾಪನೆ',
    exportData: 'ವರದಿ ರಫ್ತು ಮಾಡಿ ಮತ್ತು ಹಂಚಿಕೊಳ್ಳಿ',
    exportDescription: 'ನಿಮ್ಮ ಹೊಲದ ಸಾರಾಂಶ, ಚಟುವಟಿಕೆಗಳು, ಖರ್ಚು-ಆದಾಯ, ಕೊಯ್ಲು ಮತ್ತು ಬೆಳೆ ವೇಳಾಪಟ್ಟಿಗಳ PDF ವರದಿ ಅಥವಾ Excel (.csv) ಶೀಟ್ ರಚಿಸಿ ಹಂಚಿಕೊಳ್ಳಿ.',
    shareBackup: 'ವರದಿ ರಫ್ತು ಮತ್ತು ಹಂಚಿಕೆ (PDF / Excel)', copyToClipboard: 'ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ನಕಲಿಸಿ', copied: 'ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ನಕಲಿಸಲಾಗಿದೆ.',
    restoreData: 'ಬ್ಯಾಕಪ್‌ನಿಂದ ಮರುಸ್ಥಾಪಿಸಿ',
    restoreDescription: 'ಮರುಸ್ಥಾಪಿಸುವ ಮೊದಲು ಪೂರ್ವವೀಕ್ಷಿಸಲು ಹಿಂದೆ ರಫ್ತು ಮಾಡಿದ ಬ್ಯಾಕಪ್ ಅನ್ನು ಕೆಳಗೆ ಅಂಟಿಸಿ.',
    pasteBackupPlaceholder: 'ಬ್ಯಾಕಪ್ ಪಠ್ಯವನ್ನು ಇಲ್ಲಿ ಅಂಟಿಸಿ…',
    previewRestore: 'ಮರುಸ್ಥಾಪನೆ ಪೂರ್ವವೀಕ್ಷಿಸಿ',
    restoreWarningTitle: 'ಎಲ್ಲಾ ಡೇಟಾವನ್ನು ಬದಲಾಯಿಸಬೇಕೇ?',
    replaceDataWarning: 'ಇದು ಈ ಸಾಧನದಲ್ಲಿರುವ ಎಲ್ಲಾ ಡೇಟಾವನ್ನು ಈ ಬ್ಯಾಕಪ್‌ನ ವಿಷಯಗಳೊಂದಿಗೆ ಶಾಶ್ವತವಾಗಿ ಬದಲಾಯಿಸುತ್ತದೆ. ಇದನ್ನು ರದ್ದುಗೊಳಿಸಲಾಗುವುದಿಲ್ಲ.',
    recordsFoundInBackup: 'ಬ್ಯಾಕಪ್‌ನಲ್ಲಿ ಕಂಡುಬಂದ ದಾಖಲೆಗಳು', currentRecordsOnDevice: 'ಈ ಸಾಧನದಲ್ಲಿರುವ ಪ್ರಸ್ತುತ ದಾಖಲೆಗಳು',
    invalidBackupFile: 'ಇದು ಮಾನ್ಯ BhoomiShakti ಬ್ಯಾಕಪ್‌ನಂತೆ ಕಾಣುತ್ತಿಲ್ಲ.', restoreSuccess: 'ಡೇಟಾ ಯಶಸ್ವಿಯಾಗಿ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ.',
    confirmRestore: 'ಬದಲಾಯಿಸಿ ಮತ್ತು ಮರುಸ್ಥಾಪಿಸಿ',

    account: 'ಖಾತೆ', accountIntro: 'ನಿಮ್ಮ ಕೃಷಿ ಡೇಟಾವನ್ನು ಕ್ಲೌಡ್‌ಗೆ ಬ್ಯಾಕಪ್ ಮಾಡಲು ಮತ್ತು ಇನ್ನೊಂದು ಸಾಧನದಲ್ಲಿ ಬಳಸಲು ಸೈನ್ ಇನ್ ಮಾಡಿ. ಆ್ಯಪ್ ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಕೂಡ ಕೆಲಸ ಮಾಡುತ್ತಲೇ ಇರುತ್ತದೆ.',
    signedInAs: 'ಸೈನ್ ಇನ್ ಆಗಿದ್ದೀರಿ', signOut: 'ಸೈನ್ ಔಟ್',
    signIn: 'ಸೈನ್ ಇನ್', createAccount: 'ಖಾತೆ ರಚಿಸಿ', emailField: 'ಇಮೇಲ್', emailPlaceholder: 'you@example.com',
    passwordField: 'ಪಾಸ್‌ವರ್ಡ್', passwordPlaceholder: 'ಕನಿಷ್ಠ 6 ಅಕ್ಷರಗಳು', forgotPassword: 'ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರಾ?',
    resetPasswordSent: 'ಈ ಇಮೇಲ್‌ಗೆ ಖಾತೆ ಇದ್ದರೆ, ಮರುಹೊಂದಿಸುವ ಲಿಂಕ್ ಕಳುಹಿಸಲಾಗಿದೆ.',
    orDivider: 'ಅಥವಾ', continueWithGoogle: 'Google ಮೂಲಕ ಮುಂದುವರಿಸಿ',
    switchToSignIn: 'ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ? ಸೈನ್ ಇನ್ ಮಾಡಿ', switchToSignUp: 'ಖಾತೆ ಇಲ್ಲವೇ? ಒಂದನ್ನು ರಚಿಸಿ',
    cloudSyncNotConfigured: 'ಈ ಆ್ಯಪ್‌ಗೆ ಕ್ಲೌಡ್ ಸಿಂಕ್ ಇನ್ನೂ ಹೊಂದಿಸಲಾಗಿಲ್ಲ.',
    authErrorInvalidEmail: 'ಮಾನ್ಯ ಇಮೇಲ್ ವಿಳಾಸವನ್ನು ನಮೂದಿಸಿ.',
    authErrorEmailInUse: 'ಈ ಇಮೇಲ್‌ನೊಂದಿಗೆ ಖಾತೆ ಈಗಾಗಲೇ ಇದೆ. ಬದಲಿಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ.',
    authErrorWeakPassword: 'ಕನಿಷ್ಠ 6 ಅಕ್ಷರಗಳ ಪಾಸ್‌ವರ್ಡ್ ಆಯ್ಕೆಮಾಡಿ.',
    authErrorWrongCredentials: 'ತಪ್ಪಾದ ಇಮೇಲ್ ಅಥವಾ ಪಾಸ್‌ವರ್ಡ್.',
    authErrorTooManyRequests: 'ಹಲವು ಪ್ರಯತ್ನಗಳಾಗಿವೆ. ಸ್ವಲ್ಪ ಸಮಯ ಕಾದು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    authErrorUnauthorizedDomain: 'Firebase Auth ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ ದೃಢೀಕರಣ ಲಿಂಕ್ ಡೊಮೇನ್‌ಗೆ ಅನುಮತಿ ಇಲ್ಲ. Firebase Console ನ Authorized domains ಪಟ್ಟಿಯಲ್ಲಿ ಈ ಡೊಮೇನ್ ಸೇರಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    authErrorNetwork: 'ನೆಟ್‌ವರ್ಕ್ ದೋಷ. ನಿಮ್ಮ ಸಂಪರ್ಕವನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    authErrorPopupClosed: 'ಸೈನ್ ಇನ್ ರದ್ದಾಯಿತು.',
    authErrorGeneric: 'ಏನೋ ತಪ್ಪಾಗಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    authErrorGoogleNeedsDevBuild: 'ಈ ಸಾಧನದಲ್ಲಿ Google ಸೈನ್ ಇನ್‌ಗೆ ಆ್ಯಪ್‌ನ ಡೆವಲಪ್‌ಮೆಂಟ್ ಬಿಲ್ಡ್ ಬೇಕು, Expo Go ಅಲ್ಲ. ಇದು ಈಗ ವೆಬ್ ಆವೃತ್ತಿಯಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತದೆ.',

    claimLocalDataTitle: 'ನಿಮ್ಮ ಈಗಿರುವ ಡೇಟಾವನ್ನು ಬಳಸಬೇಕೇ?',
    claimLocalDataMessage: 'ಸೈನ್ ಇನ್ ಮಾಡುವ ಮೊದಲು ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಿದ ಕೃಷಿ ದಾಖಲೆಗಳು ನಿಮ್ಮಲ್ಲಿವೆ. ಅವುಗಳನ್ನು ನಿಮ್ಮ ಖಾತೆಗೆ ಸೇರಿಸಿ ಕ್ಲೌಡ್‌ಗೆ ಬ್ಯಾಕಪ್ ಮಾಡಬೇಕೇ?',
    claimLocalDataConfirm: 'ಹೌದು, ಈ ಡೇಟಾ ಬಳಸಿ', claimLocalDataSkip: 'ಬೇಡ, ಹೊಸದಾಗಿ ಪ್ರಾರಂಭಿಸಿ',

    syncNow: 'ಈಗ ಸಿಂಕ್ ಮಾಡಿ', syncing: 'ಸಿಂಕ್ ಆಗುತ್ತಿದೆ…', syncSuccess: 'ನವೀಕೃತವಾಗಿದೆ', syncError: 'ಸಿಂಕ್ ವಿಫಲವಾಗಿದೆ, ಮತ್ತೆ ಪ್ರಯತ್ನಿಸುತ್ತದೆ',
    lastSynced: 'ಕೊನೆಯ ಸಿಂಕ್', neverSynced: 'ಎಂದಿಗೂ ಸಿಂಕ್ ಆಗಿಲ್ಲ',
    syncDescription: 'ನಿಮ್ಮ ಕೃಷಿ ದಾಖಲೆಗಳು ನಿಮ್ಮ ಖಾತೆಗೆ ಬ್ಯಾಕಪ್ ಆಗಿವೆ ಮತ್ತು ಇನ್ನೊಂದು ಸಾಧನದಲ್ಲಿ ಸೈನ್ ಇನ್ ಮಾಡಿದಾಗ ಲಭ್ಯವಿರುತ್ತವೆ.',
    deleteAccount: 'ಖಾತೆ ಅಳಿಸಿ',
    deleteAccountIntro: 'ಇದು ನಿಮ್ಮ ಖಾತೆ, ನಿಮ್ಮ ಕ್ಲೌಡ್ ಬ್ಯಾಕಪ್ ಮತ್ತು ಈ ಸಾಧನದಲ್ಲಿರುವ ನಿಮ್ಮ ಕೃಷಿ ಡೇಟಾದ ಪ್ರತಿಯನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸುತ್ತದೆ. ಇದನ್ನು ರದ್ದುಗೊಳಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.',
    deleteAccountWarning: 'ಮುಂದುವರಿಯುವ ಮೊದಲು ಬ್ಯಾಕಪ್ ರಫ್ತು ಮಾಡಲು ನಾವು ಶಿಫಾರಸು ಮಾಡುತ್ತೇವೆ.',
    deleteAccountExportFirst: 'ಮೊದಲು ಬ್ಯಾಕಪ್ ರಫ್ತು ಮಾಡಿ',
    deleteAccountExportButton: 'ಬ್ಯಾಕಪ್ ರಫ್ತು ಮಾಡಿ',
    deleteAccountPasswordPrompt: 'ದೃಢೀಕರಿಸಲು ನಿಮ್ಮ ಪಾಸ್‌ವರ್ಡ್ ನಮೂದಿಸಿ.',
    deleteAccountConfirmField: 'ಪ್ರಸ್ತುತ ಪಾಸ್‌ವರ್ಡ್',
    deleteAccountConfirmButton: 'ನನ್ನ ಖಾತೆಯನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಿ',
    deleteAccountCancel: 'ರದ್ದುಮಾಡಿ',
    deleteAccountStepReauth: 'ನಿಮ್ಮ ಗುರುತನ್ನು ದೃಢೀಕರಿಸಲಾಗುತ್ತಿದೆ…',
    deleteAccountStepCloud: 'ನಿಮ್ಮ ಕ್ಲೌಡ್ ಡೇಟಾವನ್ನು ಅಳಿಸಲಾಗುತ್ತಿದೆ…',
    deleteAccountStepLocal: 'ಈ ಸಾಧನದಿಂದ ಡೇಟಾವನ್ನು ತೆಗೆದುಹಾಕಲಾಗುತ್ತಿದೆ…',
    deleteAccountStepAuth: 'ನಿಮ್ಮ ಖಾತೆಯನ್ನು ಅಳಿಸಲಾಗುತ್ತಿದೆ…',
    deleteAccountSuccess: 'ನಿಮ್ಮ ಖಾತೆ ಮತ್ತು ಡೇಟಾವನ್ನು ಅಳಿಸಲಾಗಿದೆ.',
    deleteAccountPartialFailure: 'ಕೆಲವು ಹಂತಗಳು ಪೂರ್ಣಗೊಂಡಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸುವುದು ಸುರಕ್ಷಿತ — ಈಗಾಗಲೇ ಅಳಿಸಿದ್ದು ನಕಲಾಗುವುದಿಲ್ಲ ಅಥವಾ ಕಳೆದುಹೋಗುವುದಿಲ್ಲ.',
    deleteAccountNeedsPassword: 'ಮುಂದುವರಿಯಲು ನಿಮ್ಮ ಪಾಸ್‌ವರ್ಡ್ ನಮೂದಿಸಿ.',
    deleteAccountGoogleNativeUnsupported: 'ಈ ಸಾಧನದಿಂದ Google ಖಾತೆಯನ್ನು ಅಳಿಸುವುದು ಇನ್ನೂ ಬೆಂಬಲಿತವಿಲ್ಲ. ದಯವಿಟ್ಟು ಈ ಖಾತೆಯನ್ನು ಅಳಿಸಲು ವೆಬ್ ಆ್ಯಪ್ ಬಳಸಿ.',
    deleteAccountDone: 'ಮುಗಿದಿದೆ',
    deleteAccountExported: 'ಬ್ಯಾಕಪ್ ರಫ್ತಾಗಿದೆ.',
    deleteAccountStepWaitingSync: 'ಮುಂದುವರಿಯುವ ಮೊದಲು ಬಾಕಿ ಇರುವ ಸಿಂಕ್ ಅನ್ನು ಪೂರ್ಣಗೊಳಿಸಲಾಗುತ್ತಿದೆ…',
    deleteAccountSyncBusy: 'ಸಿಂಕ್ ಪೂರ್ಣಗೊಳ್ಳಲು ನಿರೀಕ್ಷೆಗಿಂತ ಹೆಚ್ಚು ಸಮಯ ತೆಗೆದುಕೊಳ್ಳುತ್ತಿದೆ. ದಯವಿಟ್ಟು ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    deleteAccountStepLock: 'ಅಳಿಸುವಿಕೆಗಾಗಿ ನಿಮ್ಮ ಖಾತೆಯನ್ನು ಸುರಕ್ಷಿತಗೊಳಿಸಲಾಗುತ್ತಿದೆ…',

    workspaces: 'ಕಾರ್ಯಕ್ಷೇತ್ರಗಳು',
    workspacesSubtitle: 'ವಿವಿಧ ಕೃಷಿ ಪ್ಲಾಟ್‌ಗಳನ್ನು ಪ್ರತ್ಯೇಕ ಕಾರ್ಯಕ್ಷೇತ್ರಗಳಾಗಿ ನಿರ್ವಹಿಸಿ.',
    addWorkspace: 'ಕಾರ್ಯಕ್ಷೇತ್ರ ಸೇರಿಸಿ',
    editWorkspace: 'ಕಾರ್ಯಕ್ಷೇತ್ರ ಸಂಪಾದಿಸಿ',
    workspaceName: 'ಕಾರ್ಯಕ್ಷೇತ್ರದ ಹೆಸರು',
    workspaceNamePlaceholder: 'ಉದಾ. ದಕ್ಷಿಣ ಕೃಷಿ / ಸಾವಯವ ಪ್ಲಾಟ್',
    defaultWorkspaceName: 'ಡೀಫಾಲ್ಟ್',
    exportSeasonReport: 'ಋತುವಿನ ವರದಿ ರಫ್ತು ಮಾಡಿ (PDF)',

    cropStageCalendarTitle: 'ಸ್ವಯಂಚಾಲಿತ ಬೆಳೆ ಬೆಳವಣಿಗೆ ಕ್ಯಾಲೆಂಡರ್',
    cropStageCalendarSubtitle: 'ಕಾರ್ಯಕ್ಷೇತ್ರ-ಆಧಾರಿತ ಹಂತದ ಮೈಲಿಗಲ್ಲುಗಳು ಮತ್ತು ಕೃಷಿ ಜ್ಞಾಪನೆಗಳು',
    cropInputLabel: 'ಬೆಳೆಯ ಹೆಸರು',
    cropInputPlaceholder: 'ನಿಮ್ಮ ಬೆಳೆಯ ಹೆಸರನ್ನು ಟೈಪ್ ಮಾಡಿ (ಉದಾ: ಭತ್ತ, ಗೋಧಿ, ಹತ್ತಿ, ಜೋಳ…)',
    sowingDateLabel: 'ಬಿತ್ತನೆ ದಿನಾಂಕ (YYYY-MM-DD)',
    quickPick: 'ತ್ವರಿತ ಆಯ್ಕೆ:',
    trackedInWorkspace: 'ಕಾರ್ಯಕ್ಷೇತ್ರದಲ್ಲಿ ಟ್ರ್ಯಾಕ್ ಮಾಡಲಾಗಿದೆ:',
    newCropPlan: '＋ ಹೊಸ ಬೆಳೆ',
    growthSchedule: 'ಬೆಳವಣಿಗೆ ವೇಳಾಪಟ್ಟಿ',
    activeNow: 'ಈಗ ಸಕ್ರಿಯ',
    stageCompleted: 'ಪೂರ್ಣಗೊಂಡಿದೆ',
    stageUpcoming: 'ಮುಂಬರುವ',
    irrigation: 'ನೀರಾವರಿ',
    fertilizerNutrition: 'ಗೊಬ್ಬರ ಮತ್ತು ಪೋಷಕಾಂಶ',
    trackingActive: '✓ ಈ ಕಾರ್ಯಕ್ಷೇತ್ರದಲ್ಲಿ ಟ್ರ್ಯಾಕಿಂಗ್ ಸಕ್ರಿಯವಾಗಿದೆ',
    deleteSchedule: 'ವೇಳಾಪಟ್ಟಿ ಅಳಿಸಿ',
    deleteScheduleTitle: 'ವೇಳಾಪಟ್ಟಿ ಅಳಿಸುವುದೇ?',
    deleteScheduleConfirm: '{name} ಗಾಗಿ ಬೆಳವಣಿಗೆಯ ವೇಳಾಪಟ್ಟಿಯನ್ನು ಅಳಿಸುವುದೇ?',
    saveScheduleToWorkspace: 'ಕಾರ್ಯಕ್ಷೇತ್ರಕ್ಕೆ ವೇಳಾಪಟ್ಟಿ ಉಳಿಸಿ',
    savingSchedule: 'ಉಳಿಸಲಾಗುತ್ತಿದೆ…',
    daysGrowth: 'ಒಟ್ಟು ಬೆಳವಣಿಗೆಯ ದಿನಗಳು',
    cropMatured: 'ಬೆಳೆ ಪಕ್ವವಾಗಿದೆ',
    sowingInDays: 'ಇನ್ನೂ ಬಿತ್ತನೆಗೆ ಬಾಕಿ ದಿನಗಳು',
    stageLabel: 'ಹಂತ',
    stageGermination: 'ಮೊಳಕೆಯೊಡೆಯುವಿಕೆ',
    stageVegetative: 'ಸಸ್ಯಕ ಬೆಳವಣಿಗೆ',
    stageFlowering: 'ಹೂಬಿಡುವಿಕೆ/ಕಾಯಿ',
    stageHarvest: 'ಕೊಯ್ಲು',
    voiceInputStart: 'ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಪ್ರಾರಂಭಿಸಿ',
    voiceInputStop: 'ಧ್ವನಿ ಇನ್‌ಪುಟ್ ನಿಲ್ಲಿಸಿ',
    voiceListening: 'ಆಲಿಸಲಾಗುತ್ತಿದೆ… ನಿಲ್ಲಿಸಲು ಮೈಕ್ ಒತ್ತಿ',
    voicePermissionDenied: 'ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಧ್ವನಿ ಟೈಪಿಂಗ್ ಬಳಸಲು ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿ ನೀಡಿ.',
    voiceExpoGoUnsupported: 'ಮೊಬೈಲ್‌ನಲ್ಲಿ ಧ್ವನಿ ಟೈಪಿಂಗ್‌ಗೆ ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಿದ ಆ್ಯಪ್ ಅಥವಾ ಡೆವಲಪ್‌ಮೆಂಟ್ ಬಿಲ್ಡ್ ಅಗತ್ಯವಿದೆ (Expo Go ನಲ್ಲಿ ಲಭ್ಯವಿಲ್ಲ).',
    voiceUnsupportedBrowser: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಟೈಪಿಂಗ್ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು Chrome ಅಥವಾ Edge ಬಳಸಿ ಅಥವಾ ಕೈಯಾರೆ ಟೈಪ್ ಮಾಡಿ.',
    voiceUnavailableDevice: 'ಈ ಸಾಧನದಲ್ಲಿ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಸೇವೆ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು Google Speech Services ಸಕ್ರಿಯಗೊಳಿಸಿ.',
    voiceNoSpeech: 'ಯಾವುದೇ ಧ್ವನಿ ಕೇಳಿಸಲಿಲ್ಲ. ಮೈಕ್ ಒತ್ತಿ ಸ್ಪಷ್ಟವಾಗಿ ಮಾತನಾಡಿ.',
    voiceNetworkError: 'ಧ್ವನಿ ಟೈಪಿಂಗ್‌ಗೆ ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕ ಅಥವಾ ಆಫ್‌ಲೈನ್ ಭಾಷಾ ಪ್ಯಾಕ್ ಅಗತ್ಯವಿದೆ.',
    voiceErrorGeneric: 'ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಅನಿರೀಕ್ಷಿತವಾಗಿ ನಿಂತಿತು. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    farmerAccount: 'ರೈತರ ಖಾತೆ ಮತ್ತು ಕ್ಲೌಡ್ ಸಿಂಕ್',
    createFarmerAccount: 'ರೈತರ ಖಾತೆ ರಚಿಸಿ',
    villageOrFarm: 'ಗ್ರಾಮ / ಹೊಲದ ಹೆಸರು',
    villageOrFarmPlaceholder: 'ಉದಾ: ರಾಂಪುರ, ಮಂಡ್ಯ',
    farmerNamePlaceholderInput: 'ಉದಾ: ರಮೇಶ್ ಪಾಟೀಲ್',
    offlineNotice: 'ನಿಮ್ಮ ಡೈರಿ ಸಂಪೂರ್ಣವಾಗಿ ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತದೆ. ಡೇಟಾ ನಿಮ್ಮ ಫೋನಿನ SQLite ನಲ್ಲೇ ಸುರಕ್ಷಿತವಾಗಿರುತ್ತದೆ ಮತ್ತು ನೆಟ್‌ವರ್ಕ್ ಇದ್ದಾಗ ಕ್ಲೌಡ್‌ಗೆ ಸಿಂಕ್ ಆಗುತ್ತದೆ.',
    farmerAccountSubtitle: 'ನಿಮ್ಮ ಡೈರಿ ದಾಖಲೆಗಳು, ಬೆಳೆ ವೇಳಾಪಟ್ಟಿ ಮತ್ತು ಕೃಷಿ ವಿವರಗಳನ್ನು ಕ್ಲೌಡ್‌ನಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿರಿಸಿ.',
    syncingWithCloud: 'ನಿಮ್ಮ ಕೃಷಿ ದಾಖಲೆಗಳನ್ನು ಕ್ಲೌಡ್‌ಗೆ ಸಿಂಕ್ ಮಾಡಲಾಗುತ್ತಿದೆ…',
    syncedJustNow: 'ಈಗಷ್ಟೇ ಸಿಂಕ್ ಆಗಿದೆ',
    syncFailed: 'ಕ್ಲೌಡ್ ಸಿಂಕ್ ವಿಫಲವಾಗಿದೆ. ನಿಮ್ಮ ಫೋನಿನ ಡೇಟಾ ಸಂಪೂರ್ಣ ಸುರಕ್ಷಿತವಾಗಿದೆ.',
    syncStatusActive: 'ಸಕ್ರಿಯ',
    syncStatusFailed: 'ವಿಫಲವಾಗಿದೆ',
    verificationEmailSent: 'ದೃಢೀಕರಣ ಇಮೇಲ್ ಕಳುಹಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ಇನ್‌ಬಾಕ್ಸ್ ಅಥವಾ ಸ್ಪ್ಯಾಮ್ ಫೋಲ್ಡರ್ ಪರಿಶೀಲಿಸಿ, ನಂತರ ಸ್ಥಿತಿ ರಿಫ್ರೆಶ್ ಒತ್ತಿ.',
    verificationEmailRateLimited: 'ಹಲವು ಪ್ರಯತ್ನಗಳಾಗಿವೆ. ಮತ್ತೊಂದು ದೃಢೀಕರಣ ಇಮೇಲ್ ಕೇಳುವ ಮೊದಲು ಕೆಲವು ನಿಮಿಷ ಕಾಯಿರಿ.',
    emailNotVerified: 'ಇಮೇಲ್ ಇನ್ನೂ ದೃಢೀಕರಿಸಿಲ್ಲ',
    emailVerified: 'ದೃಢೀಕರಿಸಲಾಗಿದೆ',
    resendVerificationEmail: 'ದೃಢೀಕರಣ ಇಮೇಲ್ ಮತ್ತೆ ಕಳುಹಿಸಿ',
    resendVerificationCountdown: '{sec} ಸೆಕೆಂಡ್‌ಗಳಲ್ಲಿ ಮತ್ತೆ ಕಳುಹಿಸಿ',
    refreshVerificationStatusBtn: 'ಸ್ಥಿತಿ ರಿಫ್ರೆಶ್',
    emailVerifiedRefreshedMsg: 'ಇಮೇಲ್ ದೃಢೀಕರಿಸಲಾಗಿದೆ! ನಿಮ್ಮ ಖಾತೆ ಸ್ಥಿತಿ ನವೀಕರಿಸಲಾಗಿದೆ.',
    emailStillNotVerifiedMsg: 'ಇಮೇಲ್ ಇನ್ನೂ ದೃಢೀಕರಿಸಿಲ್ಲ. ನಿಮ್ಮ ಇನ್‌ಬಾಕ್ಸ್ ಅಥವಾ ಸ್ಪ್ಯಾಮ್ ಫೋಲ್ಡರ್‌ನಲ್ಲಿರುವ ಲಿಂಕ್ ತೆರೆದು ನಂತರ ಸ್ಥಿತಿ ರಿಫ್ರೆಶ್ ಒತ್ತಿ.',
    notificationsTitle: 'ಕೃಷಿ ಜ್ಞಾಪನೆಗಳು ಮತ್ತು ಎಚ್ಚರಿಕೆಗಳು',
    notificationsSubtitle: 'ಬೆಳೆ ಬೆಳವಣಿಗೆ ಹಂತದ ಬೆಳಗಿನ ಎಚ್ಚರಿಕೆಗಳು ಮತ್ತು ಪ್ರತಿದಿನ ಸಂಜೆಯ ಡೈರಿ ಜ್ಞಾಪನೆಗಳು.',
    dailyReminder: 'ಪ್ರತಿದಿನ ಸಂಜೆ 7:00 ಗಂಟೆಯ ಡೈರಿ ಜ್ಞಾಪನೆ',
    dailyReminderSubtitle: 'ದೈನಂದಿನ ಚಟುವಟಿಕೆಗಳು, ಖರ್ಚು-ವೆಚ್ಚ ಮತ್ತು ಇಳುವರಿ ದಾಖಲಿಸಲು ಪ್ರತಿದಿನ ಸಂಜೆ 7:00 ಗಂಟೆಗೆ ಜ್ಞಾಪನೆ.',
    dailyReminderNotifTitle: 'ದೈನಂದಿನ ಕೃಷಿ ಡೈರಿ ಜ್ಞಾಪನೆ',
    dailyReminderNotifBody: 'ಇಂದಿನ ಕೃಷಿ ಚಟುವಟಿಕೆಗಳು, ಖರ್ಚು ಮತ್ತು ಕೊಯ್ಲನ್ನು ಡೈರಿಯಲ್ಲಿ ದಾಖಲಿಸಲು ಸ್ವಲ್ಪ ಸಮಯ ನೀಡಿ.',
    notificationPermissionDenied: 'ಅಧಿಸೂಚನೆ ಅನುಮತಿ ನೀಡಿಲ್ಲ. ದಯವಿಟ್ಟು ಫೋನ್ ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ ಸಕ್ರಿಯಗೊಳಿಸಿ.',
    cropMilestonesActive: 'ಬೆಳೆ ಹಂತದ ಮೈಲಿಗಲ್ಲುಗಳಲ್ಲಿ ಬೆಳಿಗ್ಗೆ 7:00 ಗಂಟೆಗೆ ಎಚ್ಚರಿಕೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲಾಗಿದೆ.',
    alarmToneTitle: 'ಅಲಾರಾಂ ಶಬ್ದ: ಕೃಷಿ ಗಂಟೆ',
    alarmToneSubtitle: 'ನಿಮ್ಮ ಫೋನ್‌ನ ಜೋರಾದ ಅಲಾರಾಂ ಶಬ್ದವನ್ನು ಆಯ್ಕೆ ಮಾಡಲು ಅಲಾರಾಂ ಶಬ್ದ ಆಯ್ಕೆ ಮಾಡಿ ಒತ್ತಿ, ಅಥವಾ ಇಲ್ಲಿ ಪೂರ್ವವೀಕ್ಷಿಸಿ.',
    chooseAlarmTone: 'ಅಲಾರಾಂ ಶಬ್ದ ಆಯ್ಕೆ ಮಾಡಿ',
    previewAlarmTone: 'ಶಬ್ದ ಆಲಿಸಿ',
    alarmTonePreviewing: 'ಅಲಾರಾಂ ಶಬ್ದ ಪೂರ್ವವೀಕ್ಷಣೆ ಕಳುಹಿಸಲಾಗಿದೆ — ನಿಮ್ಮ ಫೋನ್ ಶಬ್ದವನ್ನು ಪರಿಶೀಲಿಸಿ!',
    alarmTonePreviewTitle: 'BS Vaani ಅಲಾರಾಂ ಶಬ್ದ',
    alarmTonePreviewBody: 'ಕೃಷಿ ಗಂಟೆ ಅಲಾರಾಂ ಪೂರ್ವವೀಕ್ಷಣೆ. ನಿಮ್ಮ ಫೋನ್ ಅಲಾರಾಂ ಶಬ್ದ ಬದಲಿಸಲು ಅಲಾರಾಂ ಶಬ್ದ ಆಯ್ಕೆ ಮಾಡಿ ಒತ್ತಿ.',
    morningWeatherAlert: 'ಬೆಳಗಿನ ಹವಾಮಾನ ಮತ್ತು ಸಿಂಪಡಣೆ ಎಚ್ಚರಿಕೆ (ಬೆಳಿಗ್ಗೆ 6:30)',
    morningWeatherAlertSubtitle: 'ಹೊಲದ ಕೆಲಸದ ಮೊದಲು ಗಾಳಿ, ಮಳೆ ಸಾಧ್ಯತೆ ಮತ್ತು ಸುರಕ್ಷಿತ ಸಿಂಪಡಣೆ ಸಮಯ ಪರಿಶೀಲಿಸಲು ಬೆಳಿಗ್ಗೆ 6:30 ಗಂಟೆಗೆ ಎಚ್ಚರಿಕೆ.',
    morningWeatherAlertNotifTitle: 'ಬೆಳಗಿನ ಹವಾಮಾನ ಮತ್ತು ಸಿಂಪಡಣೆ ಎಚ್ಚರಿಕೆ',
    morningWeatherAlertNotifBody: 'ಹೊಲಕ್ಕೆ ಹೋಗುವ ಮೊದಲು BS Vaani ಯಲ್ಲಿ ಇಂದಿನ ಗಾಳಿ, ಮಳೆ ಸಾಧ್ಯತೆ ಮತ್ತು ಸುರಕ್ಷಿತ ಸಿಂಪಡಣೆ ಸಮಯ ಪರಿಶೀಲಿಸಿ.',

    daysCultivatedLabel: 'ಈಗಾಗಲೇ ಬೆಳೆದ ದಿನಗಳು',
    daysCultivatedPlaceholder: 'ಉದಾ. 45',
    totalCropDaysLabel: 'ಒಟ್ಟು ಬೆಳೆ ಬೆಳವಣಿಗೆಯ ದಿನಗಳು',
    totalCropDaysPlaceholder: 'ಉದಾ. 150 (5+ ತಿಂಗಳು)',
    defaultDurationHint: 'ಸಾಮಾನ್ಯ ಅವಧಿ: {days} ದಿನಗಳು',
    monthsApprox: '~{months} ತಿಂಗಳು',
    popularCropsLabel: 'ಪ್ರಮುಖ ಬೆಳೆಗಳು:',
    bsjdkSystemLabel: 'ಬಿಎಸ್‌ಜೆಡಿಕೆ ಪೋಷಣೆ ಮತ್ತು ಆರೈಕೆ',
    dayWord: 'ದಿನ',
    dayShort: 'ದಿನ',
    daysRangeLabel: 'ದಿನಗಳು',
    daysUnit: 'ದಿನಗಳು',
    customCropDefault: 'ಇತರೆ ಬೆಳೆ',

    interactiveHub: 'ರೈತ ಕೇಂದ್ರ',
    toolWeather: 'ಹವಾಮಾನ',
    toolLandUnit: 'ಭೂಮಿ ಅಳತೆ',
    toolProfitPlanner: 'ಲಾಭ ಯೋಜನೆ',
    weatherHumidity: 'ಆರ್ದ್ರತೆ',
    weatherWind: 'ಗಾಳಿ ವೇಗ',
    weatherRainChance: 'ಮಳೆ ಸಾಧ್ಯತೆ',
    weatherHighLow: 'ಗರಿಷ್ಠ {high}° / ಕನಿಷ್ಠ {low}°',
    weatherKmhUnit: 'ಕಿಮೀ/ಗಂ',
    weatherActivePlots: 'ಸಕ್ರಿಯ ಹೊಲಗಳು',
    weatherSprayAdvisoryTitle: 'ಸಿಂಪಡಣೆ ಮತ್ತು ಕೃಷಿ ಸಲಹೆ',
    weatherIrrigationAdvisoryTitle: 'ನೀರಾವರಿ ಸಲಹೆ',
    weatherUpdating: 'ತಾಜಾ ಹವಾಮಾನ ಪಡೆಯಲಾಗುತ್ತಿದೆ…',
    weatherRefresh: 'ನವೀಕರಿಸಿ',
    weatherUseGps: 'ಜಿಪಿಎಸ್ ಬಳಸಿ',
    weatherSearchPlaceholder: 'ಗ್ರಾಮ / ಜಿಲ್ಲೆ (ಉದಾ. ಮಂಡ್ಯ)',
    weatherSearchBtn: 'ಹುಡುಕಿ',
    weatherLastUpdated: 'ಕೊನೆಯ ನವೀಕರಣ',
    weatherOfflineCached: 'ಆಫ್‌ಲೈನ್ — ಉಳಿಸಿದ ಹವಾಮಾನ',
    weatherNoData: 'ತಾಜಾ ಹವಾಮಾನ ಪಡೆಯಲು ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕಿಸಿ ಅಥವಾ ನಿಮ್ಮ ಗ್ರಾಮ/ಜಿಲ್ಲೆಯನ್ನು ನಮೂದಿಸಿ.',
    weatherGpsFallbackNotice: 'ಸ್ಥಳ ಅನುಮತಿ ನೀಡಿಲ್ಲ — ನಿಮ್ಮ ಹೊಲದ ಪ್ರದೇಶದ ಹವಾಮಾನ ತೋರಿಸಲಾಗುತ್ತಿದೆ.',
    weatherLocationNotFound: 'ಆ ಪ್ರದೇಶದ ಹವಾಮಾನ ಸಿಗಲಿಲ್ಲ. ಜಿಲ್ಲೆಯ ಹೆಸರನ್ನು ಪ್ರಯತ್ನಿಸಿ.',
    weatherClear: 'ಸ್ಪಷ್ಟ ಆಕಾಶ',
    weatherMainlyClear: 'ಬಹುತೇಕ ಸ್ಪಷ್ಟ',
    weatherPartlyCloudy: 'ಭಾಗಶಃ ಮೋಡ',
    weatherOvercast: 'ಮೋಡ ಕವಿದ ವಾತಾವರಣ',
    weatherFoggy: 'ಮಂಜು / ಇಬ್ಬನಿ',
    weatherDrizzle: 'ತುಂತುರು ಮಳೆ',
    weatherRain: 'ಮಳೆ',
    weatherHeavyRain: 'ಭಾರಿ ಮಳೆ',
    weatherShowers: 'ಮಳೆ ಹನಿಗಳು',
    weatherThunderstorm: 'ಗುಡುಗು ಸಹಿತ ಮಳೆ',
    weatherSprayAvoidRain: 'ಮಳೆ ಅಥವಾ ಮಳೆಯ ಸಾಧ್ಯತೆ ಇರುವುದರಿಂದ ಇಂದು ಬಿಎಸ್‌ಜೆಡಿಕೆ ಎಲೆ ಸಿಂಪಡಣೆ ಅಥವಾ ಜೈವಿಕ ದ್ರಾವಣ ಸಿಂಪಡಿಸಬೇಡಿ.',
    weatherSprayAvoidWind: 'ಗಾಳಿ ವೇಗ ಹೆಚ್ಚಾಗಿದೆ (≥18 ಕಿಮೀ/ಗಂ) — ಸಿಂಪಡಣೆ ಹರಡುವುದನ್ನು ತಡೆಯಲು ಈಗ ಸಿಂಪಡಿಸಬೇಡಿ. ಬೆಳಗಿನ ಜಾವ ಅಥವಾ ಸಂಜೆ ಕಾಯಿರಿ.',
    weatherSprayHotDry: 'ಬಿಸಿಲು ಮತ್ತು ಶುಷ್ಕ ಹವಾಮಾನವಿದೆ — ಎಲೆ ಸುಡುವುದನ್ನು ತಡೆಯಲು ಮಧ್ಯಾಹ್ನ ಸಿಂಪಡಿಸಬೇಡಿ. ಬೆಳಿಗ್ಗೆ 9 ಗಂಟೆಯ ಮೊದಲು ಸಿಂಪಡಿಸಿ.',
    weatherSprayHighHumidity: 'ಅಧಿಕ ಆರ್ದ್ರತೆ (≥85%) — ದಟ್ಟವಾದ ಬೆಳೆಗಳಲ್ಲಿ ಶಿಲೀಂಧ್ರ ರೋಗಗಳಿಗಾಗಿ ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಗಾಳಿಯಾಡುವಂತೆ ನೋಡಿಕೊಳ್ಳಿ.',
    weatherSprayOptimal: 'ಶಾಂತ ಗಾಳಿ ಮತ್ತು ಅನುಕೂಲಕರ ಹವಾಮಾನ — ಬಿಎಸ್‌ಜೆಡಿಕೆ ಜೀವಧಾರಾ ಎಲೆ ಸಿಂಪಡಣೆ ಮತ್ತು ಕಳೆ ತೆಗೆಯಲು ಉತ್ತಮ ಸಮಯ.',
    weatherIrrigRainExpected: 'ಮಳೆ ಬರುವ ಸಾಧ್ಯತೆ ಇದೆ ಅಥವಾ ಬೀಳುತ್ತಿದೆ — ನಿಗದಿತ ನೀರಾವರಿ ನಿಲ್ಲಿಸಿ ಮತ್ತು ಹೊಲದ ನೀರು ಬಸಿಯುವ ಕಾಲುವೆಗಳನ್ನು ಸ್ವಚ್ಛಗೊಳಿಸಿ.',
    weatherIrrigWindy: 'ಸಾಧಾರಣ ಗಾಳಿ ಬೀಸುತ್ತಿದೆ — ಆವಿಯಾಗುವುದನ್ನು ತಡೆಯಲು ಬೆಳಗಿನ ಜಾವ ಹನಿ ಅಥವಾ ಸಾಲು ನೀರಾವರಿ ನೀಡಿ.',
    weatherIrrigHotDry: 'ಅಧಿಕ ಬಿಸಿಲು ಮತ್ತು ಆವಿಯಾಗುವಿಕೆ — ಸಂಜೆ ಅಥವಾ ಬೆಳಿಗ್ಗೆ ಲಘು ನೀರಾವರಿ ನೀಡಿ ಮತ್ತು ಮಣ್ಣಿನ ಹೊದಿಕೆ (ಮಲ್ಚಿಂಗ್) ಕಾಪಾಡಿ.',
    weatherIrrigHighHumidity: 'ತೇವಾಂಶ ಹೆಚ್ಚಾಗಿದೆ — ನೀರಾವರಿ ಅಂತರವನ್ನು ಕಡಿಮೆ ಮಾಡಿ ಮತ್ತು ಬೇರುಗಳ ಬಳಿ ನೀರು ನಿಲ್ಲದಂತೆ ನೋಡಿಕೊಳ್ಳಿ.',
    weatherIrrigOptimal: 'ಸಮತೋಲಿತ ಹವಾಮಾನ — ವೇಳಾಪಟ್ಟಿಯಂತೆ ಹಂತವಾರು ನೀರಾವರಿ ಮತ್ತು ಬಿಎಸ್‌ಜೆಡಿಕೆ ಮಣ್ಣಿನ ತೇವಾಂಶ ರಕ್ಷಣೆ ಮುಂದುವರಿಸಿ.',
    landConverterDesc: 'ಸ್ಥಳೀಯ ಮತ್ತು ಪ್ರಮಾಣಿತ ಘಟಕಗಳ ನಡುವೆ ಭೂಮಿ ಅಳತೆಯನ್ನು ತಕ್ಷಣ ಪರಿವರ್ತಿಸಿ.',
    enterArea: 'ವಿಸ್ತೀರ್ಣ ನಮೂದಿಸಿ',
    selectUnit: 'ಘಟಕ ಆಯ್ಕೆಮಾಡಿ',
    profitPlannerDesc: 'ನಿಮ್ಮ ಕೊಯ್ಲಿನ ನಿರೀಕ್ಷಿತ ಆದಾಯ, ಖರ್ಚು ಮತ್ತು ನಿವ್ವಳ ಲಾಭವನ್ನು ಲೆಕ್ಕಹಾಕಿ.',
    expectedYieldKg: 'ನಿರೀಕ್ಷಿತ ಇಳುವರಿ (ಕೆ.ಜಿ.)',
    pricePerKg: 'ಪ್ರತಿ ಕೆ.ಜಿ. ದರ (₹)',
    estimatedExpensesLabel: 'ಅಂದಾಜು ಖರ್ಚು (₹)',
    projectedRevenue: 'ನಿರೀಕ್ಷಿತ ಆದಾಯ',
    estimatedExpensesSummary: 'ಅಂದಾಜು ಖರ್ಚು',
    netProjectedProfit: 'ನಿರೀಕ್ಷಿತ ನಿವ್ವಳ ಲಾಭ',
    netProjectedLoss: 'ನಿರೀಕ್ಷಿತ ನಿವ್ವಳ ನಷ್ಟ',
    profitMargin: 'ಲಾಭದ ಪ್ರಮಾಣ',
    vaultTitle: 'ರಸೀದಿ ಮತ್ತು ಮಣ್ಣು ವರದಿ ವಾಲ್ಟ್',
    vaultSubtitle: 'ಬಿಲ್ಲುಗಳು, ಮಂಡಿ ಚೀಟಿಗಳು ಮತ್ತು ಪರೀಕ್ಷಾ ವರದಿಗಳ ಕಾರ್ಯಕ್ಷೇತ್ರ-ಆಧಾರಿತ ಸಂಗ್ರಹ',
    vaultTakePhoto: 'ಫೋಟೋ ತೆಗೆಯಿರಿ',
    vaultUploadGallery: 'ಗ್ಯಾಲರಿಯಿಂದ ಅಪ್‌ಲೋಡ್',
    vaultFilterAll: 'ಎಲ್ಲಾ',
    vaultCatFertilizerBill: 'ಗೊಬ್ಬರ ಬಿಲ್',
    vaultCatMandiSlip: 'ಮಂಡಿ ಚೀಟಿ',
    vaultCatSoilReport: 'ಮಣ್ಣು ವರದಿ',
    vaultCatOther: 'ಇತರೆ',
    vaultEmptyTitle: 'ಯಾವುದೇ ದಾಖಲೆಗಳಿಲ್ಲ',
    vaultEmptyAll: 'ಈ ಕಾರ್ಯಕ್ಷೇತ್ರದಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿ ಸಂಗ್ರಹಿಸಲು ಗೊಬ್ಬರ ಬಿಲ್ ಅಥವಾ ಮಣ್ಣು ವರದಿಯ ಫೋಟೋ ತೆಗೆಯಿರಿ.',
    vaultEmptyCategory: '"{category}" ವಿಭಾಗದಲ್ಲಿ ಯಾವುದೇ ದಾಖಲೆಗಳಿಲ್ಲ.',
    vaultSaveModalTitle: 'ವಾಲ್ಟ್‌ಗೆ ದಾಖಲೆ ಉಳಿಸಿ',
    vaultDocTitleLabel: 'ದಾಖಲೆಯ ಶೀರ್ಷಿಕೆ *',
    vaultDocTitlePlaceholder: 'ಉದಾ. ಬಿಎಸ್‌ಜೆಡಿಕೆ / ಕೃಷಿ ಬಿಲ್ - ಮೇ 2026',
    vaultCategoryLabel: 'ವರ್ಗ *',
    vaultSaveBtn: 'ವಾಲ್ಟ್‌ಗೆ ಉಳಿಸಿ',
    vaultSavingBtn: 'ಉಳಿಸಲಾಗುತ್ತಿದೆ…',
    vaultPermRequiredTitle: 'ಅನುಮತಿ ಅಗತ್ಯವಿದೆ',
    vaultCameraPermMsg: 'ಬಿಲ್ಲುಗಳು ಮತ್ತು ಮಣ್ಣು ವರದಿಗಳ ಫೋಟೋ ತೆಗೆಯಲು ಕ್ಯಾಮೆರಾ ಅನುಮತಿ ಅಗತ್ಯವಿದೆ.',
    vaultGalleryPermMsg: 'ಬಿಲ್ಲುಗಳು ಮತ್ತು ಮಣ್ಣು ವರದಿಗಳ ಫೋಟೋ ಆಯ್ಕೆಮಾಡಲು ಗ್ಯಾಲರಿ ಅನುಮತಿ ಅಗತ್ಯವಿದೆ.',
    vaultCameraErrorTitle: 'ಕ್ಯಾಮೆರಾ ದೋಷ',
    vaultCameraErrorMsg: 'ಕ್ಯಾಮೆರಾ ತೆರೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    vaultGalleryErrorTitle: 'ಗ್ಯಾಲರಿ ದೋಷ',
    vaultGalleryErrorMsg: 'ಗ್ಯಾಲರಿ ತೆರೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    vaultTitleRequiredTitle: 'ಶೀರ್ಷಿಕೆ ಅಗತ್ಯವಿದೆ',
    vaultTitleRequiredMsg: 'ದಯವಿಟ್ಟು ಈ ದಾಖಲೆಗೆ ಶೀರ್ಷಿಕೆ ಅಥವಾ ವಿವರಣೆಯನ್ನು ನಮೂದಿಸಿ.',
    vaultSaveErrorTitle: 'ಉಳಿಸುವಲ್ಲಿ ದೋಷ',
    vaultSaveErrorMsg: 'ವಾಲ್ಟ್‌ಗೆ ದಾಖಲೆ ಉಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    vaultDeleteTitle: 'ದಾಖಲೆ ಅಳಿಸಿ',
    vaultDeleteConfirm: '"{title}" ಅನ್ನು ಅಳಿಸಬೇಕೇ? ಇದು ಚಿತ್ರ ಮತ್ತು ದಾಖಲೆಯನ್ನು ಶಾಶ್ವತವಾಗಿ ತೆಗೆದುಹಾಕುತ್ತದೆ.',

    exportShareReportTitle: 'ಕೃಷಿ ವರದಿ ರಫ್ತು ಮತ್ತು ಹಂಚಿಕೆ',
    exportShareReportSubtitle: 'WhatsApp, ಇಮೇಲ್ ಅಥವಾ Google Drive ಮೂಲಕ ದೈನಂದಿನ ಅಥವಾ ಋತುವಿನ ವರದಿಯನ್ನು ಹಂಚಿಕೊಳ್ಳಿ.',
    exportReportButton: 'ವರದಿ ರಫ್ತು ಮಾಡಿ',
    exportPdfReport: 'PDF ವರದಿ ರಫ್ತು ಮಾಡಿ',
    exportPdfReportDesc: 'ಆದಾಯ, ಖರ್ಚು, ದೈನಂದಿನ ಚಟುವಟಿಕೆಗಳು, ಕೊಯ್ಲು ಮತ್ತು ಬೆಳೆ ಹಂತಗಳ ವಿವರವಾದ PDF ವರದಿ.',
    exportCsvReport: 'Excel (.csv) ಶೀಟ್ ರಫ್ತು ಮಾಡಿ',
    exportCsvReportDesc: 'Microsoft Excel ಮತ್ತು Google Sheets ನಲ್ಲಿ ತೆರೆಯಬಹುದಾದ ಸ್ಪ್ರೆಡ್‌ಶೀಟ್.',
    exportGeneratingPdf: 'PDF ವರದಿ ಸಿದ್ಧವಾಗುತ್ತಿದೆ…',
    exportGeneratingCsv: 'Excel (.csv) ಶೀಟ್ ಸಿದ್ಧವಾಗುತ್ತಿದೆ…',
    exportSuccessPdf: 'PDF ವರದಿ ಹಂಚಿಕೊಳ್ಳಲು ಸಿದ್ಧವಾಗಿದೆ.',
    exportSuccessCsv: 'Excel (.csv) ಶೀಟ್ ಹಂಚಿಕೊಳ್ಳಲು ಸಿದ್ಧವಾಗಿದೆ.',
    exportErrorGeneric: 'ವರದಿಯನ್ನು ರಫ್ತು ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    exportSharingUnavailable: 'ಈ ಸಾಧನದಲ್ಲಿ ಫೈಲ್ ಹಂಚಿಕೆ ಲಭ್ಯವಿಲ್ಲ.',
    sharePdfDialogTitle: 'BS Vaani (ಭೂಮಿಶಕ್ತಿ) PDF ವರದಿ ಹಂಚಿಕೊಳ್ಳಿ',
    shareCsvDialogTitle: 'BS Vaani (ಭೂಮಿಶಕ್ತಿ) Excel (.csv) ಶೀಟ್ ಹಂಚಿಕೊಳ್ಳಿ',
    reportSummaryHeading: 'ಹೊಲದ ಸಾರಾಂಶ ಮತ್ತು ಆರ್ಥಿಕ ವಿವರ',
    reportFinanceHeading: 'ಆದಾಯ ಮತ್ತು ಖರ್ಚುಗಳು',
    reportHarvestsHeading: 'ಕೊಯ್ಲು ದಾಖಲೆಗಳು',
    reportActivitiesHeading: 'ದೈನಂದಿನ ಕೃಷಿ ಚಟುವಟಿಕೆಗಳು',
    reportCropSchedulesHeading: 'ಸ್ವಯಂಚಾಲಿತ ಬೆಳೆ ಬೆಳವಣಿಗೆ ವೇಳಾಪಟ್ಟಿ',
    reportGeneratedOn: 'ರಚಿಸಿದ ದಿನಾಂಕ',
    reportNoRecords: 'ಇನ್ನೂ ಯಾವುದೇ ದಾಖಲೆಗಳಿಲ್ಲ.',
    reportWorkspaceLabel: 'ಕಾರ್ಯಕ್ಷೇತ್ರ',

    marketTab: 'ಮಾರುಕಟ್ಟೆ',
    dailyMarket: 'ದೈನಂದಿನ ಮಾರುಕಟ್ಟೆ',
    dailyMarketSubtitle: 'ಬೆಳಗಿನ ಮಂಡಿ ಮಾರಾಟ, ತರಕಾರಿ ಬಾಕ್ಸ್, ಖರ್ಚು ಮತ್ತು ನಿವ್ವಳ ಲಾಭ ದಾಖಲಿಸಿ.',
    newMarketRecord: 'ಹೊಸ ಮಾರುಕಟ್ಟೆ ದಾಖಲೆ',
    editMarketRecord: 'ಮಾರುಕಟ್ಟೆ ದಾಖಲೆ ಸಂಪಾದಿಸಿ',
    deleteMarketRecord: 'ಮಾರುಕಟ್ಟೆ ದಾಖಲೆಯನ್ನು ಅಳಿಸಬೇಕೇ?',
    noMarketRecordsYet: 'ಇನ್ನೂ ಮಾರುಕಟ್ಟೆ ದಾಖಲೆಗಳಿಲ್ಲ',
    addFirstMarketRecord: 'ಇಂದಿನ ತರಕಾರಿ ಬಾಕ್ಸ್, ಮಂಡಿ ಖರ್ಚು ಮತ್ತು ನಿವ್ವಳ ಲಾಭ ದಾಖಲಿಸಲು "+ ಹೊಸ ಮಾರುಕಟ್ಟೆ ದಾಖಲೆ" ಒತ್ತಿ.',
    liveClockLabel: 'ಲೈವ್',
    marketGrossIncome: 'ಒಟ್ಟು ಆದಾಯ',
    marketTotalExpenses: 'ಮಾರುಕಟ್ಟೆ ಖರ್ಚು',
    marketNetProfit: 'ನಿವ್ವಳ ಲಾಭ',
    marketNetLoss: 'ನಿವ್ವಳ ನಷ್ಟ',
    pendingBaaki: 'ಬಾಕಿ ಮೊತ್ತ',
    pendingCrates: 'ಬಾಕಿ ಕ್ರೇಟ್‌ಗಳು',
    cratesPendingBadge: '{count} ಕ್ರೇಟ್ ಬಾಕಿ',
    boxesCountLabel: '{count} ಬಗೆಗಳು',
    marketLocationHeading: 'ಮಾರುಕಟ್ಟೆ ಸ್ಥಳ ಮತ್ತು ಸಮಯ',
    marketNameLabel: 'ಮಾರುಕಟ್ಟೆ / ಎಪಿಎಂಸಿ ಹೆಸರು',
    marketNamePlaceholder: 'ಉದಾ. ಕೆಆರ್ ಮಾರುಕಟ್ಟೆ / ಎಪಿಎಂಸಿ ಯಾರ್ಡ್',
    marketDateLabel: 'ಮಾರುಕಟ್ಟೆ ದಿನಾಂಕ',
    marketTimeLabel: 'ಮಾರುಕಟ್ಟೆ ಸಮಯ (24ಗಂ)',
    timeNowBtn: 'ಈಗ',
    invalidTime: 'ಸರಿಯಾದ ಸಮಯವನ್ನು HH:MM (00:00–23:59) ರೂಪದಲ್ಲಿ ನಮೂದಿಸಿ.',
    vegetableBoxesHeading: 'ತರಕಾರಿ ಬಾಕ್ಸ್‌ಗಳು',
    addVegetableBox: 'ತರಕಾರಿ ಬಾಕ್ಸ್ ಸೇರಿಸಿ',
    quickAddVegetables: 'ತಕ್ಷಣ ಸೇರಿಸಲು ಒತ್ತಿ:',
    vegetableNameLabel: 'ತರಕಾರಿ ಹೆಸರು',
    vegetableNamePlaceholder: 'ಉದಾ. ಟೊಮೆಟೊ, ಬೀನ್ಸ್, ಮೆಣಸಿನಕಾಯಿ…',
    gradeOptionalLabel: 'ಗ್ರೇಡ್ (ಐಚ್ಛಿಕ)',
    gradePlaceholder: 'ಉದಾ. ಗ್ರೇಡ್ ಎ / ನಾಟಿ',
    weightPerUnitLabel: 'ತೂಕ/ಘಟಕ ಕೆ.ಜಿ (ಐಚ್ಛಿಕ)',
    ratePerUnitLabel: 'ಪ್ರತಿ ಘಟಕ ದರ (₹)',
    lineTotalLabel: 'ಒಟ್ಟು ಮೊತ್ತ',
    removeItem: 'ತೆಗೆಯಿರಿ',
    atLeastOneVegetable: 'ಹೆಸರಿರುವ ಕನಿಷ್ಠ ಒಂದು ತರಕಾರಿ ಬಾಕ್ಸ್ ಸೇರಿಸಿ.',
    marketExpensesHeading: 'ಮಾರುಕಟ್ಟೆ ಖರ್ಚುಗಳು',
    addCustomExpense: 'ಇತರೆ ಖರ್ಚು ಸೇರಿಸಿ',
    expenseLabelPlaceholder: 'ಉದಾ. ಪ್ರವೇಶ ಶುಲ್ಕ, ತೂಕ ಶುಲ್ಕ…',
    expenseCommissionPreset: 'ಮಂಡಿ ಕಮಿಷನ್ / ದಲ್ಲಾಳಿ',
    expenseTransportPreset: 'ಸಾಗಣೆ / ಟೆಂಪೋ ಬಾಡಿಗೆ',
    expenseHamaliPreset: 'ಹಮಾಲಿ / ಇಳಿಸುವಿಕೆ',
    expenseCrateRentPreset: 'ಕ್ರೇಟ್ ಬಾಡಿಗೆ',
    expensePercentToggle: '% ಆದಾಯದ',
    expenseFlatToggle: 'ನಿಗದಿತ ₹',
    expensePercentPlaceholder: 'ಉದಾ. 8',
    settlementHeading: 'ಪಾವತಿ, ಕ್ರೇಟ್ ಮತ್ತು ಪಟ್ಟಿ ಫೋಟೋ',
    paymentStatusLabel: 'ಪಾವತಿ ಸ್ಥಿತಿ',
    pendingAmountLabel: 'ಬಾಕಿ ಮೊತ್ತ (₹)',
    agentNameLabel: 'ಏಜೆಂಟ್ / ಖರೀದಿದಾರರ ಹೆಸರು (ಐಚ್ಛಿಕ)',
    agentNamePlaceholder: 'ಉದಾ. ಶ್ರೀ ಲಕ್ಷ್ಮಿ ಟ್ರೇಡರ್ಸ್',
    cratesSentLabel: 'ಕಳುಹಿಸಿದ ಕ್ರೇಟ್‌ಗಳು',
    cratesReturnedLabel: 'ಹಿಂತಿರುಗಿದ ಕ್ರೇಟ್‌ಗಳು',
    attachPattiPhoto: 'ಪಟ್ಟಿ ಫೋಟೋ ಲಗತ್ತಿಸಿ (ಐಚ್ಛಿಕ)',
    pattiCameraBtn: 'ಕ್ಯಾಮೆರಾ',
    pattiGalleryBtn: 'ಗ್ಯಾಲರಿ',
    removePattiPhoto: 'ಫೋಟೋ ತೆಗೆಯಿರಿ',
    darkSlipModeOn: 'ಡಾರ್ಕ್ ಸ್ಲಿಪ್',
    darkSlipModeOff: 'ಲೈಟ್ ಸ್ಲಿಪ್',
    exportMarketLedgerCsv: 'ಲೆಡ್ಜರ್ ರಫ್ತು (Excel/CSV)',
    exportPattiPdf: 'PDF ಪಟ್ಟಿ',
    exportDayCsv: 'Excel (.csv)',
    marketPattiTitle: 'ದೈನಂದಿನ ಮಾರುಕಟ್ಟೆ ಪಟ್ಟಿ',
    marketPattiFooter: 'ಭೂಮಿಶಕ್ತಿ ದೈನಂದಿನ ಮಾರುಕಟ್ಟೆ ಲೆಡ್ಜರ್ · bhoomishakti.in',
    shareMarketPdfDialog: 'ಭೂಮಿಶಕ್ತಿ ಮಾರುಕಟ್ಟೆ ಪಟ್ಟಿ (PDF) ಹಂಚಿಕೊಳ್ಳಿ',
    shareMarketCsvDialog: 'ಭೂಮಿಶಕ್ತಿ ಮಾರುಕಟ್ಟೆ ಶೀಟ್ (Excel/CSV) ಹಂಚಿಕೊಳ್ಳಿ',
    marketExportNoRecords: 'ರಫ್ತು ಮಾಡಲು ಯಾವುದೇ ಮಾರುಕಟ್ಟೆ ದಾಖಲೆಗಳಿಲ್ಲ.',
    mandiAlarmTitle: 'ಮಂಡಿ ಬೆಳಗಿನ ಅಲಾರಾಂ',
    mandiAlarmSubtitle: 'ಬೆಳಗಿನ ಜಾವ ಮಾರುಕಟ್ಟೆ ಪ್ರಯಾಣ ಮತ್ತು ಲೋಡಿಂಗ್‌ಗೆ ಮುಂಚಿತವಾಗಿ ಜೋರಾದ ದೈನಂದಿನ ಅಲಾರಾಂ.',
    mandiAlarmTimeLabel: 'ಅಲಾರಾಂ ಸಮಯ',
    mandiAlarmCustomTimePlaceholder: 'HH:MM (ಉದಾ. 03:15)',
    mandiAlarmSetTimeBtn: 'ಸಮಯ ಹೊಂದಿಸಿ',
    mandiAlarmNotifTitle: 'ಮಂಡಿ ಬೆಳಗಿನ ಅಲಾರಾಂ',
    mandiAlarmNotifBody: 'ಬೆಳಗಿನ ಮಂಡಿಗೆ ಸಿದ್ಧರಾಗುವ ಸಮಯ! ಇಂದಿನ ತರಕಾರಿ ಬಾಕ್ಸ್‌ಗಳನ್ನು ದಾಖಲಿಸಲು BS Vaani ತೆರೆಯಿರಿ.',
    mandiAlarmScheduledNote: 'ಪ್ರತಿದಿನ {time} ಕ್ಕೆ ನಿಗದಿಯಾಗಿದೆ',

    driveCardTitle: 'ನನ್ನ Google Drive ಬ್ಯಾಕಪ್ (15 GB ಉಚಿತ)',
    driveCardSubtitle: 'ನಿಮ್ಮ ಸಂಪೂರ್ಣ ಡೈರಿಯನ್ನು ನಿಮ್ಮ ಸ್ವಂತ Google Drive ಗೆ ಖಾಸಗಿಯಾಗಿ ಬ್ಯಾಕಪ್ ಮಾಡಿ ಮತ್ತು ಮಾರುಕಟ್ಟೆ ಪಟ್ಟಿಗಳನ್ನು "BS Diary" ಫೋಲ್ಡರ್‌ನಲ್ಲಿ ಉಳಿಸಿ.',
    driveConnectBtn: 'Google Drive ಸಂಪರ್ಕಿಸಿ',
    driveReconnectBtn: 'ಮತ್ತೆ ಸಂಪರ್ಕಿಸಿ',
    driveDisconnectBtn: 'ಸಂಪರ್ಕ ಕಡಿತಗೊಳಿಸಿ',
    driveConnectedBadge: 'ಸಂಪರ್ಕಿಸಲಾಗಿದೆ',
    driveConnectedAs: 'Google Drive ಗೆ ಸಂಪರ್ಕಿಸಲಾಗಿದೆ',
    driveLastBackup: 'ಕೊನೆಯ Drive ಬ್ಯಾಕಪ್',
    driveNeverBackedUp: 'ಇನ್ನೂ Drive ಗೆ ಬ್ಯಾಕಪ್ ಮಾಡಿಲ್ಲ',
    driveBackupNowBtn: 'ಈಗ ನನ್ನ Drive ಗೆ ಬ್ಯಾಕಪ್ ಮಾಡಿ',
    driveBackingUp: 'Google Drive ಗೆ ಬ್ಯಾಕಪ್ ಆಗುತ್ತಿದೆ…',
    driveBackupSuccess: '{count} ಕಾರ್ಯಕ್ಷೇತ್ರ(ಗಳನ್ನು) ನಿಮ್ಮ Google Drive ಗೆ ಸುರಕ್ಷಿತವಾಗಿ ಬ್ಯಾಕಪ್ ಮಾಡಲಾಗಿದೆ.',
    driveRestoreBtn: 'ನನ್ನ Drive ನಿಂದ ಮರುಸ್ಥಾಪಿಸಿ',
    driveCheckingBackup: 'Google Drive ಬ್ಯಾಕಪ್ ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…',
    driveRestoreNewerWarning: 'ಗಮನಿಸಿ: ಈ ಸಾಧನದಲ್ಲಿ Drive ಬ್ಯಾಕಪ್‌ಗಿಂತ ಹೊಸ ಬದಲಾವಣೆಗಳಿವೆ. ಮರುಸ್ಥಾಪಿಸುವ ಮೊದಲು ಪರಿಶೀಲಿಸಿ.',
    saveToMyDrive: 'ನನ್ನ Drive ಗೆ ಉಳಿಸಿ',
    savingToDrive: 'Drive ಗೆ ಉಳಿಸಲಾಗುತ್ತಿದೆ…',
    savedToDriveSuccess: 'ನಿಮ್ಮ Google Drive ನ "BS Diary" ಫೋಲ್ಡರ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ.',
    saveReportToDriveDesc: 'ಈ ಕೃಷಿ ವರದಿಯನ್ನು ನಿಮ್ಮ Google Drive ನ "BS Diary" ಫೋಲ್ಡರ್‌ನಲ್ಲಿ ನೇರವಾಗಿ ಉಳಿಸಿ.',
    driveErrorNotConfigured: 'ಈ ಆ್ಯಪ್ ಬಿಲ್ಡ್‌ನಲ್ಲಿ Google Drive OAuth ಕ್ಲೈಂಟ್ ಐಡಿಗಳನ್ನು ಇನ್ನೂ ಹೊಂದಿಸಲಾಗಿಲ್ಲ.',
    driveErrorNotConnected: 'Drive ಬ್ಯಾಕಪ್ ಮತ್ತು ಉಳಿಸುವಿಕೆ ಬಳಸಲು ಮೊದಲು ನಿಮ್ಮ Google Drive ಸಂಪರ್ಕಿಸಿ.',
    driveErrorTokenExpired: 'ನಿಮ್ಮ Google Drive ಸೆಷನ್ ಅವಧಿ ಮುಗಿದಿದೆ. ಮತ್ತೆ ಸೈನ್ ಇನ್ ಮಾಡಲು Google Drive ಸಂಪರ್ಕಿಸಿ ಒತ್ತಿ.',
    driveErrorQuotaExceeded: 'ನಿಮ್ಮ 15 GB Google Drive ಸಂಗ್ರಹಣೆ ತುಂಬಿದೆ. ನಿಮ್ಮ ದಾಖಲೆಗಳು ಈ ಫೋನ್‌ನಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿ ಉಳಿದಿವೆ.',
    driveErrorNetwork: 'ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕವಿಲ್ಲ. ನೀವು ಆನ್‌ಲೈನ್‌ಗೆ ಬರುವವರೆಗೆ ನಿಮ್ಮ ದಾಖಲೆಗಳು ಈ ಫೋನ್‌ನಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿರುತ್ತವೆ.',
    driveErrorNoBackup: 'ಈ ಕಾರ್ಯಕ್ಷೇತ್ರಕ್ಕೆ ನಿಮ್ಮ Google Drive ನಲ್ಲಿ ಇನ್ನೂ ಯಾವುದೇ ಬ್ಯಾಕಪ್ ಫೈಲ್ ಸಿಗಲಿಲ್ಲ.',
    driveErrorInvalidBackup: 'Google Drive ನಲ್ಲಿರುವ ಬ್ಯಾಕಪ್ ಫೈಲ್ ಅನ್ನು ಓದಲಾಗಲಿಲ್ಲ.',
    driveErrorCancelled: 'Google Drive ಸೈನ್-ಇನ್ ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ.',
    driveErrorGeneric: 'Google Drive ಸೈನ್-ಇನ್ ಅಥವಾ ಸಿಂಕ್ ವಿಫಲವಾಗಿದೆ',
    driveErrorPopupBlocked: 'ಬ್ರೌಸರ್ Google ಸೈನ್-ಇನ್ ಪಾಪ್‌ಅಪ್ ಅನ್ನು ತಡೆದಿದೆ. ಈ ಸೈಟ್‌ಗೆ ಪಾಪ್‌ಅಪ್‌ಗಳನ್ನು ಅನುಮತಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    driveErrorRedirectMismatch: 'OAuth redirect_uri_mismatch: Google Cloud Console ನ Authorized redirect URIs ನಲ್ಲಿ ಈ ನಿಖರ URL ಸೇರಿಸಿ',
    driveErrorAccessDenied: 'Google Drive ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. Drive ಅನುಮತಿಯನ್ನು ಒಪ್ಪಿಕೊಳ್ಳಿ, ಅಥವಾ Google Cloud OAuth Consent Screen ನ Test Users ನಲ್ಲಿ ನಿಮ್ಮ ಇಮೇಲ್ ಸೇರಿಸಿ.',
    driveErrorMissingWebClientId: 'ನಿಮ್ಮ ಆ್ಯಪ್ ಪರಿಸರ ಸೆಟ್ಟಿಂಗ್‌ನಲ್ಲಿ EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ಇಲ್ಲ.',
    driveErrorMissingAndroidClientId: 'ನಿಮ್ಮ ಆ್ಯಪ್ ಬಿಲ್ಡ್ ಸೆಟ್ಟಿಂಗ್‌ನಲ್ಲಿ EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ಇಲ್ಲ.',
    driveErrorMissingIosClientId: 'ನಿಮ್ಮ ಆ್ಯಪ್ ಬಿಲ್ಡ್ ಸೆಟ್ಟಿಂಗ್‌ನಲ್ಲಿ EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ಇಲ್ಲ.',
    driveErrorRequestNotReady: 'Google ಸೈನ್-ಇನ್ ಇನ್ನೂ ಪ್ರಾರಂಭವಾಗುತ್ತಿದೆ. ದಯವಿಟ್ಟು ಒಂದು ಕ್ಷಣ ಕಾದು ಮತ್ತೆ ಒತ್ತಿ.',
    driveErrorAuthPopupLocked: 'ಮತ್ತೊಂದು Google ಸೈನ್-ಇನ್ ವಿಂಡೋ ಈಗಾಗಲೇ ತೆರೆದಿದೆ. ಮೊದಲು ಅದನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ ಅಥವಾ ಮುಚ್ಚಿ.',

    vaultCatWarrantySlip: 'ವಾರಂಟಿ ಸ್ಲಿಪ್',
    warrantyItemNameLabel: 'ಉಪಕರಣ / ವಸ್ತುವಿನ ಹೆಸರು',
    warrantyItemNamePlaceholder: 'ಉದಾ. ಬೋರ್‌ವೆಲ್ ಮೋಟಾರ್, ಬ್ಯಾಟರಿ ಸ್ಪ್ರೇಯರ್, ಟ್ರ್ಯಾಕ್ಟರ್…',
    warrantyExpiryDateLabel: 'ವಾರಂಟಿ ಮುಕ್ತಾಯ ದಿನಾಂಕ (YYYY-MM-DD)',
    warrantyQuickDurationLabel: 'ತ್ವರಿತ ವಾರಂಟಿ ಅವಧಿ:',
    warrantyAlertBeforeLabel: 'ಮುಕ್ತಾಯ ಅಲಾರಾಂ ಜ್ಞಾಪನೆ',
    warrantyAlertSameDay: 'ಅದೇ ದಿನ',
    warrantyAlert3Days: '3 ದಿನ ಮೊದಲು',
    warrantyAlert7Days: '7 ದಿನ ಮೊದಲು',
    warrantyAlert15Days: '15 ದಿನ ಮೊದಲು',
    warrantyInvalidExpiryMsg: 'ದಯವಿಟ್ಟು ಸರಿಯಾದ ವಾರಂಟಿ ಮುಕ್ತಾಯ ದಿನಾಂಕವನ್ನು YYYY-MM-DD ರೂಪದಲ್ಲಿ ನಮೂದಿಸಿ.',
    warrantyExpiresInDays: '{days} ದಿನಗಳಲ್ಲಿ ಮುಕ್ತಾಯ',
    warrantyExpiringToday: 'ಇಂದೇ ಮುಕ್ತಾಯ',
    warrantyExpired: 'ಅವಧಿ ಮುಗಿದಿದೆ',
    warrantyExpiryNotifTitle: 'ವಾರಂಟಿ ಇಂದೇ ಮುಕ್ತಾಯ · BS Vaani',
    warrantyExpiryNotifBody: '{item} ನ ವಾರಂಟಿ ಇಂದೇ ({date}) ಮುಕ್ತಾಯವಾಗುತ್ತದೆ. ಸ್ಲಿಪ್ ನೋಡಲು BS Vaani ವಾಲ್ಟ್ ತೆರೆಯಿರಿ.',
    warrantyPreExpiryNotifTitle: '{days} ದಿನಗಳಲ್ಲಿ ವಾರಂಟಿ ಮುಕ್ತಾಯ · BS Vaani',
    warrantyPreExpiryNotifBody: '{item} ನ ವಾರಂಟಿ {date} ರಂದು ಮುಕ್ತಾಯವಾಗುತ್ತದೆ ({days} ದಿನ ಬಾಕಿ). BS Vaani ವಾಲ್ಟ್ ಪರಿಶೀಲಿಸಿ.',
    alarmTroubleshootHint: 'ಸಲಹೆ: ಅಲಾರಾಂ ಜೋರಾಗಿ ಬಾರಿಸಲು ಮತ್ತು ವೈಬ್ರೇಟ್ ಆಗಲು ಫೋನ್ ಅಲಾರಾಂ ವಾಲ್ಯೂಮ್ ಹೆಚ್ಚಿಸಿ ಮತ್ತು Android ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ BS Vaani ಅಧಿಸೂಚನೆಗಳನ್ನು ಅನುಮತಿಸಿ.',

    marketSlipRefLabel: 'ಚೀಟಿ ಸಂಖ್ಯೆ',
    marketViewDailySlips: 'ದೈನಂದಿನ ಚೀಟಿಗಳು',
    marketViewByBuyerMarket: 'ಮಾರುಕಟ್ಟೆ / ಖರೀದಿದಾರರು',
    unnamedMarketOrBuyer: 'ಸಾಮಾನ್ಯ ಮಾರುಕಟ್ಟೆ / ನೇರ ಮಾರಾಟ',
    tripsCountLabel: '{count} ಟ್ರಿಪ್‌ಗಳು',
    tripSingleLabel: '1 ಟ್ರಿಪ್',
    unitsCountLabel: '{count} ಬಾಕ್ಸ್/ಘಟಕ',
    latestTripLabel: 'ಕೊನೆಯ ಭೇಟಿ',
    marketSummaryCsvHeading: 'ಮಾರುಕಟ್ಟೆ / ಖರೀದಿದಾರರ ಸಾರಾಂಶ',
    tripsColumnLabel: 'ಟ್ರಿಪ್‌ಗಳು',
    totalUnitsColumnLabel: 'ಒಟ್ಟು ಬಾಕ್ಸ್/ಘಟಕ',
    shareAppTitle: 'BS Vaani ಹಂಚಿಕೊಳ್ಳಿ',
    shareAppSubtitle: 'ದೈನಂದಿನ ಕೃಷಿ ಕೆಲಸ, ಮಂಡಿ ಪಟ್ಟಿ ಮತ್ತು ಬೆಳೆ ಬೆಳವಣಿಗೆಯನ್ನು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ದಾಖಲಿಸಲು ಸಹ ರೈತರನ್ನು ಆಹ್ವಾನಿಸಿ.',
    shareAppBtn: 'BS Vaani ಹಂಚಿಕೊಳ್ಳಿ',
    shareAppCopyBtn: 'ಸಂದೇಶ ನಕಲಿಸಿ',
    shareAppCopied: 'ಹಂಚಿಕೆ ಸಂದೇಶವನ್ನು ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ನಕಲಿಸಲಾಗಿದೆ.',
    shareAppMessage: 'ಭೂಮಿಶಕ್ತಿ BS Vaani — ದೈನಂದಿನ ಕೃಷಿ ಕೆಲಸ, ಮಂಡಿ ಮಾರಾಟ ಪಟ್ಟಿ, ಬೆಳೆ ಹಂತಗಳು ಮತ್ತು ಖರ್ಚು-ವೆಚ್ಚಗಳನ್ನು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ದಾಖಲಿಸಿ.\nಆ್ಯಪ್ ತೆರೆಯಿರಿ: https://app.bhoomishakti.in\nವೆಬ್‌ಸೈಟ್: https://www.bhoomishakti.in/',

    customItemsNoteLabel: 'ಇತರೆ ವಸ್ತುಗಳು / ಹೆಚ್ಚುವರಿ ವಿವರ (ಐಚ್ಛಿಕ)',
    customItemsNotePlaceholder: 'ಉದಾ. 2 ಚೀಲ ಬಿಡಿ ಮೆಣಸಿನಕಾಯಿ, ಮಾದರಿ ಬಾಕ್ಸ್, ಮಿಶ್ರ ಲಾಟ್ ವಿವರ…',
    buyerMarketerSectionHeading: 'ಖರೀದಿದಾರ / ವ್ಯಾಪಾರಿ ಆದಾಯ ಮತ್ತು ಖರ್ಚು (ಐಚ್ಛಿಕ)',
    buyerMarketerSectionHint: 'ವ್ಯಾಪಾರಿಗಳು, ಏಜೆಂಟರು ಅಥವಾ ಮಾರ್ಕೆಟರ್‌ಗಳು ತಮ್ಮ ಸ್ವಂತ ಲಾಭ-ಖರ್ಚು ದಾಖಲಿಸಲು (ಐಚ್ಛಿಕ).',
    buyerIncomeLabel: 'ಖರೀದಿದಾರ/ವ್ಯಾಪಾರಿ ಆದಾಯ (₹)',
    buyerExpenseLabel: 'ಖರೀದಿದಾರ/ವ್ಯಾಪಾರಿ ಖರ್ಚು (₹)',
    buyerMarketerNetLabel: 'ಖರೀದಿದಾರ/ವ್ಯಾಪಾರಿ ನಿವ್ವಳ',
    settledAmountLabel: 'ಪಾವತಿಸಿದ ಮೊತ್ತ (₹)',
    settledAmountShort: 'ಪಾವತಿಸಲಾಗಿದೆ',
    fillPendingBalanceBtn: 'ಬಾಕಿ ತುಂಬಿಸಿ',

    quickBillBtn: 'ತ್ವರಿತ ಬಿಲ್ POS',
    quickBillTitle: 'ತ್ವರಿತ ಗ್ರಾಹಕ ಬಿಲ್',
    quickBillSubtitle: 'ಟೈಪ್ ಅಥವಾ ಧ್ವನಿ ಮೂಲಕ ವಸ್ತುಗಳನ್ನು ಸೇರಿಸಿ, ನಂತರ ಪಾವತಿ ಮತ್ತು PDF ಬಿಲ್ QR ತೋರಿಸಿ.',
    customerNameOptionalLabel: 'ಗ್ರಾಹಕರ ಹೆಸರು (ಐಚ್ಛಿಕ)',
    customerNamePlaceholder: 'ಉದಾ. ಸುರೇಶ್ / ನೇರ ಗ್ರಾಹಕ',
    billItemsHeading: 'ವಸ್ತುಗಳು',
    addBillItemBtn: 'ವಸ್ತು ಸೇರಿಸಿ',
    billItemNamePlaceholder: 'ವಸ್ತುವಿನ ಹೆಸರು (ಉದಾ. ಟೊಮ್ಯಾಟೊ)',
    billItemPricePlaceholder: 'ಬೆಲೆ ₹',
    billTotalPriceLabel: 'ಒಟ್ಟು ಮೊತ್ತ',
    showPaymentAndBillQrBtn: 'ಪಾವತಿ ಮತ್ತು ಬಿಲ್ QR ತೋರಿಸಿ',
    billAtLeastOneItemError: 'ದಯವಿಟ್ಟು ಹೆಸರು ಅಥವಾ ಬೆಲೆ ಇರುವ ಕನಿಷ್ಠ ಒಂದು ವಸ್ತುವನ್ನು ಸೇರಿಸಿ.',
    billInvalidPriceError: 'ಪಾವತಿ QR ರಚಿಸಲು 0 ಕ್ಕಿಂತ ಹೆಚ್ಚಿನ ಸರಿಯಾದ ಬೆಲೆಯನ್ನು ನಮೂದಿಸಿ.',
    billQrModalTitle: 'ಗ್ರಾಹಕ ಪಾವತಿ ಮತ್ತು ಬಿಲ್ QR',
    billQrTabPayUpi: 'ಪಾವತಿಸಿ {amount} (UPI QR)',
    billQrTabPdfBill: 'ಗ್ರಾಹಕ PDF ಬಿಲ್ QR',
    billQrDynamicUpiOption: 'ಡೈನಾಮಿಕ್ UPI',
    billQrScannerOption: 'ಸ್ಕ್ಯಾನರ್ {num}',
    billQrScanToPayHint: 'ನಿಖರ ಮೊತ್ತ ಪಾವತಿಸಲು ಗ್ರಾಹಕರು PhonePe, GPay, Paytm ಅಥವಾ ಯಾವುದೇ UPI ಆ್ಯಪ್‌ನಿಂದ ಸ್ಕ್ಯಾನ್ ಮಾಡಬಹುದು.',
    billQrUpiNotConfigured: 'ಇನ್ನಷ್ಟು → ಮಾಲೀಕರ ಪಾವತಿ ಸೆಟಪ್‌ನಲ್ಲಿ ನಿಮ್ಮ UPI ID ಅಥವಾ ಪಾವತಿ ಸ್ಕ್ಯಾನರ್ ಚಿತ್ರಗಳನ್ನು ಸೇರಿಸಿ.',
    billQrPdfHint: 'ಗ್ರಾಹಕರು Google Lens ಅಥವಾ ಫೋನ್ ಕ್ಯಾಮೆರಾದಿಂದ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ತಕ್ಷಣ PDF ಬಿಲ್ ನೋಡಬಹುದು ಮತ್ತು ಡೌನ್‌ಲೋಡ್ ಮಾಡಬಹುದು.',
    billQrKeepOpenHint: 'ನೀವು ಪಾವತಿ ಪೂರ್ಣ / ಮುಚ್ಚಿ ಅಥವಾ ಬಿಲ್ ರದ್ದು ಒತ್ತುವವರೆಗೆ ಈ ಪರದೆ ತೆರೆದಿರುತ್ತದೆ.',
    billPaymentDoneCloseBtn: 'ಪಾವತಿ ಪೂರ್ಣ / ಮುಚ್ಚಿ',
    billCancelBtn: 'ಬಿಲ್ ರದ್ದುಮಾಡಿ',
    billPaidSuccessToast: 'ಬಿಲ್ ಪಾವತಿಸಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ. ಮುಂದಿನ ಗ್ರಾಹಕರಿಗೆ ಸಿದ್ಧ.',
    billNumberLabel: 'ಬಿಲ್ ಸಂ.',
    recentBillsHeading: 'ಇತ್ತೀಚಿನ ಗ್ರಾಹಕ ಬಿಲ್‌ಗಳು',
    billStatusPaid: 'ಪಾವತಿಸಲಾಗಿದೆ',
    billStatusPending: 'ಬಾಕಿ',
    billStatusCancelled: 'ರದ್ದಾಗಿದೆ',
    paymentSetupTitle: 'ಮಾಲೀಕರ ಪಾವತಿ ಮತ್ತು ಸ್ಕ್ಯಾನರ್ ಸೆಟಪ್',
    paymentSetupSubtitle: 'ತ್ವರಿತ ಗ್ರಾಹಕ ಬಿಲ್ಲಿಂಗ್‌ಗಾಗಿ ಗರಿಷ್ಠ 3 ಪಾವತಿ QR ಸ್ಕ್ಯಾನರ್ ಚಿತ್ರಗಳನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ ಮತ್ತು UPI ID ನಮೂದಿಸಿ.',
    paymentScannersHeading: 'ಪಾವತಿ QR ಸ್ಕ್ಯಾನರ್‌ಗಳು (ಗರಿಷ್ಠ 3)',
    paymentScannerSlotLabel: 'ಸ್ಕ್ಯಾನರ್ {num}',
    paymentScannerUploadBtn: 'ಅಪ್‌ಲೋಡ್',
    paymentScannerReplaceBtn: 'ಬದಲಿಸಿ',
    paymentScannerRemoveBtn: 'ತೆಗೆಯಿರಿ',
    ownerUpiIdLabel: 'ಮಾಲೀಕರ UPI ID',
    ownerUpiIdPlaceholder: 'ಉದಾ. farmname@upi',
    savePaymentSetupBtn: 'ಪಾವತಿ ಸೆಟಪ್ ಉಳಿಸಿ',
    paymentSetupSavedMsg: 'ಪಾವತಿ ಸೆಟ್ಟಿಂಗ್‌ಗಳನ್ನು ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ.',
    webReceiptTitle: 'BS Vaani ಗ್ರಾಹಕ ಬಿಲ್',
    webReceiptShopLabel: 'ಅಂಗಡಿ / ಹೊಲ',
    webReceiptCustomerLabel: 'ಗ್ರಾಹಕ',
    webReceiptDateLabel: 'ದಿನಾಂಕ',
    webReceiptItemCol: 'ವಸ್ತು',
    webReceiptQtyCol: 'ಪ್ರಮಾಣ',
    webReceiptPriceCol: 'ಬೆಲೆ',
    webReceiptGrandTotal: 'ಒಟ್ಟು ಮೊತ್ತ',
    webReceiptDownloadPdfBtn: 'PDF ಬಿಲ್ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ',
    webReceiptOpenAppBtn: 'BS Vaani ಆ್ಯಪ್ ತೆರೆಯಿರಿ',
    webReceiptPoweredBy: 'BS Vaani · ಭೂಮಿಶಕ್ತಿ ಮೂಲಕ ರಚಿಸಲಾಗಿದೆ',
    webReceiptInvalidMsg: 'ಈ ಬಿಲ್ ಲಿಂಕ್ ಅಪೂರ್ಣವಾಗಿದೆ ಅಥವಾ ಅವಧಿ ಮುಗಿದಿದೆ.',

    billDiscountHeading: 'ಸಂಜೆ ಕ್ಲಿಯರೆನ್ಸ್ / ತ್ವರಿತ ರಿಯಾಯಿತಿ',
    billDiscountNone: 'ರಿಯಾಯಿತಿ ಇಲ್ಲ',
    billDiscount10Off: '10% ರಿಯಾಯಿತಿ',
    billDiscount20Off: '20% ರಿಯಾಯಿತಿ',
    billDiscountFlatOff: 'ನೇರ ₹ ಕಡಿತ',
    billDiscountFlatPlaceholder: '₹ ರಿಯಾಯಿತಿ ನಮೂದಿಸಿ',
    billSubtotalLabel: 'ವಸ್ತುಗಳ ಉಪಮೊತ್ತ',
    billClearanceSavingsLabel: 'ಕ್ಲಿಯರೆನ್ಸ್ ರಿಯಾಯಿತಿ',
    billProduceTotalLabel: 'ತರಕಾರಿ ನಿವ್ವಳ ಮೊತ್ತ',
    billDepositToggleHeading: 'ಗೋಣಿ ಚೀಲ / ಕ್ರೇಟ್ ಠೇವಣಿ (ಐಚ್ಛಿಕ)',
    billDepositSeparateHint: 'ತರಕಾರಿ ಲಾಭದಿಂದ ಪ್ರತ್ಯೇಕವಾಗಿ ದಾಖಲಾಗುತ್ತದೆ; ವಾಪಸ್ ನೀಡಿದಾಗ ಮರುಪಾವತಿ.',
    billContainerGunnyBag: 'ಗೋಣಿ ಚೀಲ',
    billContainerGunnyBags: 'ಗೋಣಿ ಚೀಲಗಳು',
    billContainerCrate: 'ಕ್ರೇಟ್',
    billContainerCrates: 'ಕ್ರೇಟ್‌ಗಳು',
    billContainerQtyLabel: 'ಸಂಖ್ಯೆ',
    billContainerDepositUnitLabel: 'ಒಂದಕ್ಕೆ ಠೇವಣಿ (₹)',
    billContainerReturnByLabel: 'ವಾಪಸ್ ನೀಡುವ ಗಡುವು',
    billReturnTodayEvening: 'ಇಂದು ಸಂಜೆ',
    billReturnTomorrow: 'ನಾಳೆ',
    billReturnThreeDays: '3 ದಿನ',
    billReturnCustomPlaceholder: 'YYYY-MM-DD HH:mm',
    billDepositHeldLabel: 'ಮರುಪಾವತಿ ಠೇವಣಿ',
    billDepositTokenTitle: 'ಮರುಪಾವತಿ ಠೇವಣಿ ಟೋಕನ್',
    billDepositTokenRefundLine: 'ವಾಪಸ್ ನೀಡಿದಾಗ ಪೂರ್ಣ {amount} ಮರುಪಾವತಿ',
    billDepositReturnByShort: 'ವಾಪಸ್ ಗಡುವು',
    billOverdueBadge: 'ಗಡುವು ಮೀರಿದೆ',
    billReturnBagsBtn: 'ಚೀಲ ವಾಪಸ್',
    billReturnQtyPrompt: 'ಈಗ ವಾಪಸ್ ಬಂದ ಸಂಖ್ಯೆ',
    billConfirmReturnBtn: 'ವಾಪಸ್ ದೃಢೀಕರಿಸಿ & ಮರುಪಾವತಿ',
    billRefundHandBackToast: '{qty} ವಾಪಸ್ ಪಡೆಯಲಾಗಿದೆ · ಗ್ರಾಹಕರಿಗೆ {amount} ಮರುಪಾವತಿಸಿ.',
    billBagsOutSummary: '{remaining}/{total} ಬಾಕಿ · ಠೇವಣಿ {amount}',
    billBagsAllReturned: 'ಎಲ್ಲಾ ವಾಪಸ್ & ಮರುಪಾವತಿ ಪೂರ್ಣ',
    billPaymentModeHeading: 'ಪಾವತಿ ವಿಧಾನ',
    billModeFullPaid: 'ಪೂರ್ಣ ಪಾವತಿ',
    billModePartialPay: 'ಭಾಗಶಃ ಪಾವತಿ',
    billModeFullUdhaar: 'ಪೂರ್ಣ ಬಾಕಿ (ಉಧಾರ್)',
    billPaidNowLabel: 'ಈಗ ಪಾವತಿಸಿದ್ದು (₹)',
    billBalanceDueLabel: 'ಬಾಕಿ ಮೊತ್ತ (₹)',
    billTotalPayableNowLabel: 'ಈಗ ಪಾವತಿಸಬೇಕಾದ ಒಟ್ಟು',
    billCollectingNowLabel: 'ಈಗ ಸಂಗ್ರಹಿಸುತ್ತಿರುವ ಮೊತ್ತ',
    billPaymentSummaryTitle: 'ಪಾವತಿ ಸಾರಾಂಶ',
    billPaidShort: 'ಪಾವತಿಸಲಾಗಿದೆ',
    billDueShort: 'ಬಾಕಿ ಮೊತ್ತ',
    billTabAll: 'ಎಲ್ಲಾ',
    billTabUdhaarDue: 'ಉಧಾರ್ / ಬಾಕಿ',
    billTabPendingBags: 'ಬಾಕಿ ಚೀಲಗಳು',
    billCollectDueBtn: 'ಬಾಕಿ ವಸೂಲಿ',
    billCollectAmountLabel: 'ಈಗ ಪಡೆದ ಮೊತ್ತ (₹)',
    billConfirmCollectBtn: 'ಪಾವತಿ ಉಳಿಸಿ',
    billDueCollectedToast: '{amount} ಪಡೆಯಲಾಗಿದೆ · ಉಳಿದ ಬಾಕಿ {due}.',
    billDueClearedToast: '{amount} ಪಡೆಯಲಾಗಿದೆ · ಬಿಲ್ ಪೂರ್ಣ ಪಾವತಿಯಾಗಿದೆ.',
    billUdhaarSavedToast: '{due} ಬಾಕಿಯೊಂದಿಗೆ ಬಿಲ್ ಉಳಿಸಲಾಗಿದೆ. ಮುಂದಿನ ಗ್ರಾಹಕರಿಗೆ ಸಿದ್ಧ.',
    billNoPendingDues: 'ಪ್ರಸ್ತುತ ಯಾವುದೇ ಉಧಾರ್ ಬಾಕಿ ಇಲ್ಲ.',
    billNoPendingBags: 'ವಾಪಸ್ ಬರಬೇಕಾದ ಗೋಣಿ ಚೀಲ ಅಥವಾ ಕ್ರೇಟ್‌ಗಳಿಲ್ಲ.',
    freshStockBtn: 'ಇಂದಿನ ತಾಜಾ ದಾಸ್ತಾನು ಹಂಚಿ',
    freshStockTitle: 'ಇಂದಿನ ತಾಜಾ ಪ್ರೀ-ಆರ್ಡರ್ ದಾಸ್ತಾನು',
    freshStockSubtitle: 'ಇಂದು ಕೊಯ್ದ ತಾಜಾ ಉತ್ಪನ್ನಗಳ ದರ ಸೇರಿಸಿ, ತ್ವರಿತ ಬುಕಿಂಗ್‌ಗಾಗಿ WhatsApp ನಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳಿ.',
    freshStockAddRowBtn: 'ಉತ್ಪನ್ನ ಸೇರಿಸಿ',
    freshStockItemPlaceholder: 'ಉತ್ಪನ್ನ (ಉದಾ. ತಾಜಾ ಟೊಮ್ಯಾಟೊ)',
    freshStockRatePlaceholder: 'ದರ ₹',
    freshStockUnitKg: 'ಕೆಜಿ',
    freshStockUnitBox: 'ಬಾಕ್ಸ್',
    freshStockUnitCrate: 'ಕ್ರೇಟ್',
    freshStockUnitBundle: 'ಕಟ್ಟು',
    freshStockNoteLabel: 'ಪಿಕಪ್ / ವಿತರಣೆ ಸೂಚನೆ (ಐಚ್ಛಿಕ)',
    freshStockNotePlaceholder: 'ಉದಾ. ಬೆಳಿಗ್ಗೆ 6:30 ರಿಂದ ಹೊಲದಲ್ಲಿ ಲಭ್ಯ',
    freshStockShareBtn: 'WhatsApp / ಹಂಚಿಕೊಳ್ಳಿ',
    freshStockCopyBtn: 'ನಕಲಿಸಿ',
    freshStockCopiedToast: 'ತಾಜಾ ದಾಸ್ತಾನು ಸಂದೇಶವನ್ನು ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ನಕಲಿಸಲಾಗಿದೆ.',
    freshStockEmptyError: 'ಹಂಚಿಕೊಳ್ಳುವ ಮೊದಲು ಕನಿಷ್ಠ ಒಂದು ತಾಜಾ ಉತ್ಪನ್ನವನ್ನು ಸೇರಿಸಿ.',
    freshStockMsgHeader: 'ಇಂದಿನ ತಾಜಾ ಕೊಯ್ಲು - ನೇರ ಹೊಲದಿಂದ',
    freshStockMsgLocation: 'ಸ್ಥಳ',
    freshStockMsgFooter: 'ದಾಸ್ತಾನು ಮುಗಿಯುವ ಮೊದಲು ಆರ್ಡರ್ ಕಾಯ್ದಿರಿಸಲು ಉತ್ತರಿಸಿ ಅಥವಾ ಕರೆ ಮಾಡಿ.',

    shopStallNameLabel: 'ಅಂಗಡಿ / ಸ್ಟಾಲ್ ಹೆಸರು',
    shopStallNamePlaceholder: 'ಉದಾ. ಶ್ರೀ ಬಸವೇಶ್ವರ ತಾಜಾ ತರಕಾರಿ ಅಂಗಡಿ',
    shopOwnerNameLabel: 'ಮಾಲೀಕರ ಹೆಸರು',
    shopOwnerNamePlaceholder: 'ಉದಾ. ರಮೇಶ್ ಪಾಟೀಲ್',
    shopPhoneOptionalLabel: 'ಅಂಗಡಿ ಫೋನ್ ಸಂಖ್ಯೆ (ಐಚ್ಛಿಕ)',
    shopPhonePlaceholder: 'ಉದಾ. 9876543210',
    billShopHeaderLabel: 'ಅಂಗಡಿ / ಸ್ಟಾಲ್',
    billOwnerLabel: 'ಮಾಲೀಕರು',
    billPhoneLabel: 'ಫೋನ್',

    billSharePdfWhatsappBtn: 'ಬಿಲ್ ಹಂಚಿ (WhatsApp / PDF)',
    billGeneratingPdf: 'ಬಿಲ್ PDF ತಯಾರಿಸಲಾಗುತ್ತಿದೆ…',
    billSharePdfDialogTitle: 'ಗ್ರಾಹಕ ಬಿಲ್ PDF ಹಂಚಿಕೊಳ್ಳಿ',
    billCustomerWhatsappLabel: 'ಗ್ರಾಹಕರ WhatsApp ಸಂಖ್ಯೆ (ಐಚ್ಛಿಕ)',
    billCustomerWhatsappPlaceholder: '10 ಅಂಕಿಯ WhatsApp ಸಂಖ್ಯೆ (ಐಚ್ಛಿಕ)',
    billSendWhatsappDirectBtn: 'WhatsApp',
    billWhatsappShareSuccess: 'ಬಿಲ್ PDF ಹಂಚಲು ಸಿದ್ಧವಾಗಿದೆ.',
    billWhatsappOpenFailed: 'ಈ ಸಾಧನದಲ್ಲಿ WhatsApp ತೆರೆಯಲಾಗಲಿಲ್ಲ.',
    billWhatsappLinkLabel: 'PDF ಬಿಲ್ ನೋಡಿ / ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ',
    freshStockSharePdfBtn: 'ದಾಸ್ತಾನು PDF ಹಂಚಿ (WhatsApp)',
    freshStockGeneratingPdf: 'ದಾಸ್ತಾನು PDF ತಯಾರಿಸಲಾಗುತ್ತಿದೆ…',
    freshStockPdfDialogTitle: 'ಇಂದಿನ ತಾಜಾ ದಾಸ್ತಾನು PDF ಹಂಚಿಕೊಳ್ಳಿ',
    freshStockPdfReadyToast: 'ತಾಜಾ ದಾಸ್ತಾನು PDF ಹಂಚಲು ಸಿದ್ಧವಾಗಿದೆ.',
    freshStockItemCol: 'ತಾಜಾ ಉತ್ಪನ್ನ',
    freshStockRateCol: 'ದರ / ಘಟಕ',
    freshStockRateOnRequest: 'ದರಕ್ಕಾಗಿ ಕೇಳಿ',
    rateBookBtn: 'ದರ ಪುಸ್ತಕ',
    rateBookTitle: 'ಉಳಿಸಿದ ದರ ಪುಸ್ತಕ',
    rateBookSubtitle: 'ನಿಮ್ಮ ದಿನನಿತ್ಯದ ವಸ್ತುಗಳನ್ನು ಚಿಲ್ಲರೆ ಮತ್ತು ಸಗಟು ದರಗಳೊಂದಿಗೆ ಒಮ್ಮೆ ಉಳಿಸಿ. ತ್ವರಿತ ಬಿಲ್‌ನಲ್ಲಿ ಟ್ಯಾಪ್ ಮಾಡಿದರೆ ದರ ತಾನಾಗಿ ತುಂಬುತ್ತದೆ.',
    rateBookItemNameLabel: 'ವಸ್ತುವಿನ ಹೆಸರು',
    rateBookItemNamePlaceholder: 'ಉದಾ: ಟೊಮೇಟೊ',
    rateBookUnitLabel: 'ಘಟಕ',
    rateBookUnitKg: '/ಕೆಜಿ',
    rateBookUnitBox: '/ಬಾಕ್ಸ್',
    rateBookUnitCrate: '/ಕ್ರೇಟ್',
    rateBookUnitBundle: '/ಕಟ್ಟು',
    rateBookUnitPcs: '/ಪೀಸ್',
    rateBookRetailRateLabel: 'ಚಿಲ್ಲರೆ ದರ (₹)',
    rateBookWholesaleRateLabel: 'ಸಗಟು ದರ (₹)',
    rateBookAddBtn: 'ದರ ಪುಸ್ತಕಕ್ಕೆ ಉಳಿಸಿ',
    rateBookUpdateBtn: 'ವಸ್ತು ನವೀಕರಿಸಿ',
    rateBookCancelEditBtn: 'ತಿದ್ದುಪಡಿ ರದ್ದು',
    rateBookEditingLabel: 'ಉಳಿಸಿದ ವಸ್ತು ತಿದ್ದಲಾಗುತ್ತಿದೆ',
    rateBookSavedItemsHeading: 'ಉಳಿಸಿದ ವಸ್ತುಗಳು',
    rateBookEmpty: 'ಇನ್ನೂ ಯಾವುದೇ ವಸ್ತು ಉಳಿಸಿಲ್ಲ. ಮೇಲೆ ಮೊದಲ ವಸ್ತು ಸೇರಿಸಿ.',
    rateBookNameRequired: 'ದಯವಿಟ್ಟು ವಸ್ತುವಿನ ಹೆಸರು ನಮೂದಿಸಿ.',
    rateBookRateRequired: 'ಕನಿಷ್ಠ ಚಿಲ್ಲರೆ ಅಥವಾ ಸಗಟು ದರ ನಮೂದಿಸಿ.',
    rateBookSavedToast: 'ದರ ಪುಸ್ತಕಕ್ಕೆ ಉಳಿಸಲಾಗಿದೆ.',
    rateBookDeletedToast: 'ದರ ಪುಸ್ತಕದಿಂದ ವಸ್ತು ತೆಗೆದುಹಾಕಲಾಗಿದೆ.',
    rateBookDeleteConfirm: 'ಈ ವಸ್ತು ಅಳಿಸಬೇಕೆ?',
    rateBookChipsHeading: 'ದರ ಪುಸ್ತಕದಿಂದ',
    rateBookManageBtn: 'ನಿರ್ವಹಿಸಿ',
    rateBookQtyLabel: 'ಪ್ರಮಾಣ',
    rateBookNoDb: 'ದರ ಪುಸ್ತಕಕ್ಕೆ ಸ್ಥಳೀಯ ಸಂಗ್ರಹಣೆ ಬೇಕು. ದಯವಿಟ್ಟು ಆ್ಯಪ್ ಮರುತೆರೆಯಿರಿ.',
    pricingTierLabel: 'ದರ ವಿಧ',
    pricingTierRetail: 'ಚಿಲ್ಲರೆ',
    pricingTierWholesale: 'ಸಗಟು',
    billPaymentMethodLabel: 'ಪಾವತಿ ವಿಧಾನ',
    billPaymentMethodCash: 'ನಗದು',
    billPaymentMethodUpi: 'UPI',
    gallaBtn: 'ಇಂದಿನ ಗಲ್ಲಾ / ಮುಕ್ತಾಯ',
    gallaTitle: 'ಗಲ್ಲಾ ಮುಕ್ತಾಯ ಸಾರಾಂಶ',
    gallaSubtitle: 'ನಿಮ್ಮ ತ್ವರಿತ ಬಿಲ್‌ಗಳಿಂದ ದಿನದ ಕೊನೆಯ ನಗದು ಪೆಟ್ಟಿಗೆ ಲೆಕ್ಕ.',
    gallaToday: 'ಇಂದು',
    gallaYesterday: 'ನಿನ್ನೆ',
    gallaPrevDay: 'ಹಿಂದಿನ ದಿನ',
    gallaNextDay: 'ಮುಂದಿನ ದಿನ',
    gallaExpectedCash: 'ಪೆಟ್ಟಿಗೆಯಲ್ಲಿ ಇರಬೇಕಾದ ನಗದು',
    gallaExpectedCashFormula: 'ಸಂಗ್ರಹಿಸಿದ ನಗದು + ನಗದು ಠೇವಣಿ - ಹಿಂತಿರುಗಿಸಿದ ಠೇವಣಿ',
    gallaCashCollected: 'ಸಂಗ್ರಹಿಸಿದ ನಗದು',
    gallaUpiCollected: 'UPI ಮೂಲಕ ಸಂಗ್ರಹ',
    gallaTotalSales: 'ಒಟ್ಟು ಉತ್ಪನ್ನ ಮಾರಾಟ',
    gallaDiscounts: 'ನೀಡಿದ ಕ್ಲಿಯರೆನ್ಸ್ ರಿಯಾಯಿತಿ',
    gallaNetSales: 'ರಿಯಾಯಿತಿ ನಂತರ ನಿವ್ವಳ ಮಾರಾಟ',
    gallaNewUdhaar: 'ಹೊಸ ಉದ್ರಿ ನೀಡಿದ್ದು',
    gallaDepositsHeld: 'ಚೀಲ / ಕ್ರೇಟ್ ಠೇವಣಿ ಹಿಡಿದಿದ್ದು',
    gallaDepositsRefunded: 'ಹಿಂತಿರುಗಿಸಿದ ಠೇವಣಿ',
    gallaContainersLine: '{out} ಹೊರಗೆ · {returned} ಹಿಂತಿರುಗಿದೆ',
    gallaBillsCount: 'ಬಿಲ್‌ಗಳು',
    gallaBillsCountLine: '{count} ಬಿಲ್‌ಗಳು',
    gallaRetailBills: 'ಚಿಲ್ಲರೆ ಬಿಲ್‌ಗಳು',
    gallaWholesaleBills: 'ಸಗಟು ಬಿಲ್‌ಗಳು',
    gallaTierBreakdown: 'ಚಿಲ್ಲರೆ vs ಸಗಟು',
    gallaPaymentsSection: 'ಸಂಗ್ರಹಗಳು',
    gallaSalesSection: 'ಮಾರಾಟ ಮತ್ತು ಉದ್ರಿ',
    gallaDepositsSection: 'ಗೋಣಿ ಚೀಲ / ಕ್ರೇಟ್ ಠೇವಣಿ',
    gallaNoBills: 'ಈ ದಿನಾಂಕದಲ್ಲಿ ಯಾವುದೇ ಬಿಲ್ ಇಲ್ಲ.',
    gallaExportBtn: 'ಮುಕ್ತಾಯ PDF ರಫ್ತು / ಹಂಚಿಕೊಳ್ಳಿ',
    gallaGeneratingPdf: 'ಮುಕ್ತಾಯ PDF ಸಿದ್ಧವಾಗುತ್ತಿದೆ…',
    gallaPdfDialogTitle: 'ಗಲ್ಲಾ ಮುಕ್ತಾಯ PDF ಹಂಚಿಕೊಳ್ಳಿ',
    gallaPdfReadyToast: 'ಮುಕ್ತಾಯ PDF ಹಂಚಿಕೊಳ್ಳಲು ಸಿದ್ಧ.',
    gallaDateLabel: 'ದಿನಾಂಕ',
    gallaNoDb: 'ಗಲ್ಲಾ ಸಾರಾಂಶಕ್ಕೆ ಸ್ಥಳೀಯ ಸಂಗ್ರಹಣೆ ಬೇಕು. ದಯವಿಟ್ಟು ಆ್ಯಪ್ ಮರುತೆರೆಯಿರಿ.',
    khataBtn: 'ಗ್ರಾಹಕರ ಖಾತಾ',
    khataTitle: 'ಗ್ರಾಹಕರ ಖಾತಾ',
    khataSubtitle: 'ಒಟ್ಟು ಉದ್ರಿ ಲೆಡ್ಜರ್, ಒಟ್ಟಾರೆ ಪಾವತಿ ಮತ್ತು 1-ಟ್ಯಾಪ್ WhatsApp ನೆನಪಿಸುವಿಕೆ.',
    khataTotalMarketUdhaar: 'ಒಟ್ಟು ಮಾರುಕಟ್ಟೆ ಉದ್ರಿ ಬಾಕಿ',
    khataCustomersWithDue: 'ಬಾಕಿ ಇರುವ ಗ್ರಾಹಕರು',
    khataSearchPlaceholder: 'ಗ್ರಾಹಕರ ಹೆಸರು ಅಥವಾ ಫೋನ್ ಹುಡುಕಿ…',
    khataFilterAll: 'ಎಲ್ಲಾ ಗ್ರಾಹಕರು',
    khataFilterPendingDue: 'ಬಾಕಿ ಇರುವವರು',
    khataFilterPendingBags: 'ಬಾಕಿ ಚೀಲಗಳು',
    khataNoCustomers: 'ಇನ್ನೂ ಯಾವುದೇ ಗ್ರಾಹಕರ ಖಾತಾ ಇಲ್ಲ. ಗ್ರಾಹಕರ ಹೆಸರು ಅಥವಾ ಫೋನ್‌ನೊಂದಿಗೆ ತ್ವರಿತ ಬಿಲ್ ಉಳಿಸಿ.',
    khataNoMatchingCustomers: 'ನಿಮ್ಮ ಹುಡುಕಾಟಕ್ಕೆ ಯಾವುದೇ ಗ್ರಾಹಕರು ಸಿಗಲಿಲ್ಲ.',
    khataNoDb: 'ಗ್ರಾಹಕರ ಖಾತಾಕ್ಕೆ ಸ್ಥಳೀಯ ಸಂಗ್ರಹಣೆ ಬೇಕು. ದಯವಿಟ್ಟು ಆ್ಯಪ್ ಮರುತೆರೆಯಿರಿ.',
    khataSettledBadge: 'ಚುಕ್ತಾ',
    khataDueBadge: 'ಬಾಕಿ',
    khataBagsBadge: '{count} ಚೀಲ ಹೊರಗೆ',
    khataBackToList: 'ಎಲ್ಲಾ ಗ್ರಾಹಕರು',
    khataRunningBalanceDue: 'ಒಟ್ಟು ಬಾಕಿ ಮೊತ್ತ',
    khataPendingBagsTitle: 'ಬಾಕಿ ಚೀಲ / ಕ್ರೇಟ್',
    khataDepositHeldShort: 'ಠೇವಣಿ ಹಿಡಿದಿದ್ದು',
    khataTotalBilledLabel: 'ಒಟ್ಟು ಬಿಲ್',
    khataTotalPaidLabel: 'ಒಟ್ಟು ಪಾವತಿ',
    khataRecordPaymentBtn: 'ಒಟ್ಟಾರೆ ಪಾವತಿ ದಾಖಲಿಸಿ',
    khataRecordPaymentTitle: 'ಒಟ್ಟಾರೆ ಪಾವತಿ (ಹಳೆಯ ಬಿಲ್‌ಗಳಿಂದ ಮೊದಲು)',
    khataEnterAmountLabel: 'ಪಡೆದ ಮೊತ್ತ (₹)',
    khataFullDueBtn: 'ಪೂರ್ಣ ಬಾಕಿ',
    khataApplyPaymentBtn: 'ಪಾವತಿ ಅನ್ವಯಿಸಿ',
    khataInvalidAmountError: 'ದಯವಿಟ್ಟು 0 ಗಿಂತ ಹೆಚ್ಚಿನ ಸರಿಯಾದ ಮೊತ್ತ ನಮೂದಿಸಿ.',
    khataPaymentAppliedToast: '{count} ಬಿಲ್‌ಗಳಿಗೆ {amount} ಅನ್ವಯಿಸಲಾಗಿದೆ. ಉಳಿದ ಬಾಕಿ: {due}.',
    khataAccountClearedToast: '{amount} ಅನ್ವಯಿಸಲಾಗಿದೆ. ಗ್ರಾಹಕರ ಖಾತಾ ಸಂಪೂರ್ಣ ಚುಕ್ತಾ ಆಗಿದೆ!',
    khataSendWhatsappBtn: 'WhatsApp ನೆನಪಿಸುವಿಕೆ ಕಳುಹಿಸಿ',
    khataWhatsappPhonePlaceholder: 'ಗ್ರಾಹಕರ WhatsApp ಸಂಖ್ಯೆ (ಐಚ್ಛಿಕ)',
    khataExportPdfBtn: 'ಖಾತಾ ವಿವರ PDF ರಫ್ತು',
    khataGeneratingPdf: 'ಖಾತಾ ವಿವರ PDF ತಯಾರಾಗುತ್ತಿದೆ…',
    khataPdfDialogTitle: 'ಗ್ರಾಹಕರ ಖಾತಾ ವಿವರ PDF ಹಂಚಿಕೊಳ್ಳಿ',
    khataPdfReadyToast: 'ಗ್ರಾಹಕರ ಖಾತಾ PDF ಹಂಚಲು ಸಿದ್ಧವಾಗಿದೆ.',
    khataStatementTitle: 'ಗ್ರಾಹಕರ ಖಾತಾ ವಿವರ',
    khataBillHistoryHeading: 'ಬಿಲ್ ಇತಿಹಾಸ',
    khataColBill: 'ಬಿಲ್ ಸಂಖ್ಯೆ',
    khataColDate: 'ದಿನಾಂಕ',
    khataColItems: 'ವಸ್ತುಗಳು',
    khataColTotal: 'ಒಟ್ಟು',
    khataColPaid: 'ಪಾವತಿ',
    khataColBalance: 'ಬಾಕಿ',
    khataTotalDueLabel: 'ಒಟ್ಟು ಬಾಕಿ ಮೊತ್ತ',
    khataUpiPayLabel: 'UPI ಐಡಿ ಮೂಲಕ ಪಾವತಿಸಿ',
    khataWaGreeting: 'ನಮಸ್ಕಾರ {customer},',
    khataWaBodyLine: '{shop} ಕಡೆಯಿಂದ ಬಾಕಿ ಪಾವತಿಯ ನೆನಪಿಸುವಿಕೆ.',
    khataWaPendingBalanceLine: 'ಬಾಕಿ ಉದ್ರಿ ಮೊತ್ತ: {amount}',
    khataWaPendingBagsLine: 'ಬಾಕಿ ಗೋಣಿ ಚೀಲ / ಕ್ರೇಟ್: {count} (ಠೇವಣಿ: {deposit})',
    khataWaPayUpiLine: 'ನೇರವಾಗಿ UPI ಮೂಲಕ ಪಾವತಿಸಿ: {upi}',
    khataWaClosingLine: 'ನಿಮ್ಮ ಸಹಕಾರಕ್ಕೆ ಧನ್ಯವಾದಗಳು.',

    ownerLockCardTitle: 'ಮಾಲೀಕರ ಭದ್ರತೆ ಮತ್ತು ಲಾಕ್',
    ownerLockCardSubtitle: 'ಗಲ್ಲಾ ನಗದು ವಿವರ, ಗ್ರಾಹಕರ ಖಾತಾ ಮತ್ತು Google Drive ಬ್ಯಾಕಪ್ ಅನ್ನು 4-ಅಂಕಿಯ PIN ಅಥವಾ ಫಿಂಗರ್‌ಪ್ರಿಂಟ್‌ನಿಂದ ರಕ್ಷಿಸಿ.',
    ownerLockStatusActive: 'ರಕ್ಷಿತ',
    ownerLockStatusOff: 'ಆಫ್',
    ownerLockEnableLabel: 'ಮಾಲೀಕರ ಲಾಕ್ ಸಕ್ರಿಯಗೊಳಿಸಿ',
    ownerLockEnableSubtitle: 'ಮುಖ್ಯ ಹಣಕಾಸು ಪುಟಗಳನ್ನು ತೆರೆಯುವ ಮೊದಲು ಮಾಲೀಕರ PIN ಅಥವಾ ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ ಕೇಳುತ್ತದೆ.',
    ownerLockBiometricLabel: 'ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ / Face ID ಮೂಲಕ ಅನ್‌ಲಾಕ್',
    ownerLockBiometricSubtitle: 'ವೇಗವಾಗಿ ಅನ್‌ಲಾಕ್ ಮಾಡಲು ನಿಮ್ಮ ಫೋನಿನ ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ ಸೆನ್ಸರ್ ಬಳಸಿ.',
    ownerLockChangePinBtn: '4-ಅಂಕಿಯ PIN ಬದಲಿಸಿ',
    ownerLockLockNowBtn: 'ಈಗ ಲಾಕ್ ಮಾಡಿ',
    ownerLockLockedNowMsg: 'ಮಾಲೀಕರ ಸೆಷನ್ ಲಾಕ್ ಆಗಿದೆ. ಈಗ PIN ಅಥವಾ ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ ಅಗತ್ಯವಿದೆ.',
    ownerLockEnabledMsg: 'ಮಾಲೀಕರ ಲಾಕ್ ಸಕ್ರಿಯಗೊಂಡಿದೆ. ಹಣಕಾಸು ವಿವರಗಳು ಈಗ ಸುರಕ್ಷಿತವಾಗಿವೆ.',
    ownerLockDisabledMsg: 'ಮಾಲೀಕರ ಲಾಕ್ ಆಫ್ ಮಾಡಲಾಗಿದೆ.',
    ownerLockPinUpdatedMsg: '4-ಅಂಕಿಯ ಮಾಲೀಕರ PIN ನವೀಕರಿಸಲಾಗಿದೆ.',
    ownerLockProtectedHint: 'ಅಂಗಡಿ ಸಹಾಯಕರಿಗೆ ಬಿಲ್ ಮಾಡಲು ತ್ವರಿತ ಬಿಲ್ POS ತೆರೆದಿರುತ್ತದೆ. ಇಂದಿನ ಗಲ್ಲಾ, ಗ್ರಾಹಕರ ಖಾತಾ ಮತ್ತು Google Drive ಬ್ಯಾಕಪ್ ಲಾಕ್ ಆಗಿರುತ್ತವೆ ಮತ್ತು 5 ನಿಮಿಷಗಳ ನಂತರ ಮತ್ತೆ ಲಾಕ್ ಆಗುತ್ತವೆ.',
    ownerLockSetupTitle: '4-ಅಂಕಿಯ ಮಾಲೀಕರ PIN ಹೊಂದಿಸಿ',
    ownerLockChangeTitle: '4-ಅಂಕಿಯ ಮಾಲೀಕರ PIN ಬದಲಿಸಿ',
    ownerLockEnterNewPin: 'ಮಾಲೀಕರ ವಿಭಾಗಕ್ಕಾಗಿ ಹೊಸ 4-ಅಂಕಿಯ PIN ನಮೂದಿಸಿ.',
    ownerLockConfirmNewPin: 'ದೃಢೀಕರಿಸಲು ಅದೇ 4-ಅಂಕಿಯ PIN ಅನ್ನು ಮತ್ತೊಮ್ಮೆ ನಮೂದಿಸಿ.',
    ownerLockPinMismatch: 'PIN ಹೊಂದಾಣಿಕೆಯಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಅದೇ 4 ಅಂಕಿಗಳನ್ನು ನಮೂದಿಸಿ.',
    ownerLockPinInvalid: 'ದಯವಿಟ್ಟು ಸರಿಯಾದ 4-ಅಂಕಿಯ PIN ನಮೂದಿಸಿ.',
    ownerLockUnlockTitle: 'ಮಾಲೀಕರ ದೃಢೀಕರಣ ಅಗತ್ಯವಿದೆ',
    ownerLockUnlockSubtitle: 'ಮುಂದುವರಿಯಲು 4-ಅಂಕಿಯ ಮಾಲೀಕರ PIN ನಮೂದಿಸಿ ಅಥವಾ ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ ಬಳಸಿ.',
    ownerLockUnlockGallaSubtitle: 'ಇಂದಿನ ಗಲ್ಲಾ ತೆರೆಯಲು ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ ಅಥವಾ 4-ಅಂಕಿಯ PIN ದೃಢೀಕರಿಸಿ.',
    ownerLockUnlockKhataSubtitle: 'ಗ್ರಾಹಕರ ಖಾತಾ ತೆರೆಯಲು ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ ಅಥವಾ 4-ಅಂಕಿಯ PIN ದೃಢೀಕರಿಸಿ.',
    ownerLockUnlockDriveSubtitle: 'Google Drive ಬ್ಯಾಕಪ್ ನಿರ್ವಹಿಸಲು ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ ಅಥವಾ 4-ಅಂಕಿಯ PIN ದೃಢೀಕರಿಸಿ.',
    ownerLockDisablePrompt: 'ಮಾಲೀಕರ ಲಾಕ್ ಆಫ್ ಮಾಡುವ ಮೊದಲು ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ ಅಥವಾ 4-ಅಂಕಿಯ PIN ದೃಢೀಕರಿಸಿ.',
    ownerLockVerifyChangePinPrompt: 'ಹೊಸ PIN ಹೊಂದಿಸುವ ಮೊದಲು ಪ್ರಸ್ತುತ PIN ಅಥವಾ ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ ದೃಢೀಕರಿಸಿ.',
    ownerLockWrongPin: 'ತಪ್ಪಾದ PIN. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    ownerLockUseFingerprintBtn: 'ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ ಬಳಸಿ',
    ownerLockBiometricPrompt: 'ಮಾಲೀಕರ ವಿಭಾಗ ಅನ್‌ಲಾಕ್ ಮಾಡಿ',
    ownerLockBiometricFallback: '4-ಅಂಕಿಯ PIN ಬಳಸಿ',
    ownerLockBiometricFailed: 'ಬಯೋಮೆಟ್ರಿಕ್ ದೃಢೀಕರಣ ಯಶಸ್ವಿಯಾಗಲಿಲ್ಲ. ಕೆಳಗೆ 4-ಅಂಕಿಯ PIN ನಮೂದಿಸಿ.',
    ownerLockStepBack: 'ಬೇರೆ PIN ನಮೂದಿಸಿ',
    accountHubTitle: 'ಖಾತೆ ಮತ್ತು ಮಾಲೀಕರ ಭದ್ರತೆ',
    accountHubSubtitle: 'ಕ್ಲೌಡ್ ಸಿಂಕ್, ಮಾಲೀಕರ ಲಾಕ್, ಪಾವತಿ ಸ್ಕ್ಯಾನರ್ ಮತ್ತು Google Drive',
    accountHeaderBtnLabel: 'ಖಾತೆ ಮತ್ತು ಮಾಲೀಕರ ಭದ್ರತೆ ತೆರೆಯಿರಿ',
    ownerLockUnlockAccountSubtitle: 'ಖಾತೆ ಮತ್ತು ಭದ್ರತೆ ತೆರೆಯಲು ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ ಅಥವಾ 4-ಅಂಕಿಯ PIN ದೃಢೀಕರಿಸಿ.',

    rateBookCostPriceLabel: 'ಖರೀದಿ / ವೆಚ್ಚ ದರ (₹)',
    rateBookCostPricePlaceholder: 'ಐಚ್ಛಿಕ (ಉದಾ. 38)',
    rateBookOwnerOnlyBadge: 'ಮಾಲೀಕರಿಗೆ ಮಾತ್ರ (ಬಿಲ್‌ನಲ್ಲಿ ಕಾಣುವುದಿಲ್ಲ)',
    rateBookMarginPreview: 'ಲಾಭಾಂಶ: {amount}{unit} ({pct}%)',
    rateBookCostShort: 'ಖರೀದಿ',
    billBelowCostWarning: 'ಖರೀದಿ ದರಕ್ಕಿಂತ ಕಡಿಮೆ ಇದೆ',
    gallaProfitSection: 'ಲಾಭ ಮತ್ತು ಮಾರ್ಜಿನ್ ಸಾರಾಂಶ',
    gallaOwnerOnlyTag: 'ಮಾಲೀಕರಿಗೆ ಮಾತ್ರ',
    gallaProfitRevenueLabel: 'ಒಟ್ಟು ಮಾರಾಟ (ಆದಾಯ)',
    gallaProfitCogsLabel: 'ದಾಖಲಿಸಿದ ಖರೀದಿ ವೆಚ್ಚ (COGS)',
    gallaEstimatedNetProfit: 'ಅಂದಾಜು ನಿವ್ವಳ ಲಾಭ',
    gallaAverageMargin: 'ಸರಾಸರಿ ಲಾಭಾಂಶ',
    gallaTopProfitableItem: 'ಇಂದಿನ ಹೆಚ್ಚು ಲಾಭದ ವಸ್ತು',
    gallaProfitEmptyHint: 'ದೈನಂದಿನ ನಿವ್ವಳ ಲಾಭವನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಲೆಕ್ಕಹಾಕಲು ನಿಮ್ಮ ದರ ಪಟ್ಟಿಯಲ್ಲಿ ಐಚ್ಛಿಕ ಖರೀದಿ/ವೆಚ್ಚ ದರಗಳನ್ನು ಸೇರಿಸಿ.',

    clearanceBtn: 'ಸಂಜೆಯ ತಾಜಾ ರಿಯಾಯಿತಿ',
    clearanceTitle: 'ಸಂಜೆಯ ತಾಜಾ ರಿಯಾಯಿತಿ (ಕ್ಲಿಯರೆನ್ಸ್)',
    clearanceSubtitle: 'ಉಳಿದ ತಾಜಾ ತರಕಾರಿ ಬೇಗ ಮಾರಲು ಸಂಜೆ 6 ಗಂಟೆಯ ಡೀಲ್ ಕಾರ್ಡ್ ಮತ್ತು WhatsApp ಸ್ಟೇಟಸ್ ರಚಿಸಿ.',
    clearanceBannerBadge: 'ಸಂಜೆಯ ತಾಜಾ ರಿಯಾಯಿತಿ ಆಫರ್',
    clearanceDiscountPresetLabel: 'ತ್ವರಿತ ರಿಯಾಯಿತಿ ಆಯ್ಕೆ',
    clearancePreset10: '10% ರಿಯಾಯಿತಿ',
    clearancePreset20: '20% ರಿಯಾಯಿತಿ',
    clearancePreset30: '30% ರಿಯಾಯಿತಿ',
    clearancePresetCustomPct: 'ಸ್ವಂತ %',
    clearancePresetDirectPrice: 'ನೇರ ದರ ₹',
    clearanceCustomPctInputLabel: 'ಸ್ವಂತ ರಿಯಾಯಿತಿ (%)',
    clearanceFromRateBook: 'ದರ ಪಟ್ಟಿಯಿಂದ ಆಯ್ಕೆಮಾಡಿ',
    clearanceRegularPriceLabel: 'ಸಾಮಾನ್ಯ ದರ (₹)',
    clearanceDealPriceLabel: 'ರಿಯಾಯಿತಿ ದರ (₹)',
    clearanceAvailQtyPlaceholder: 'ಲಭ್ಯ ಪ್ರಮಾಣ (ಉದಾ. 15 ಕೆ.ಜಿ)',
    clearanceAddCustomItemBtn: 'ಇತರೆ ವಸ್ತು ಸೇರಿಸಿ',
    clearanceValidUntilLabel: 'ಆಫರ್ ಮಾನ್ಯತೆ ಅವಧಿ',
    clearanceValid9Pm: 'ಇಂದು ರಾತ್ರಿ 9:00 ರವರೆಗೆ',
    clearanceValid8Pm: 'ಇಂದು ರಾತ್ರಿ 8:00 ರವರೆಗೆ',
    clearanceValidWhileStockLasts: 'ಸ್ಟಾಕ್ ಇರುವವರೆಗೆ ಮಾತ್ರ',
    clearanceValidCustom: 'ಸ್ವಂತ ಸಮಯ',
    clearanceValidCustomPlaceholder: 'ಉದಾ. ಇಂದು ರಾತ್ರಿ 10:00 ರವರೆಗೆ',
    clearanceValidPrefix: 'ಮಾನ್ಯತೆ:',
    clearanceNoteLabel: 'ಅಂಗಡಿ / ಪಿಕಪ್ ಸೂಚನೆ (ಐಚ್ಛಿಕ)',
    clearanceNotePlaceholder: 'ಉದಾ. ತಾಜಾ ಸರಕು ಲಭ್ಯವಿದೆ, ಬರುವ ಮೊದಲು ಕರೆ ಮಾಡಿ',
    clearancePreviewHeading: 'WhatsApp ಸ್ಟೇಟಸ್ ಪೂರ್ವವೀಕ್ಷಣೆ',
    clearanceSharePdfBtn: 'ಡೀಲ್ ಕಾರ್ಡ್ ಹಂಚಿಕೊಳ್ಳಿ (PDF / WhatsApp)',
    clearanceCopyStatusBtn: 'WhatsApp ಸ್ಟೇಟಸ್ ಪಠ್ಯ ನಕಲಿಸಿ',
    clearancePdfDialogTitle: 'ಸಂಜೆಯ ತಾಜಾ ರಿಯಾಯಿತಿ ಡೀಲ್ ಕಾರ್ಡ್ ಹಂಚಿಕೊಳ್ಳಿ',
    clearancePdfReadyToast: 'ರಿಯಾಯಿತಿ ಡೀಲ್ ಕಾರ್ಡ್ PDF ಹಂಚಲು ಸಿದ್ಧವಾಗಿದೆ.',
    clearanceCopiedToast: 'WhatsApp ಸ್ಟೇಟಸ್ ಪಠ್ಯ ನಕಲಿಸಲಾಗಿದೆ!',
    clearanceEmptyError: 'ಮೊದಲು ಕನಿಷ್ಠ ಒಂದು ವಸ್ತು ಮತ್ತು ರಿಯಾಯಿತಿ ದರ ನಮೂದಿಸಿ.',
    clearanceOrigRateCol: 'ಸಾಮಾನ್ಯ ದರ',
    clearanceDealRateCol: 'ಆಫರ್ ದರ',
    clearanceDiscountCol: 'ರಿಯಾಯಿತಿ',
    clearanceAvailQtyCol: 'ಲಭ್ಯ ಪ್ರಮಾಣ',
    clearanceWasLabel: 'ಮೊದಲು',
    clearanceOffWord: 'ರಿಯಾಯಿತಿ',
    clearanceQtyShort: 'ಪ್ರಮಾಣ',

    walletBalanceLabel: 'ವಾಲೆಟ್ ಬ್ಯಾಲೆನ್ಸ್',
    walletApplyBtn: 'ವಾಲೆಟ್ ಬಳಸಿ ({amount})',
    walletAppliedBtn: 'ವಾಲೆಟ್ ಬಳಸಲಾಗಿದೆ',
    walletUsedLabel: 'ವಾಲೆಟ್ ಬಳಕೆ',
    walletCreditedLabel: 'ವಾಲೆಟ್‌ಗೆ ಜಮೆ (ಚಿಲ್ಲರೆ)',
    walletUpdatedBalanceLabel: 'ಹೊಸ ವಾಲೆಟ್ ಬ್ಯಾಲೆನ್ಸ್',
    walletReceiptHeading: 'ಗ್ರಾಹಕರ ವಾಲೆಟ್ ವಿವರ',
    walletChillarHeading: 'ಚಿಲ್ಲರೆ ಹಣವನ್ನು ವಾಲೆಟ್‌ಗೆ ಸೇರಿಸಿ',
    walletChillarCustomBtn: 'ಇತರೆ ₹',
    walletChillarCustomPlaceholder: 'ಚಿಲ್ಲರೆ ಮೊತ್ತ ನಮೂದಿಸಿ (₹)',
    walletPhoneRequiredHint: 'ಚಿಲ್ಲರೆಯನ್ನು ವಾಲೆಟ್‌ನಲ್ಲಿ ಉಳಿಸಲು ಮೇಲೆ ಗ್ರಾಹಕರ ಫೋನ್ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ.',
    walletChillarShort: 'ವಾಲೆಟ್‌ಗೆ',
    walletNetPayableLabel: 'ನಿವ್ವಳ ಪಾವತಿ',
    walletKhataCardTitle: 'ಗ್ರಾಹಕರ ವಾಲೆಟ್ (ಜಮೆ)',
    walletKhataCreditHint: 'ಮುಂದಿನ ಬಿಲ್‌ಗೆ ಬಳಸಬಹುದಾದ ಚಿಲ್ಲರೆ / ಮುಂಗಡ ಜಮೆ — ಉದ್ರಿ ಬಾಕಿಯಿಂದ ಪ್ರತ್ಯೇಕ.',
    walletCreditBadge: 'ಜಮೆ',
    walletCreditShort: 'ವಾಲೆಟ್',
    walletRecentHistoryHeading: 'ಇತ್ತೀಚಿನ ವಾಲೆಟ್ ವಹಿವಾಟುಗಳು',
    walletTxnCreditLabel: 'ಚಿಲ್ಲರೆ / ವಾಲೆಟ್ ಜಮೆ',
    walletTxnRedeemLabel: 'ವಾಲೆಟ್ ಬಳಕೆ',

    // Phase 3 Sprint 18: Farmer Operations Pack
    saving: 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...',
    confirmDelete: 'ಅಳಿಸಲು ಒತ್ತಿ',
    date: 'ದಿನಾಂಕ',
    notesOptional: 'ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ)',
    farmOpsSectionTitle: 'ಕೃಷಿ ನಿರ್ವಹಣೆ',
    farmOpsLoadError: 'ಕೃಷಿ ನಿರ್ವಹಣಾ ವಿವರ ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.',
    farmOpsSaveError: 'ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',

    // Crop Break-Even Ledger
    cropOpBtnTitle: 'ಬೆಳೆ ಲಾಭ-ನಷ್ಟ',
    cropOpBtnSub: 'ಪ್ರತಿ ಕೆಜಿ ವೆಚ್ಚ',
    cropOpTitle: 'ಬೆಳೆ ಬ್ರೇಕ್-ಈವನ್ ಲೆಕ್ಕ',
    cropOpSubtitle: 'ಬೆಳೆ ಹೂಡಿಕೆ, ಕೊಯ್ಲು ಆದಾಯ ಮತ್ತು ಕನಿಷ್ಠ ಮಂಡಿ ದರ',
    cropOpNewBatch: 'ಹೊಸ ಬೆಳೆ',
    cropOpCreateBatchTitle: 'ಹೊಸ ಬೆಳೆ ಬ್ಯಾಚ್ ಪ್ರಾರಂಭಿಸಿ',
    cropOpCropNameLabel: 'ಬೆಳೆಯ ಹೆಸರು',
    cropOpCropNamePlaceholder: 'ಉದಾ: ಟೊಮ್ಯಾಟೋ, ಈರುಳ್ಳಿ, ಮೆಣಸಿನಕಾಯಿ',
    cropOpSeasonLabel: 'ಹಂಗಾಮು',
    cropOpSeasonKharif: 'ಮುಂಗಾರು',
    cropOpSeasonRabi: 'ಹಿಂಗಾರು',
    cropOpSeasonSummer: 'ಬೇಸಿಗೆ',
    cropOpAreaLabel: 'ವಿಸ್ತೀರ್ಣ',
    cropOpUnitAcre: 'ಎಕರೆ',
    cropOpUnitGunta: 'ಗುಂಟೆ',
    cropOpExpectedYieldLabel: 'ನಿರೀಕ್ಷಿತ ಇಳುವರಿ (ಕೆಜಿ, ಐಚ್ಛಿಕ)',
    cropOpExpectedShort: 'ಅಂದಾಜು ಇಳುವರಿ',
    cropOpSaveBatch: 'ಬೆಳೆ ಬ್ಯಾಚ್ ಉಳಿಸಿ',
    cropOpStatusActive: 'ಚಾಲ್ತಿಯಲ್ಲಿದೆ',
    cropOpStatusHarvested: 'ಕೊಯ್ಲು ಮುಗಿದಿದೆ',
    cropOpEmptyTitle: 'ಯಾವುದೇ ಬೆಳೆ ಬ್ಯಾಚ್ ಇಲ್ಲ',
    cropOpEmptySub: 'ಪ್ರತಿ ಕೆಜಿ ಉತ್ಪಾದನಾ ವೆಚ್ಚ ಮತ್ತು ಬ್ರೇಕ್-ಈವನ್ ಮಂಡಿ ದರ ತಿಳಿಯಲು ಹೊಸ ಬೆಳೆ ಬ್ಯಾಚ್ ಸೇರಿಸಿ.',
    cropOpTotalInvestment: 'ಒಟ್ಟು ಹೂಡಿಕೆ',
    cropOpTotalRevenue: 'ಕೊಯ್ಲು ಆದಾಯ',
    cropOpNetProfitLoss: 'ನಿವ್ವಳ ಲಾಭ / ನಷ್ಟ',
    cropOpCostPerKg: 'ಪ್ರತಿ ಕೆಜಿ ವೆಚ್ಚ',
    cropOpBreakEvenRate: 'ಬ್ರೇಕ್-ಈವನ್ ದರ',
    cropOpHarvestedBasis: 'ಕೊಯ್ಲು ಮಾಡಿದ್ದು',
    cropOpAvgSellRate: 'ಸರಾಸರಿ ದರ',
    cropOpExpectedBasis: 'ನಿರೀಕ್ಷಿತ ಇಳುವರಿ ಆಧಾರಿತ',
    cropOpNoYieldBasis: 'ಪ್ರತಿ ಕೆಜಿ ಬ್ರೇಕ್-ಈವನ್ ದರ ಲೆಕ್ಕಿಸಲು ನಿರೀಕ್ಷಿತ ಇಳುವರಿ ಅಥವಾ ಕೊಯ್ಲು ಮಾರಾಟ ದಾಖಲಿಸಿ.',
    cropOpAddExpense: 'ಬೆಳೆ ವೆಚ್ಚ',
    cropOpAddHarvestSale: 'ಕೊಯ್ಲು ಮಾರಾಟ',
    cropOpCategoryLabel: 'ವೆಚ್ಚದ ವರ್ಗ',
    cropOpCatSeeds: 'ಬೀಜ',
    cropOpCatFertilizer: 'ಗೊಬ್ಬರ',
    cropOpCatLabour: 'ಕೂಲಿ',
    cropOpCatDiesel: 'ಡೀಸೆಲ್',
    cropOpCatTransport: 'ಸಾಗಾಣಿಕೆ',
    cropOpCatOther: 'ಇತರೆ',
    cropOpHarvestSale: 'ಕೊಯ್ಲು ಮಾರಾಟ',
    cropOpHarvestQtyLabel: 'ಕೊಯ್ಲು ಪ್ರಮಾಣ (ಕೆಜಿ)',
    cropOpExpenseAmountLabel: 'ವೆಚ್ಚದ ಮೊತ್ತ (₹)',
    cropOpSaleAmountLabel: 'ಮಾರಾಟದ ಮೊತ್ತ (₹)',
    cropOpNotePlaceholder: 'ಅಂಗಡಿ ಹೆಸರು, ಮಂಡಿ ಅಥವಾ ವಿವರ',
    cropOpSaveExpense: 'ವೆಚ್ಚ ಸೇರಿಸಿ',
    cropOpSaveHarvestSale: 'ಮಾರಾಟ ಸೇರಿಸಿ',
    cropOpLedgerHistory: 'ಬೆಳೆ ಲೆಕ್ಕದ ದಾಖಲೆಗಳು',
    cropOpNoEntriesYet: 'ಈ ಬೆಳೆ ಬ್ಯಾಚ್‌ನಲ್ಲಿ ಇನ್ನೂ ಯಾವುದೇ ವೆಚ್ಚ ಅಥವಾ ಮಾರಾಟ ದಾಖಲಾಗಿಲ್ಲ.',
    cropOpErrCropName: 'ದಯವಿಟ್ಟು ಬೆಳೆಯ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
    cropOpErrValidNumber: 'ದಯವಿಟ್ಟು ಸರಿಯಾದ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ.',
    cropOpErrAmount: 'ದಯವಿಟ್ಟು 0 ಗಿಂತ ಹೆಚ್ಚಿನ ಮೊತ್ತವನ್ನು ನಮೂದಿಸಿ.',
    cropOpErrHarvestQty: 'ದಯವಿಟ್ಟು ಕೊಯ್ಲು ಪ್ರಮಾಣವನ್ನು ಕೆಜಿಯಲ್ಲಿ ನಮೂದಿಸಿ.',
    cropOpErrDate: 'ದಯವಿಟ್ಟು ಸರಿಯಾದ ದಿನಾಂಕ ನಮೂದಿಸಿ (YYYY-MM-DD).',

    // Labour Attendance & Wage Register
    labourBtnTitle: 'ಕೂಲಿ ಹಾಜರಾತಿ',
    labourBtnSub: 'ದಿನಗೂಲಿ ಲೆಕ್ಕ',
    labourTitle: 'ಕೂಲಿ ಹಾಜರಾತಿ ಮತ್ತು ವೇತನ ಪುಸ್ತಕ',
    labourSubtitle: 'ದೈನಂದಿನ ಹಾಜರಾತಿ, ಮುಂಗಡ ಮತ್ತು ವಾರದ ಕೂಲಿ ಪಾವತಿ',
    labourAddWorker: 'ಕಾರ್ಮಿಕರನ್ನು ಸೇರಿಸಿ',
    labourAddWorkerTitle: 'ಹೊಸ ಕೃಷಿ ಕಾರ್ಮಿಕರು',
    labourWorkerNameLabel: 'ಕಾರ್ಮಿಕರ ಹೆಸರು',
    labourWorkerNamePlaceholder: 'ಉದಾ: ರಮೇಶ್, ಸವಿತಾ',
    labourDailyWageLabel: 'ದಿನದ ಕೂಲಿ (₹)',
    labourPhoneOptional: 'ಫೋನ್ ಸಂಖ್ಯೆ (ಐಚ್ಛಿಕ)',
    labourSaveWorker: 'ಕಾರ್ಮಿಕರನ್ನು ಉಳಿಸಿ',
    labourTotalPending: 'ಒಟ್ಟು ಬಾಕಿ ಕೂಲಿ',
    labourWorkersCount: 'ಕಾರ್ಮಿಕರು',
    labourToday: 'ಇಂದು',
    labourYesterday: 'ನಿನ್ನೆ',
    labourEmptyTitle: 'ಯಾವುದೇ ಕಾರ್ಮಿಕರನ್ನು ಸೇರಿಸಿಲ್ಲ',
    labourEmptySub: 'ದೈನಂದಿನ ಹಾಜರಾತಿ ಮತ್ತು ವಾರದ ಕೂಲಿ ಲೆಕ್ಕಿಸಲು ಕಾರ್ಮಿಕರನ್ನು ಸೇರಿಸಿ.',
    labourDayUnit: 'ದಿನ',
    labourNetPayable: 'ಪಾವತಿಸಬೇಕಾದ ಬಾಕಿ',
    labourFullShort: 'ಪೂರ್ತಿ',
    labourHalfShort: 'ಅರ್ಧ',
    labourEarned: 'ಗಳಿಸಿದ ಕೂಲಿ',
    labourAdvances: 'ಮುಂಗಡ',
    labourAllSettled: 'ಎಲ್ಲಾ ಕೂಲಿ ಚುಕ್ತಾ ಆಗಿದೆ',
    labourDateAlreadySettled: 'ಈ ದಿನದ ಕೂಲಿ ಈಗಾಗಲೇ ಚುಕ್ತಾ ಆಗಿದೆ',
    labourMarkForDate: 'ಹಾಜರಾತಿ ದಿನಾಂಕ',
    labourFullDay: 'ಪೂರ್ತಿ ದಿನ',
    labourHalfDay: 'ಅರ್ಧ ದಿನ',
    labourAbsent: 'ಗೈರು',
    labourAdvancePlaceholder: 'ಇಂದು ನೀಡಿದ ಮುಂಗಡ (₹)',
    labourSaveAdvance: 'ಮುಂಗಡ ಉಳಿಸಿ',
    labourAdvanceSaved: 'ಮುಂಗಡ ಮೊತ್ತ ಉಳಿಸಲಾಗಿದೆ.',
    labourShareSlip: 'ಕೂಲಿ ಚೀಟಿ',
    labourSlipHeader: 'ಕೃಷಿ ಕೂಲಿ ವಿವರ',
    labourSlipCopied: 'ಕೂಲಿ ವಿವರ ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ನಕಲಾಗಿದೆ.',
    labourMarkSettled: 'ಪಾವತಿ ಚುಕ್ತಾ ಮಾಡಿ',
    labourConfirmSettled: 'ಚುಕ್ತಾ ಖಚಿತವೇ?',
    labourSettledToast: 'ಕೂಲಿ ಪಾವತಿ ಚುಕ್ತಾ ಮಾಡಲಾಗಿದೆ.',
    labourErrName: 'ದಯವಿಟ್ಟು ಕಾರ್ಮಿಕರ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
    labourErrWage: 'ದಯವಿಟ್ಟು 0 ಗಿಂತ ಹೆಚ್ಚಿನ ದಿನದ ಕೂಲಿ ನಮೂದಿಸಿ.',

    // Spray & Harvest Safety (PHI)
    sprayBtnTitle: 'ಸಿಂಪರಣೆ ಸುರಕ್ಷತೆ',
    sprayBtnSub: 'ಕೊಯ್ಲು ಕಾಯುವಿಕೆ',
    sprayTitle: 'ಸಿಂಪರಣೆ ಮತ್ತು ಸುರಕ್ಷಿತ ಕೊಯ್ಲು (PHI)',
    spraySubtitle: 'ಕೀಟನಾಶಕ ಕಾಯುವ ಅವಧಿ ಮತ್ತು ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ದಿನಾಂಕ',
    sprayLogNew: 'ಸಿಂಪರಣೆ ದಾಖಲಿಸಿ',
    sprayAddFormTitle: 'ಔಷಧ ಸಿಂಪರಣೆ ದಾಖಲಿಸಿ',
    sprayPlotOptionalLabel: 'ತೋಟ / ಪ್ಲಾಟ್ (ಐಚ್ಛಿಕ)',
    sprayPlotPlaceholder: 'ಉದಾ: ಉತ್ತರದ ಹೊಲ, ಬೋರ್‌ವೆಲ್ ಪ್ಲಾಟ್',
    sprayChemicalLabel: 'ಕೀಟನಾಶಕ / ಶಿಲೀಂಧ್ರನಾಶಕ ಹೆಸರು',
    sprayChemicalPlaceholder: 'ಉದಾ: ಇಮಿಡಾಕ್ಲೋಪ್ರಿಡ್, ಮ್ಯಾಂಕೋಜೆಬ್',
    sprayDateLabel: 'ಸಿಂಪರಣೆ ದಿನಾಂಕ',
    sprayPhiDaysLabel: 'ಸುರಕ್ಷಿತ ಕಾಯುವ ದಿನಗಳು (PHI)',
    sprayDaysUnit: 'ದಿನಗಳು',
    spraySafeHarvestOn: 'ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ದಿನಾಂಕ',
    sprayReminderHint: 'ಮೊಬೈಲ್‌ನಲ್ಲಿ ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ದಿನದಂದು ಬೆಳಿಗ್ಗೆ 7:00 ಗಂಟೆಗೆ ಜ್ಞಾಪನೆ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಹೊಂದಿಸಲಾಗುತ್ತದೆ.',
    sprayNotePlaceholder: 'ಪ್ರಮಾಣ, ಟ್ಯಾಂಕ್ ಸಂಖ್ಯೆ ಅಥವಾ ಟಿಪ್ಪಣಿ',
    spraySaveBtn: 'ಸಿಂಪರಣೆ ದಾಖಲೆ ಉಳಿಸಿ',
    spraySavedToast: 'ಸಿಂಪರಣೆ ದಾಖಲೆ ಉಳಿಸಲಾಗಿದೆ.',
    spraySavedWithReminder: 'ಸಿಂಪರಣೆ ಉಳಿಸಲಾಗಿದೆ ಮತ್ತು ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಜ್ಞಾಪನೆ ಹೊಂದಿಸಲಾಗಿದೆ.',
    sprayActiveAlertBanner: '{count} ಸಿಂಪರಣೆ ಕಾಯುವ ಅವಧಿ ಚಾಲ್ತಿಯಲ್ಲಿದೆ',
    sprayActiveAlertSub: 'ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ದಿನಾಂಕ ಬರುವವರೆಗೆ ಈ ಬೆಳೆಯನ್ನು ಕೊಯ್ಲು ಮಾಡಬೇಡಿ.',
    sprayEmptyTitle: 'ಯಾವುದೇ ಸಿಂಪರಣೆ ದಾಖಲೆ ಇಲ್ಲ',
    sprayEmptySub: 'ವಿಷಮುಕ್ತ ಮತ್ತು ಸುರಕ್ಷಿತ ಕೊಯ್ಲಿಗಾಗಿ ಔಷಧ ಸಿಂಪರಣೆ ಮತ್ತು PHI ದಿನಗಳನ್ನು ದಾಖಲಿಸಿ.',
    sprayDaysLeftBadge: '{days} ದಿನ ಬಾಕಿ',
    spraySafeToHarvest: 'ಕೊಯ್ಲಿಗೆ ಸುರಕ್ಷಿತ',
    sprayDoNotHarvestUntil: 'ಈ ದಿನಾಂಕದವರೆಗೆ ಕೊಯ್ಲು ಬೇಡ',
    spraySafeSince: 'ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಪ್ರಾರಂಭ',
    spraySprayedOn: 'ಸಿಂಪರಣೆ ದಿನ',
    sprayReminderScheduled: 'ಜ್ಞಾಪನೆ ಹೊಂದಿಸಲಾಗಿದೆ (7:00 AM)',
    sprayErrCrop: 'ದಯವಿಟ್ಟು ಬೆಳೆಯ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
    sprayErrChemical: 'ದಯವಿಟ್ಟು ಔಷಧ / ರಾಸಾಯನಿಕದ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
    sprayErrPhiDays: 'ದಯವಿಟ್ಟು ಸರಿಯಾದ ಕಾಯುವ ದಿನಗಳನ್ನು ನಮೂದಿಸಿ (0-180).',
    sprayPhiNotifTitle: 'ಕೊಯ್ಲಿಗೆ ಸುರಕ್ಷಿತ: {crop}',
    sprayPhiNotifBody: '{crop} ಬೆಳೆಗೆ ಸಿಂಪಡಿಸಿದ {chemical} ನ {days} ದಿನಗಳ PHI ಕಾಯುವ ಅವಧಿ ಇಂದು ಪೂರ್ಣಗೊಂಡಿದೆ.',

    // Phase 3 Sprint 19: Mandi Patti Settlement Tracker
    pattiBtnTitle: 'ಮಂಡಿ ಪಟ್ಟಿ',
    pattiBtnSub: 'ದಲ್ಲಾಳಿ ಕಡಿತ & ಬಾಕಿ',
    pattiTitle: 'ಮಂಡಿ ಪಟ್ಟಿ ಚುಕ್ತಾ ಲೆಕ್ಕ',
    pattiSubtitle: 'ಎಪಿಎಂಸಿ ಮಾರಾಟ, ಕಡಿತ ಮತ್ತು ದಲ್ಲಾಳಿ ಬಾಕಿ ಪಾವತಿ',
    pattiNewBtn: 'ಹೊಸ ಪಟ್ಟಿ',
    pattiFormTitle: 'ಮಂಡಿ ಪಟ್ಟಿ ದಾಖಲಿಸಿ',
    pattiTotalPending: 'ದಲ್ಲಾಳಿಗಳಿಂದ ಬರಬೇಕಾದ ಬಾಕಿ',
    pattiTotalReceived: 'ಒಟ್ಟು ಸ್ವೀಕರಿಸಿದ ಹಣ',
    pattiAgentNameLabel: 'ಕಮಿಷನ್ ಏಜೆಂಟ್ / ದಲ್ಲಾಳಿ ಹೆಸರು',
    pattiAgentNamePlaceholder: 'ಉದಾ: ಶ್ರೀ ಬಸವೇಶ್ವರ ಟ್ರೇಡರ್ಸ್',
    pattiMandiNameLabel: 'ಎಪಿಎಂಸಿ / ಮಂಡಿ ಹೆಸರು (ಐಚ್ಛಿಕ)',
    pattiMandiPlaceholder: 'ಉದಾ: ಕೋಲಾರ ಎಪಿಎಂಸಿ, ಯಶವಂತಪುರ',
    pattiAgentPhoneLabel: 'ದಲ್ಲಾಳಿ ಫೋನ್ (ಐಚ್ಛಿಕ)',
    pattiUnitLabel: 'ಘಟಕ',
    pattiUnitKg: 'ಕೆಜಿ',
    pattiUnitCrates: 'ಕ್ರೇಟ್',
    pattiUnitBags: 'ಚೀಲ',
    pattiQtyLabel: 'ಪ್ರಮಾಣ',
    pattiRateLabel: 'ದರ',
    pattiDeductionsHeading: 'ಮಂಡಿ ಕಡಿತಗಳು',
    pattiCommissionPctLabel: 'ಕಮಿಷನ್ (%)',
    pattiHamaliLabel: 'ಹಮಾಲಿ (₹)',
    pattiWeighingLabel: 'ತೂಕದ ವೆಚ್ಚ (₹)',
    pattiTransportLabel: 'ಸಾಗಾಣಿಕೆ (₹)',
    pattiOtherDedLabel: 'ಇತರೆ ಕಡಿತ (₹)',
    pattiGrossAmount: 'ಒಟ್ಟು ಮಾರಾಟ ಮೊತ್ತ',
    pattiTotalDeductions: 'ಒಟ್ಟು ಕಡಿತ',
    pattiDeductionsShort: 'ಕಡಿತ',
    pattiNetReceivable: 'ನಿವ್ವಳ ಬರಬೇಕಾದ ಹಣ',
    pattiHighDeductionAlert: 'ಹೆಚ್ಚಿನ ಕಡಿತ ಎಚ್ಚರಿಕೆ: ಒಟ್ಟು ಕಡಿತ {pct}% (12% ಕ್ಕಿಂತ ಹೆಚ್ಚು).',
    pattiHighDeductionBadge: 'ಹೆಚ್ಚಿನ ಕಡಿತ: ಒಟ್ಟು ಮೊತ್ತದ {pct}% (>12%)',
    pattiInitialReceivedLabel: 'ಈಗ ಪಡೆದ ಹಣ (₹, ಐಚ್ಛಿಕ)',
    pattiPhotoOptional: 'ಪಟ್ಟಿ ಫೋಟೋ (ಐಚ್ಛಿಕ)',
    pattiTakePhoto: 'ಫೋಟೋ ತೆಗೆಯಿರಿ',
    pattiChoosePhoto: 'ಗ್ಯಾಲರಿ',
    pattiNotePlaceholder: 'ಲಾಟ್ ಸಂಖ್ಯೆ, ವಾಹನ ಅಥವಾ ಟಿಪ್ಪಣಿ',
    pattiSaveBtn: 'ಮಂಡಿ ಪಟ್ಟಿ ಉಳಿಸಿ',
    pattiSavedToast: 'ಮಂಡಿ ಪಟ್ಟಿ ಉಳಿಸಲಾಗಿದೆ.',
    pattiPaymentRecordedToast: 'ದಲ್ಲಾಳಿ ಪಾವತಿ ದಾಖಲಾಗಿದೆ.',
    pattiDriveArchivedToast: 'ಪಟ್ಟಿ ಫೋಟೋ ಗೂಗಲ್ ಡ್ರೈವ್ BS Diary ಫೋಲ್ಡರ್‌ಗೆ ಉಳಿಸಲಾಗಿದೆ.',
    pattiDriveArchivedBadge: 'BS Diary ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ',
    pattiArchiveToDriveBtn: 'ಡ್ರೈವ್‌ಗೆ ಉಳಿಸಿ (BS Diary)',
    pattiTabList: 'ಪಟ್ಟಿಗಳು',
    pattiTabByAgent: 'ದಲ್ಲಾಳಿವಾರು',
    pattiEmptyTitle: 'ಯಾವುದೇ ಮಂಡಿ ಪಟ್ಟಿ ದಾಖಲಾಗಿಲ್ಲ',
    pattiEmptySub: 'ಮಂಡಿ ಕಡಿತ ಪರಿಶೀಲಿಸಲು ಮತ್ತು ಬಾಕಿ ಹಣ ಟ್ರ್ಯಾಕ್ ಮಾಡಲು ಪಟ್ಟಿ ದಾಖಲಿಸಿ.',
    pattiStatusPending: 'ಬಾಕಿ',
    pattiStatusPartial: 'ಭಾಗಶಃ',
    pattiStatusSettled: 'ಚುಕ್ತಾ',
    pattiReceivedLabel: 'ಪಡೆದಿದ್ದು',
    pattiPendingBalance: 'ಬಾಕಿ ಮೊತ್ತ',
    pattiPendingShort: 'ಬಾಕಿ',
    pattiRecordPaymentBtn: 'ಪಾವತಿ ಸೇರಿಸಿ',
    pattiMarkFullPaid: 'ಪೂರ್ತಿ ಪಾವತಿ',
    pattiWaFollowUpBtn: 'ವಾಟ್ಸಾಪ್ ಬಾಕಿ ಜ್ಞಾಪನೆ ಕಳುಹಿಸಿ',
    pattiWaReminderText: 'ನಮಸ್ಕಾರ {agent}, ಬಾಕಿ ಇರುವ ಮಂಡಿ ಪಟ್ಟಿ ಮೊತ್ತ {amount} ಪಾವತಿ ಕುರಿತು ಜ್ಞಾಪನೆ. ದಯವಿಟ್ಟು ಪಾವತಿ ದಿನಾಂಕ ತಿಳಿಸಿ.',
    pattiErrAgent: 'ದಯವಿಟ್ಟು ದಲ್ಲಾಳಿ ಅಥವಾ ಏಜೆಂಟ್ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
    pattiErrQtyRate: 'ದಯವಿಟ್ಟು 0 ಗಿಂತ ಹೆಚ್ಚಿನ ಪ್ರಮಾಣ ಮತ್ತು ದರ ನಮೂದಿಸಿ.',

    // Harvest Tomorrow Pre-Book Card
    prebookBtnTitle: 'ನಾಳಿನ ಕೊಯ್ಲು',
    prebookBtnSub: 'ನೇರ ಮಾರಾಟ ಕಾರ್ಡ್',
    prebookTitle: 'ನಾಳಿನ ಕೊಯ್ಲು ಪ್ರೀ-ಬುಕ್ ಕಾರ್ಡ್',
    prebookSubtitle: 'ಸ್ಥಳೀಯ ಅಂಗಡಿಗಳು ಮತ್ತು ಖರೀದಿದಾರರಿಗೆ ನೇರ ಹೊಲದ ದರ ಹಂಚಿಕೊಳ್ಳಿ',
    prebookNewBtn: 'ಹೊಸ ಕಾರ್ಡ್',
    prebookFormTitle: 'ಕೊಯ್ಲು ಪ್ರೀ-ಬುಕ್ ಕಾರ್ಡ್ ರಚಿಸಿ',
    prebookCardBadge: 'ನಾಳಿನ ತಾಜಾ ಕೊಯ್ಲು - ಪ್ರೀ-ಬುಕ್',
    prebookFromFarm: 'ತೋಟ',
    prebookGradeLabel: 'ಗುಣಮಟ್ಟದ ಗ್ರೇಡ್',
    prebookGradeA: 'ಗ್ರೇಡ್ A',
    prebookGradeB: 'ಗ್ರೇಡ್ B',
    prebookGradeMix: 'ಮಿಶ್ರ',
    prebookAvailQtyLabel: 'ಲಭ್ಯವಿರುವ ಪ್ರಮಾಣ',
    prebookFarmGateRateLabel: 'ತೋಟದ ನೇರ ದರ',
    prebookEstLotValue: 'ಅಂದಾಜು ಮೌಲ್ಯ',
    prebookHarvestDateLabel: 'ಕೊಯ್ಲು / ಪಿಕಪ್ ದಿನಾಂಕ',
    prebookTomorrow: 'ನಾಳೆ',
    prebookDayAfter: 'ನಾಡಿದ್ದು',
    prebookPickupWindowLabel: 'ಪಿಕಪ್ ಸಮಯ',
    prebookLocationLabel: 'ತೋಟದ ಸ್ಥಳ (ಐಚ್ಛಿಕ)',
    prebookLocationPlaceholder: 'ಗ್ರಾಮ, ಗುರುತು ಅಥವಾ ತಾಲೂಕು',
    prebookContactLabel: 'ಸಂಪರ್ಕ ಫೋನ್ (ಐಚ್ಛಿಕ)',
    prebookNotePlaceholder: 'ತಾಜಾ ಕೊಯ್ಲು, ಕ್ರೇಟ್ ಲಭ್ಯ, ಸಗಟು ರಿಯಾಯಿತಿ ಇತ್ಯಾದಿ',
    prebookSaveBtn: 'ಪ್ರೀ-ಬುಕ್ ಕಾರ್ಡ್ ಉಳಿಸಿ',
    prebookSavedToast: 'ಕೊಯ್ಲು ಪ್ರೀ-ಬುಕ್ ಕಾರ್ಡ್ ರಚಿಸಲಾಗಿದೆ.',
    prebookEmptyTitle: 'ಯಾವುದೇ ಪ್ರೀ-ಬುಕ್ ಕಾರ್ಡ್ ಇಲ್ಲ',
    prebookEmptySub: 'ವ್ಯಾಪಾರಿಗಳಿಗೆ ಮತ್ತು ಅಂಗಡಿಗಳಿಗೆ ನಾಳಿನ ತಾಜಾ ಕೊಯ್ಲು ವಿವರ ಕಳುಹಿಸಲು ಕಾರ್ಡ್ ರಚಿಸಿ.',
    prebookSharePdfBtn: 'ಕಾರ್ಡ್ ಹಂಚಿ (PDF)',
    prebookCopyWaBtn: 'ವಾಟ್ಸಾಪ್ ನಕಲಿಸಿ',
    prebookShareWaLabel: 'ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ತೆರೆಯಿರಿ',
    prebookCopiedToast: 'ವಾಟ್ಸಾಪ್ ಪ್ರೀ-ಬುಕ್ ಸಂದೇಶ ನಕಲಾಗಿದೆ.',
    prebookWaCallToAction: 'ನೇರ ತೋಟದಿಂದ ಪೂರೈಕೆ - ಮುಂಗಡ ಬುಕಿಂಗ್‌ಗಾಗಿ ಕರೆ ಅಥವಾ ವಾಟ್ಸಾಪ್ ಮಾಡಿ.',
    prebookPdfDialogTitle: 'ಕೊಯ್ಲು ಪ್ರೀ-ಬುಕ್ ಕಾರ್ಡ್ ಹಂಚಿಕೊಳ್ಳಿ',

    // Phase 3 Sprint 20: Tank-Mix Calculator, Livestock Calendar, Cold Storage Tracker
    tankCalcBtnTitle: 'ಟ್ಯಾಂಕ್ ಲೆಕ್ಕ',
    tankCalcBtnSub: 'ಔಷಧ & ಗೊಬ್ಬರ',
    tankCalcTitle: 'ಟ್ಯಾಂಕ್-ಮಿಕ್ಸ್ ಮತ್ತು ಗೊಬ್ಬರ ಕ್ಯಾಲ್ಕುಲೇಟರ್',
    tankCalcSubtitle: 'ಪ್ರತಿ ಟ್ಯಾಂಕ್ ಔಷಧ ಪ್ರಮಾಣ ಮತ್ತು ಎಕರೆಗೆ ಗೊಬ್ಬರ ಚೀಲಗಳ ಲೆಕ್ಕ',
    tankCalcSprayMode: 'ಸಿಂಪರಣೆ ಟ್ಯಾಂಕ್-ಮಿಕ್ಸ್',
    tankCalcFertMode: 'ಗೊಬ್ಬರ ಪ್ರಮಾಣ',
    tankCalcPlotSizeLabel: 'ಹೊಲದ ವಿಸ್ತೀರ್ಣ',
    tankCalcGuntaConversionHint: '40 ಗುಂಟೆ = 1 ಎಕರೆ',
    tankCalcChemicalOptional: 'ಔಷಧ / ಕೀಟನಾಶಕ ಹೆಸರು (ಐಚ್ಛಿಕ)',
    tankCalcTankSizeLabel: 'ಸ್ಪ್ರೇಯರ್ ಟ್ಯಾಂಕ್ ಗಾತ್ರ',
    tankCalcWaterPerAcreLabel: 'ಎಕರೆಗೆ ನೀರು',
    tankCalcRecDoseLabel: 'ಶಿಫಾರಸು ಪ್ರಮಾಣ',
    tankCalcPricePerLitreOptional: 'ಔಷಧ ದರ (₹ / ಲೀಟರ್, ಐಚ್ಛಿಕ)',
    tankCalcPricePerKgOptional: 'ಔಷಧ ದರ (₹ / ಕೆಜಿ, ಐಚ್ಛಿಕ)',
    tankCalcFertNameLabel: 'ಗೊಬ್ಬರದ ಹೆಸರು',
    tankCalcRecKgPerAcre: 'ಶಿಫಾರಸು (ಕೆಜಿ/ಎಕರೆ)',
    tankCalcBagPriceOptional: '50 ಕೆಜಿ ಚೀಲದ ದರ (₹, ಐಚ್ಛಿಕ)',
    tankCalcResultsTitle: 'ಲೆಕ್ಕಾಚಾರದ ವಿವರ',
    tankCalcDosePerTank: 'ಪ್ರತಿ ಟ್ಯಾಂಕ್ ಪ್ರಮಾಣ',
    tankCalcTotalTanks: 'ಒಟ್ಟು ಟ್ಯಾಂಕ್‌ಗಳು',
    tankCalcTotalWater: 'ಒಟ್ಟು ನೀರು',
    tankCalcTotalChemical: 'ಬೇಕಾದ ಒಟ್ಟು ಔಷಧ',
    tankCalcTotalFertKg: 'ಒಟ್ಟು ಗೊಬ್ಬರ',
    tankCalcBags50Kg: '50 ಕೆಜಿ ಚೀಲಗಳು',
    tankCalcEstimatedCost: 'ಅಂದಾಜು ವೆಚ್ಚ',
    tankCalcCopyBtn: 'ಲೆಕ್ಕ ನಕಲಿಸಿ',
    tankCalcShareWaBtn: 'ವಾಟ್ಸಾಪ್ ಹಂಚಿ',
    tankCalcCopiedToast: 'ಪ್ರಮಾಣದ ಲೆಕ್ಕ ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ನಕಲಾಗಿದೆ.',

    livestockBtnTitle: 'ಪಶುಪಾಲನೆ',
    livestockBtnSub: 'ಕರು & ಲಸಿಕೆ',
    livestockTitle: 'ಪಶುಪಾಲನೆ ಮತ್ತು ಲಸಿಕೆ ಕ್ಯಾಲೆಂಡರ್',
    livestockSubtitle: 'ಕೃತಕ ಗರ್ಭಧಾರಣೆ (AI), ನಿರೀಕ್ಷಿತ ಕರು ಹಾಕುವ ದಿನಾಂಕ ಮತ್ತು ಲಸಿಕೆ ಜ್ಞಾಪನೆ',
    livestockAddBtn: 'ಪ್ರಾಣಿ ಸೇರಿಸಿ',
    livestockFormTitle: 'ಹೊಸ ಪಶು ದಾಖಲೆ ಸೇರಿಸಿ',
    livestockNameTagLabel: 'ಪ್ರಾಣಿಯ ಹೆಸರು / ಟ್ಯಾಗ್ ಸಂಖ್ಯೆ',
    livestockNameTagPlaceholder: 'ಉದಾ: ಗೌರಿ #102, ಲಕ್ಷ್ಮಿ',
    livestockSpeciesLabel: 'ಪ್ರಾಣಿ ವಿಧ',
    livestockSpeciesCow: 'ಹಸು',
    livestockSpeciesBuffalo: 'ಎಮ್ಮೆ',
    livestockSpeciesGoat: 'ಮೇಕೆ',
    livestockSpeciesSheep: 'ಕುರಿ',
    livestockSpeciesOther: 'ಇತರೆ',
    livestockBreedOptional: 'ತಳಿ (ಐಚ್ಛಿಕ)',
    livestockBreedPlaceholder: 'ಉದಾ: ಎಚ್‌ಎಫ್, ಗಿರ್, ಮುರ್ರಾ',
    livestockAiDateOptional: 'ಕೃತಕ ಗರ್ಭಧಾರಣೆ (AI) ದಿನಾಂಕ',
    livestockExpectedCalving: 'ನಿರೀಕ್ಷಿತ ಕರು ಹಾಕುವ ದಿನಾಂಕ',
    livestockVaccinationLabel: 'ಲಸಿಕೆ ವಿವರಗಳು',
    livestockVaccinePlaceholder: 'ಉದಾ: FMD, HS, BQ, ಜಂತುನಾಶಕ',
    livestockLastVacDateLabel: 'ಕೊನೆಯ ಲಸಿಕೆ ದಿನಾಂಕ',
    livestockNextVacDateLabel: 'ಮುಂದಿನ ಲಸಿಕೆ ದಿನಾಂಕ',
    livestockNotePlaceholder: 'ಹಾಲಿನ ಇಳುವರಿ, ಪಶುವೈದ್ಯರು ಅಥವಾ ಆರೋಗ್ಯ ಟಿಪ್ಪಣಿ',
    livestockSaveBtn: 'ಪ್ರಾಣಿ ದಾಖಲೆ ಉಳಿಸಿ',
    livestockSavedToast: 'ಪಶು ದಾಖಲೆ ಉಳಿಸಲಾಗಿದೆ.',
    livestockSavedWithReminder: 'ಪಶು ದಾಖಲೆ ಉಳಿಸಲಾಗಿದೆ ಮತ್ತು ಜ್ಞಾಪನೆ ಹೊಂದಿಸಲಾಗಿದೆ.',
    livestockVacUpdatedToast: 'ಲಸಿಕೆ ವಿವರ ನವೀಕರಿಸಲಾಗಿದೆ ಮತ್ತು ಜ್ಞಾಪನೆ ಹೊಂದಿಸಲಾಗಿದೆ.',
    livestockUpcomingBanner: '{count} ಮುಂಬರುವ ಕರು ಹಾಕುವ ಅಥವಾ ಲಸಿಕೆ ಜ್ಞಾಪನೆಗಳಿವೆ',
    livestockEmptyTitle: 'ಯಾವುದೇ ಪಶು ದಾಖಲೆ ಇಲ್ಲ',
    livestockEmptySub: 'ಕರು ಹಾಕುವ ದಿನಾಂಕ ಮತ್ತು ಲಸಿಕೆ ಜ್ಞಾಪನೆ ಪಡೆಯಲು ಹಸು, ಎಮ್ಮೆ, ಮೇಕೆ ಅಥವಾ ಕುರಿ ಸೇರಿಸಿ.',
    livestockCalvingShort: 'ಕರು ಹಾಕುವಿಕೆ',
    livestockVaccineShort: 'ಲಸಿಕೆ',
    livestockAiShort: 'AI ದಿನ',
    livestockDoneShort: 'ನೀಡಿದ್ದು',
    livestockNextShort: 'ಮುಂದಿನದು',
    livestockDueInDays: '{days} ದಿನ ಬಾಕಿ',
    livestockDueToday: 'ಇಂದೇ ಬಾಕಿ',
    livestockOverdueDays: '{days} ದಿನ ಮೀರಿದೆ',
    livestockLogVacBtn: 'ಲಸಿಕೆ ದಾಖಲಿಸಿ',
    livestockErrName: 'ದಯವಿಟ್ಟು ಪ್ರಾಣಿಯ ಹೆಸರು ಅಥವಾ ಟ್ಯಾಗ್ ನಮೂದಿಸಿ.',
    livestockErrVaccineName: 'ದಯವಿಟ್ಟು ಲಸಿಕೆಯ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
    livestockCalvingNotifTitle: 'ಕರು ಹಾಕುವ ದಿನಾಂಕ ಹತ್ತಿರ: {name}',
    livestockCalvingNotifBody: '{name} ಗೆ {date} ರಂದು (7 ದಿನಗಳಲ್ಲಿ) ಕರು ಹಾಕುವ ನಿರೀಕ್ಷೆಯಿದೆ. ಆರೈಕೆಗೆ ಸಿದ್ಧತೆ ಮಾಡಿ.',
    livestockVaccineNotifTitle: 'ಲಸಿಕೆ ಬಾಕಿ ಇದೆ: {name}',
    livestockVaccineNotifBody: '{name} ಗೆ ಇಂದು ({date}) {vaccine} ಲಸಿಕೆ ನೀಡಬೇಕಾಗಿದೆ.',

    storageBtnTitle: 'ಕೋಲ್ಡ್ ಸ್ಟೋರೇಜ್',
    storageBtnSub: 'ಗೋದಾಮು & ಬಾಡಿಗೆ',
    storageTitle: 'ಕೋಲ್ಡ್ ಸ್ಟೋರೇಜ್ ಮತ್ತು ಗೋದಾಮು ಸ್ಟಾಕ್',
    storageSubtitle: 'ಶೇಖರಿಸಿದ ಚೀಲಗಳು, ಮಾಸಿಕ ಬಾಡಿಗೆ ಮತ್ತು ಬ್ರೇಕ್-ಈವನ್ ದರ',
    storageNewLotBtn: 'ಲಾಟ್ ಸೇರಿಸಿ',
    storageFormTitle: 'ಗೋದಾಮು / ಕೋಲ್ಡ್ ಸ್ಟೋರೇಜ್ ಲಾಟ್ ದಾಖಲಿಸಿ',
    storageGodownNameLabel: 'ಕೋಲ್ಡ್ ಸ್ಟೋರೇಜ್ / ಗೋದಾಮು ಹೆಸರು',
    storageGodownPlaceholder: 'ಉದಾ: ಶ್ರೀ ವೆಂಕಟೇಶ್ವರ ಕೋಲ್ಡ್ ಸ್ಟೋರೇಜ್',
    storageCropPlaceholder: 'ಉದಾ: ಈರುಳ್ಳಿ, ಆಲೂಗಡ್ಡೆ, ಒಣ ಮೆಣಸಿನಕಾಯಿ',
    storageLotNumberOptional: 'ಲಾಟ್ / ರಸೀದಿ ಸಂಖ್ಯೆ (ಐಚ್ಛಿಕ)',
    storageEntryDateLabel: 'ದಾಸ್ತಾನು ದಿನಾಂಕ',
    storageTotalBagsLabel: 'ಒಟ್ಟು ಚೀಲಗಳು',
    storageBagWeightOptional: 'ಚೀಲದ ತೂಕ (ಕೆಜಿ, ಐಚ್ಛಿಕ)',
    storageMonthlyRentLabel: 'ತಿಂಗಳ ಬಾಡಿಗೆ / ಚೀಲ (₹)',
    storageCostPerKgOptional: 'ಬೆಳೆ ವೆಚ್ಚ / ಖರೀದಿ ದರ (₹/ಕೆಜಿ)',
    storageNotePlaceholder: 'ಚೇಂಬರ್ ಸಂಖ್ಯೆ, ಗುಣಮಟ್ಟ ಅಥವಾ ಟಿಪ್ಪಣಿ',
    storageSaveBtn: 'ಲಾಟ್ ಉಳಿಸಿ',
    storageSavedToast: 'ಕೋಲ್ಡ್ ಸ್ಟೋರೇಜ್ ಲಾಟ್ ಉಳಿಸಲಾಗಿದೆ.',
    storageWithdrawnToast: 'ಚೀಲ ಹಿಂಪಡೆಯುವಿಕೆ ದಾಖಲಾಗಿದೆ.',
    storageRemainingBags: 'ಉಳಿದ ಚೀಲಗಳು',
    storageDaysStored: 'ದಾಸ್ತಾನು ದಿನಗಳು',
    storageAccumulatedRent: 'ಸಂಚಿತ ಬಾಡಿಗೆ',
    storageEnteredOn: 'ದಾಸ್ತಾನು',
    storageMonthShort: 'ತಿಂ',
    storageStatusStored: 'ದಾಸ್ತಾನು ಇದೆ',
    storageStatusPartial: 'ಭಾಗಶಃ',
    storageStatusCleared: 'ಖಾಲಿಯಾಗಿದೆ',
    storageBreakEvenLabel: 'ಬ್ರೇಕ್-ಈವನ್ ಮಾರಾಟ ದರ',
    storageWithdrawBtn: 'ಚೀಲ ಹಿಂಪಡೆಯಿರಿ',
    storageAllBags: 'ಎಲ್ಲಾ',
    storageConfirmWithdraw: 'ಹಿಂಪಡೆಯಿರಿ',
    storageEmptyTitle: 'ಯಾವುದೇ ಗೋದಾಮು ಲಾಟ್ ಇಲ್ಲ',
    storageEmptySub: 'ಮಾಸಿಕ ಬಾಡಿಗೆ ಮತ್ತು ಬ್ರೇಕ್-ಈವನ್ ದರ ತಿಳಿಯಲು ಈರುಳ್ಳಿ, ಆಲೂಗಡ್ಡೆ ಅಥವಾ ಮೆಣಸಿನಕಾಯಿ ಲಾಟ್ ಸೇರಿಸಿ.',
    storageErrGodown: 'ದಯವಿಟ್ಟು ಗೋದಾಮು ಅಥವಾ ಕೋಲ್ಡ್ ಸ್ಟೋರೇಜ್ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
    storageErrBags: 'ದಯವಿಟ್ಟು 0 ಗಿಂತ ಹೆಚ್ಚಿನ ಚೀಲಗಳ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ.',
    storageErrRent: 'ದಯವಿಟ್ಟು ಸರಿಯಾದ ಮಾಸಿಕ ಬಾಡಿಗೆ ನಮೂದಿಸಿ.',

    // Phase 3 Sprint 21: Independent Voice Language Pill & Biometric Status
    voiceLangSwitchLabel: 'ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಭಾಷೆ ಬದಲಿಸಿ',
    ownerLockBiometricAvailableBadge: 'ಲಭ್ಯವಿದೆ',
    ownerLockBiometricWebBadge: 'ಪಿನ್ ಮಾತ್ರ (ವೆಬ್)',
    ownerLockBiometricNotEnrolledBadge: 'ಸೆಟ್ ಆಗಿಲ್ಲ',
    ownerLockBiometricWebNote: 'ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ ಅನ್‌ಲಾಕ್ Android ಮತ್ತು iOS ಆ್ಯಪ್‌ನಲ್ಲಿ ಲಭ್ಯವಿದೆ. ವೆಬ್ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ನಿಮ್ಮ 4-ಅಂಕಿಯ ಮಾಲೀಕರ PIN ಬಳಸಿ.',
    ownerLockBiometricNotEnrolledNote: '1-ಟ್ಯಾಪ್ ಅನ್‌ಲಾಕ್‌ಗಾಗಿ ನಿಮ್ಮ ಫೋನ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ ಸೇರಿಸಿ. ನಿಮ್ಮ 4-ಅಂಕಿಯ PIN ಯಾವಾಗಲೂ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತದೆ.',

    // Phase 3 Sprint 23: Safe-Harvest Passport QR
    passportBtnTitle: 'ಸುರಕ್ಷಿತ ಕೊಯ್ಲು QR',
    passportBtnSub: 'ಕ್ರೇಟ್ ಮತ್ತು ಖರೀದಿದಾರರ ಟ್ಯಾಗ್',
    passportTitle: 'ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಪಾಸ್‌ಪೋರ್ಟ್ QR',
    passportSubtitle: 'ಕ್ರೇಟ್ ಮತ್ತು ಖರೀದಿದಾರರಿಗಾಗಿ ಉಚಿತ ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಪ್ರಮಾಣೀಕರಣ',
    passportNewBtn: 'ಹೊಸ QR',
    passportCreateTitle: 'ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಪಾಸ್‌ಪೋರ್ಟ್ ರಚಿಸಿ',
    passportCardHeader: 'ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಪಾಸ್‌ಪೋರ್ಟ್',
    passportCodeLabel: 'ಪಾಸ್‌ಪೋರ್ಟ್ ID',
    passportGradeNatural: 'ನೈಸರ್ಗಿಕ / ಸಿಂಪಡಣೆ ರಹಿತ',
    passportQtyLabel: 'ಲಾಟ್ ಪ್ರಮಾಣ',
    passportHarvestDateLabel: 'ಕೊಯ್ಲು ದಿನಾಂಕ',
    passportFarmerLabel: 'ರೈತರ ಹೆಸರು',
    passportVillageLabel: 'ಗ್ರಾಮ / ತೋಟದ ವಿಳಾಸ',
    passportPhoneOptionalLabel: 'ಸಂಪರ್ಕ ಫೋನ್ (ಐಚ್ಛಿಕ)',
    passportNotePlaceholder: 'ಬೆಳಗಿನ ತಾಜಾ ಕೊಯ್ಲು, ಆಯ್ದ ಕ್ರೇಟ್‌ಗಳು...',
    passportGenerateBtn: 'ಸುರಕ್ಷಿತ ಕೊಯ್ಲು QR ರಚಿಸಿ',
    passportSavedToast: 'ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಪಾಸ್‌ಪೋರ್ಟ್ QR ರಚಿಸಲಾಗಿದೆ.',
    passportCopiedToast: 'WhatsApp ಪರಿಶೀಲನೆ ಪಠ್ಯವನ್ನು ನಕಲಿಸಲಾಗಿದೆ.',
    passportEmptyTitle: 'ಇನ್ನೂ ಯಾವುದೇ ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಪಾಸ್‌ಪೋರ್ಟ್ ಇಲ್ಲ',
    passportEmptySub: 'ಖರೀದಿದಾರರ ವಿಶ್ವಾಸ ಹೆಚ್ಚಿಸಲು ನಿಮ್ಮ ಸ್ಪ್ರೇ PHI ದಾಖಲೆಗೆ ಜೋಡಿಸಲಾದ ಸ್ಕ್ಯಾನ್ ಮಾಡಬಹುದಾದ QR ಬ್ಯಾಡ್ಜ್ ರಚಿಸಿ.',
    passportPhiStatusLabel: 'PHI ಸುರಕ್ಷತಾ ಸ್ಥಿತಿ',
    passportLastSprayLabel: 'ಕೊನೆಯ ಸಿಂಪಡಣೆ',
    passportPhiPassedTitle: 'PHI ಪೂರ್ಣಗೊಂಡಿದೆ — ಕೊಯ್ಲಿಗೆ ಸುರಕ್ಷಿತ',
    passportPhiPassedShort: 'PHI ಸುರಕ್ಷಿತ',
    passportPhiPassedSub: 'ಕೊನೆಯ ಸಿಂಪಡಣೆ: {chemical} ({date}, {days} ದಿನಗಳ ಹಿಂದೆ). ಕಾಯುವ ಅವಧಿ ಮುಗಿದಿದೆ.',
    passportPhiNoSprayTitle: 'ರಾಸಾಯನಿಕ ಸಿಂಪಡಣೆ ದಾಖಲಾಗಿಲ್ಲ',
    passportPhiNoSprayShort: 'ಸಿಂಪಡಣೆ ಇಲ್ಲ',
    passportPhiNoSpraySub: 'ನಿಮ್ಮ ಸ್ಪ್ರೇ ಸುರಕ್ಷತಾ ದಾಖಲೆಯಲ್ಲಿ ಈ ಬೆಳೆಗೆ ಯಾವುದೇ ರಾಸಾಯನಿಕ ಸಿಂಪಡಣೆ ದಾಖಲಾಗಿಲ್ಲ.',
    passportPhiActiveTitle: 'ಎಚ್ಚರಿಕೆ: PHI ಕಾಯುವ ಅವಧಿ ಇನ್ನೂ ಚಾಲ್ತಿಯಲ್ಲಿದೆ',
    passportPhiActiveShort: 'PHI ಕಾಯುವಿಕೆ',
    passportPhiActiveBanner: 'ಎಚ್ಚರಿಕೆ: PHI ಕಾಯುವ ಅವಧಿ ಚಾಲ್ತಿಯಲ್ಲಿದೆ ({days} ದಿನ ಕಾಯಿರಿ)',
    passportPhiActiveSub: 'ಕೊನೆಯ ಸಿಂಪಡಣೆ: {chemical}. ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ದಿನಾಂಕ: {date}.',
    passportShowQrBtn: 'ಸ್ಕ್ಯಾನ್ ಮಾಡುವ QR ಕೋಡ್ ತೋರಿಸಿ',
    passportHideQrBtn: 'QR ಕೋಡ್ ಮರೆಮಾಡಿ',
    passportScanToVerify: 'ಕೊಯ್ಲು ಸುರಕ್ಷತೆ ಪರಿಶೀಲಿಸಲು QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ',
    passportCrateStickerHint: 'ಪ್ರಿಂಟ್ ಮಾಡಿ ಕ್ರೇಟ್ ಮೇಲೆ ಅಂಟಿಸಿ ಅಥವಾ WhatsApp ನಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳಿ',
    passportSharePdfBtn: 'ಕಾರ್ಡ್ / ಸ್ಟಿಕರ್ ಹಂಚಿಕೊಳ್ಳಿ (PDF)',
    passportCopyWaBtn: 'WhatsApp ಪಠ್ಯ ನಕಲಿಸಿ',
    passportPdfDialogTitle: 'ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಪಾಸ್‌ಪೋರ್ಟ್ PDF ಹಂಚಿಕೊಳ್ಳಿ',
    passportErrCrop: 'ದಯವಿಟ್ಟು ಬೆಳೆಯ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
    passportErrQty: 'ದಯವಿಟ್ಟು 0 ಗಿಂತ ಹೆಚ್ಚಿನ ಪ್ರಮಾಣವನ್ನು ನಮೂದಿಸಿ.',
    passportErrFarmer: 'ದಯವಿಟ್ಟು ರೈತರ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
    passportErrVillage: 'ದಯವಿಟ್ಟು ಗ್ರಾಮ ಅಥವಾ ತೋಟದ ವಿಳಾಸವನ್ನು ನಮೂದಿಸಿ.',
    sprayCreatePassportQrBtn: 'ಸುರಕ್ಷಿತ ಕೊಯ್ಲು QR ರಚಿಸಿ',

    // Phase 3 Sprint 24: Muddy-Hands Single-Sentence Voice Splitter
    muddyBtnTitle: 'ಧ್ವನಿ ತ್ವರಿತ ದಾಖಲೆ',
    muddyBtnSub: 'ಒಂದೇ ವಾಕ್ಯದಲ್ಲಿ ಕೂಲಿ, ಸಿಂಪಡಣೆ ಮತ್ತು ಖರ್ಚು ದಾಖಲಿಸಿ',
    muddyBtnSubShort: 'ಒಂದೇ ವಾಕ್ಯದ ದಾಖಲೆ',
    muddyTitle: 'ಧ್ವನಿ ತ್ವರಿತ ದಾಖಲೆ (ಮಡ್ಡಿ-ಹ್ಯಾಂಡ್ಸ್)',
    muddySubtitle: 'ಒಂದು ವಾಕ್ಯ ಹೇಳಿ — ಕೂಲಿ, ಸ್ಪ್ರೇ ಮತ್ತು ಖರ್ಚು ಸ್ವಯಂ ವಿಭಜನೆ',
    muddySelectVoiceLang: 'ಮಾತನಾಡುವ ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ (ಆ್ಯಪ್ ಭಾಷೆಯಿಂದ ಪ್ರತ್ಯೇಕ)',
    muddyTapToSpeak: 'ಮಾತನಾಡಲು ಒತ್ತಿ',
    muddyListeningStop: 'ಕೇಳುತ್ತಿದೆ... ನಿಲ್ಲಿಸಲು ಒತ್ತಿ',
    muddySpeakOneSentenceHint: 'ಕೂಲಿ, ಔಷಧಿ ಸಿಂಪಡಣೆ, ಖರೀದಿ ಅಥವಾ ಡೈರಿ ಟಿಪ್ಪಣಿ ಒಟ್ಟಿಗೆ ಹೇಳಿ',
    muddySpokenSentenceLabel: 'ಹೇಳಿದ ವಾಕ್ಯ (ತಿದ್ದುಪಡಿ ಮಾಡಬಹುದು)',
    muddyTryExampleBtn: 'ಉದಾಹರಣೆ ಪ್ರಯತ್ನಿಸಿ',
    muddyClearBtn: 'ತೆರವುಗೊಳಿಸಿ',
    muddyExampleEn: 'Paid Ramesh 500 coolie, sprayed Tomato 2 acres and bought fertilizer 1200',
    muddyExampleKn: 'ರಮೇಶ್ಗೆ 500 ರೂಪಾಯಿ ಕೂಲಿ ಕೊಟ್ಟೆ ಮತ್ತು ಟೊಮೆಟೊಗೆ ಔಷಧಿ ಹೊಡೆದೆ ಮತ್ತು ಗೊಬ್ಬರ 1200 ರೂಪಾಯಿ',
    muddyExampleHi: 'रमेश को 500 रुपये मजदूरी दी और टमाटर पर दवा छिड़की और खाद 1200 रुपये',
    muddyDetectedCount: 'ಉಳಿಸಲು ಸಿದ್ಧವಿರುವ {count} ದಾಖಲೆಗಳು ಪತ್ತೆಯಾಗಿವೆ',
    muddyEmptyTitle: 'ಮೇಲೆ ಒಂದು ವಾಕ್ಯ ಮಾತನಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ',
    muddyEmptySub: 'ಕೂಲಿ, ಸ್ಪ್ರೇ PHI, ಖರ್ಚು ಮತ್ತು ಡೈರಿ ಟಿಪ್ಪಣಿಗಳನ್ನು ವಿಭಜಿಸಲು "ಮತ್ತು", ಅಲ್ಪವಿರಾಮ ಅಥವಾ "and" ಬಳಸಿ.',
    muddyKindLabour: 'ಕೂಲಿ / ಕಾರ್ಮಿಕರು',
    muddyKindSpray: 'ಸ್ಪ್ರೇ PHI',
    muddyKindFinance: 'ಖರ್ಚು / ಆದಾಯ',
    muddyKindDiary: 'ಕೃಷಿ ಡೈರಿ',
    muddyAmountInrLabel: 'ಮೊತ್ತ (₹)',
    muddyWageTypeLabel: 'ಹಾಜರಾತಿ / ಪಾವತಿ ವಿಧ',
    muddyModeAdvance: 'ಮುಂಗಡ',
    muddyDiaryTitleLabel: 'ಚಟುವಟಿಕೆ ಶೀರ್ಷಿಕೆ',
    muddyDefaultSprayChem: 'ಸಿಂಪಡಣೆ ಔಷಧಿ',
    muddySaveAllBtn: 'ಎಲ್ಲಾ ({count}) ದಾಖಲೆಗಳನ್ನು ಉಳಿಸಿ',
    muddySavedAllToast: '{count} ಕೃಷಿ ದಾಖಲೆಗಳನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಉಳಿಸಲಾಗಿದೆ.',
    muddyErrEmpty: 'ಉಳಿಸುವ ಮೊದಲು ಕನಿಷ್ಠ ಒಂದು ಚಟುವಟಿಕೆಯನ್ನು ಮಾತನಾಡಿ ಅಥವಾ ನಮೂದಿಸಿ.',
    muddyErrWorkerName: 'ದಾಖಲೆ #{num}: ದಯವಿಟ್ಟು ಕಾರ್ಮಿಕರ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
    muddyErrCropName: 'ದಾಖಲೆ #{num}: ದಯವಿಟ್ಟು ಬೆಳೆಯ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
    muddyErrAmount: 'ದಾಖಲೆ #{num}: ದಯವಿಟ್ಟು ಸರಿಯಾದ ₹ ಮೊತ್ತ ನಮೂದಿಸಿ.',
    muddyErrTitle: 'ದಾಖಲೆ #{num}: ದಯವಿಟ್ಟು ಚಟುವಟಿಕೆಯ ಶೀರ್ಷಿಕೆ ನಮೂದಿಸಿ.',
  },
  hi: {
    brandName: 'बीएस वाणी', vaani: 'वाणी',
    tagline: 'हर खेत की कहानी, एक ही डायरी में',
    greeting: 'आपका खेत, आपकी कहानी।',
    intro: 'अपने रोज़ के कृषि कार्य, खर्च और मौसम के रिकॉर्ड एक जगह रखें।',
    addActivity: 'गतिविधि जोड़ें', activities: 'गतिविधियाँ', plots: 'खेत के हिस्से', season: 'वर्तमान सीज़न',
    recentActivities: 'हाल की गतिविधियाँ', viewAll: 'सभी देखें', noActivities: 'अभी कोई गतिविधि नहीं',
    startDiary: 'अपनी डायरी शुरू करने के लिए पहली कृषि गतिविधि जोड़ें।', farmerTools: 'किसान उपकरण',
    toolsComingSoon: 'मौसम सलाह, भूमि इकाई रूपांतरण और खेती के लाभ की योजना अगले चरण में जोड़ी जाएगी।',
    diary: 'खेत की डायरी', diarySubtitle: 'आपके खेत में होने वाले काम का सरल रिकॉर्ड।',
    home: 'होम', farm: 'खेत', records: 'रिकॉर्ड', more: 'और', myFarm: 'मेरा खेत',
    settingsSubtitle: 'भाषा और ऐप की प्राथमिकताएँ', language: 'ऐप की भाषा',
    privacyTitle: 'आपका डेटा, आपका नियंत्रण', privacyText: 'डायरी की प्रविष्टियाँ हमेशा पहले इसी डिवाइस पर सेव होती हैं और पूरी तरह ऑफ़लाइन काम करती हैं। साइन इन करना वैकल्पिक है और यह केवल आपके रिकॉर्ड को आपके अपने खाते में बैकअप करता है।',
    activityTitle: 'गतिविधि का नाम', activityPlaceholder: 'जैसे सोयाबीन के खेत में पानी दिया',
    category: 'गतिविधि का प्रकार', notes: 'नोट्स (वैकल्पिक)', notesPlaceholder: 'मात्रा, खर्च या अन्य जानकारी…',
    saveActivity: 'गतिविधि सेव करें', localNote: 'इसी डिवाइस पर सेव होगा, और साइन इन होने पर आपके खाते में बैकअप भी होगा।',
    requiredTitle: 'गतिविधि ज़रूरी है', enterActivity: 'आगे बढ़ने के लिए गतिविधि का नाम लिखें।',
    deleteEntry: 'गतिविधि हटाएँ?', deleteConfirm: 'यह गतिविधि इस डिवाइस से हट जाएगी।',
    cancel: 'रद्द करें', delete: 'हटाएँ',

    save: 'सेव करें', today: 'आज', invalidDate: 'सही तारीख़ YYYY-MM-DD रूप में लिखें।',
    requiredField: 'यह फ़ील्ड ज़रूरी है।',
    deleteConfirmGeneric: 'यह रिकॉर्ड इस डिवाइस से हट जाएगा।',
    editActivity: 'गतिविधि संपादित करें', noneOption: 'कोई नहीं',

    profileTab: 'प्रोफ़ाइल', plotsTab: 'खेत के हिस्से', cropsTab: 'फसलें',
    farmName: 'खेत का नाम', farmNamePlaceholder: 'जैसे ग्रीन वैली फ़ार्म',
    farmerName: 'किसान का नाम', farmerNamePlaceholder: 'जैसे रमेश कुमार',
    village: 'गाँव', villagePlaceholder: 'जैसे होसहल्ली',
    taluk: 'तालुका / तहसील', talukPlaceholder: 'जैसे नंजनगुड',
    district: 'ज़िला', districtPlaceholder: 'जैसे मैसूर',
    stateField: 'राज्य', statePlaceholder: 'जैसे कर्नाटक',
    totalArea: 'कुल भूमि क्षेत्रफल', unit: 'इकाई',
    profileIntro: 'यह जानकारी इसी डिवाइस पर रहती है और आपकी डायरी को निजी बनाने में मदद करती है।',

    addPlot: 'हिस्सा जोड़ें', editPlot: 'हिस्सा संपादित करें', plotName: 'हिस्से का नाम', plotNamePlaceholder: 'जैसे उत्तरी खेत',
    plotArea: 'क्षेत्रफल', noPlotsYet: 'अभी कोई हिस्सा नहीं', addFirstPlot: 'अपने खेत को दर्ज करने के लिए पहला हिस्सा जोड़ें।',
    deletePlot: 'हिस्सा हटाएँ?', noPlotLinked: 'कोई हिस्सा नहीं जोड़ा गया',

    addCrop: 'फसल जोड़ें', editCrop: 'फसल संपादित करें', cropName: 'फसल का नाम', cropNamePlaceholder: 'जैसे सोयाबीन',
    seasonField: 'सीज़न', linkToPlot: 'हिस्सा (वैकल्पिक)', linkToCrop: 'फसल (वैकल्पिक)',
    sowingDate: 'बुवाई की तारीख़', expectedHarvestDate: 'अनुमानित कटाई तारीख़ (वैकल्पिक)',
    noCropsYet: 'अभी कोई फसल नहीं', addFirstCrop: 'सीज़न दर्ज करने के लिए पहली फसल जोड़ें।',
    deleteCrop: 'फसल हटाएँ?', noCropLinked: 'कोई फसल नहीं जोड़ी गई',

    expenses: 'खर्च', income: 'आय', addExpense: 'खर्च जोड़ें', addIncome: 'आय जोड़ें',
    editExpense: 'खर्च संपादित करें', editIncome: 'आय संपादित करें', amount: 'राशि (₹)', amountPlaceholder: 'जैसे 1500',
    financeCategory: 'श्रेणी', financeDate: 'तारीख़', invalidAmount: 'शून्य से बड़ी सही राशि लिखें।',
    noExpensesYet: 'अभी कोई खर्च नहीं', addFirstExpense: 'खेती का खर्च दर्ज करने के लिए पहला खर्च जोड़ें।',
    noIncomeYet: 'अभी कोई आय नहीं', addFirstIncome: 'खेती की आय दर्ज करने के लिए पहली आय जोड़ें।',
    deleteExpense: 'खर्च हटाएँ?', deleteIncome: 'आय हटाएँ?',
    totalExpenses: 'कुल खर्च', totalIncome: 'कुल आय', netBalance: 'शुद्ध शेष',
    netBalanceNote: 'केवल दर्ज किए गए खर्च और आय से गणना की गई।',

    harvests: 'कटाई', addHarvest: 'कटाई जोड़ें', editHarvest: 'कटाई संपादित करें', harvestDate: 'कटाई की तारीख़',
    quantity: 'मात्रा', sellingPrice: 'प्रति इकाई बिक्री मूल्य (वैकल्पिक)', buyer: 'ख़रीदार (वैकल्पिक)',
    noHarvestsYet: 'अभी कोई कटाई दर्ज नहीं', addFirstHarvest: 'फसल कटने के बाद पहला कटाई रिकॉर्ड जोड़ें।',
    deleteHarvest: 'कटाई रिकॉर्ड हटाएँ?', totalValue: 'कुल मूल्य', valueNotRecorded: 'दर्ज नहीं',

    recordsOverviewTab: 'सारांश', financeTab: 'खर्च और आय', harvestsTab: 'कटाई',
    totalActivities: 'कुल गतिविधियाँ', seasonalHistory: 'सीज़न इतिहास', noDataYet: 'अभी कोई डेटा नहीं',

    backupRestore: 'रिपोर्ट निर्यात और पुनर्स्थापना',
    exportData: 'रिपोर्ट निर्यात और साझा करें',
    exportDescription: 'अपने खेत का सारांश, दैनिक कार्य, खर्च-आय, कटाई और फसल कैलेंडर की फ़ॉर्मेटेड PDF रिपोर्ट या Excel (.csv) शीट बनाएं और साझा करें।',
    shareBackup: 'रिपोर्ट निर्यात और साझा करें (PDF / Excel)', copyToClipboard: 'क्लिपबोर्ड पर कॉपी करें', copied: 'क्लिपबोर्ड पर कॉपी हो गया।',
    restoreData: 'बैकअप से पुनर्स्थापित करें',
    restoreDescription: 'पुनर्स्थापित करने से पहले पूर्वावलोकन के लिए नीचे पहले से निर्यात किया गया बैकअप पेस्ट करें।',
    pasteBackupPlaceholder: 'बैकअप टेक्स्ट यहाँ पेस्ट करें…',
    previewRestore: 'पुनर्स्थापना पूर्वावलोकन',
    restoreWarningTitle: 'सारा डेटा बदलें?',
    replaceDataWarning: 'यह इस डिवाइस के सारे मौजूदा डेटा को इस बैकअप की सामग्री से स्थायी रूप से बदल देगा। इसे पूर्ववत नहीं किया जा सकता।',
    recordsFoundInBackup: 'बैकअप में मिले रिकॉर्ड', currentRecordsOnDevice: 'इस डिवाइस पर मौजूदा रिकॉर्ड',
    invalidBackupFile: 'यह मान्य BhoomiShakti बैकअप नहीं लगता।', restoreSuccess: 'डेटा सफलतापूर्वक पुनर्स्थापित हुआ।',
    confirmRestore: 'बदलें और पुनर्स्थापित करें',

    account: 'खाता', accountIntro: 'अपने कृषि डेटा को क्लाउड पर बैकअप करने और दूसरे डिवाइस पर उपयोग करने के लिए साइन इन करें। ऐप ऑफ़लाइन भी काम करता रहेगा।',
    signedInAs: 'साइन इन है', signOut: 'साइन आउट',
    signIn: 'साइन इन', createAccount: 'खाता बनाएं', emailField: 'ईमेल', emailPlaceholder: 'you@example.com',
    passwordField: 'पासवर्ड', passwordPlaceholder: 'कम से कम 6 अक्षर', forgotPassword: 'पासवर्ड भूल गए?',
    resetPasswordSent: 'अगर इस ईमेल से खाता है, तो रीसेट लिंक भेज दिया गया है।',
    orDivider: 'या', continueWithGoogle: 'Google से जारी रखें',
    switchToSignIn: 'पहले से खाता है? साइन इन करें', switchToSignUp: 'खाता नहीं है? एक बनाएं',
    cloudSyncNotConfigured: 'इस ऐप के लिए क्लाउड सिंक अभी सेट नहीं है।',
    authErrorInvalidEmail: 'सही ईमेल पता लिखें।',
    authErrorEmailInUse: 'इस ईमेल से खाता पहले से मौजूद है। इसके बजाय साइन इन करें।',
    authErrorWeakPassword: 'कम से कम 6 अक्षरों का पासवर्ड चुनें।',
    authErrorWrongCredentials: 'ग़लत ईमेल या पासवर्ड।',
    authErrorTooManyRequests: 'बहुत ज़्यादा प्रयास हो गए। थोड़ी देर बाद फिर कोशिश करें।',
    authErrorUnauthorizedDomain: 'Firebase Auth सेटिंग्स में सत्यापन लिंक डोमेन अधिकृत नहीं है। Firebase Console के Authorized domains में इस डोमेन को जोड़ें और फिर प्रयास करें।',
    authErrorNetwork: 'नेटवर्क त्रुटि। अपना कनेक्शन जांचें और फिर कोशिश करें।',
    authErrorPopupClosed: 'साइन-इन रद्द कर दिया गया।',
    authErrorGeneric: 'कुछ गलत हो गया। कृपया फिर कोशिश करें।',
    authErrorGoogleNeedsDevBuild: 'इस डिवाइस पर Google साइन-इन के लिए ऐप की डेवलपमेंट बिल्ड चाहिए, Expo Go नहीं। यह अभी वेब वर्शन पर काम करता है।',

    claimLocalDataTitle: 'अपना मौजूदा डेटा उपयोग करें?',
    claimLocalDataMessage: 'साइन इन करने से पहले इस डिवाइस पर सेव किए गए कृषि रिकॉर्ड आपके पास हैं। क्या इन्हें अपने खाते में जोड़कर क्लाउड पर बैकअप करें?',
    claimLocalDataConfirm: 'हां, यह डेटा उपयोग करें', claimLocalDataSkip: 'नहीं, नए सिरे से शुरू करें',

    syncNow: 'अभी सिंक करें', syncing: 'सिंक हो रहा है…', syncSuccess: 'अप टू डेट', syncError: 'सिंक विफल, फिर कोशिश होगी',
    lastSynced: 'आख़िरी सिंक', neverSynced: 'कभी सिंक नहीं हुआ',
    syncDescription: 'आपके कृषि रिकॉर्ड आपके खाते में बैकअप हैं और किसी अन्य डिवाइस पर साइन इन करने पर उपलब्ध होंगे।',
    deleteAccount: 'खाता हटाएं',
    deleteAccountIntro: 'इससे आपका खाता, आपका क्लाउड बैकअप, और इस डिवाइस पर मौजूद आपके कृषि डेटा की प्रति स्थायी रूप से हट जाएगी। इसे पूर्ववत नहीं किया जा सकता।',
    deleteAccountWarning: 'आगे बढ़ने से पहले बैकअप निर्यात करने की सलाह दी जाती है।',
    deleteAccountExportFirst: 'पहले बैकअप निर्यात करें',
    deleteAccountExportButton: 'बैकअप निर्यात करें',
    deleteAccountPasswordPrompt: 'पुष्टि के लिए अपना पासवर्ड दर्ज करें।',
    deleteAccountConfirmField: 'वर्तमान पासवर्ड',
    deleteAccountConfirmButton: 'मेरा खाता स्थायी रूप से हटाएं',
    deleteAccountCancel: 'रद्द करें',
    deleteAccountStepReauth: 'आपकी पहचान की पुष्टि हो रही है…',
    deleteAccountStepCloud: 'आपका क्लाउड डेटा हटाया जा रहा है…',
    deleteAccountStepLocal: 'इस डिवाइस से डेटा हटाया जा रहा है…',
    deleteAccountStepAuth: 'आपका खाता हटाया जा रहा है…',
    deleteAccountSuccess: 'आपका खाता और डेटा हटा दिया गया है।',
    deleteAccountPartialFailure: 'कुछ चरण पूरे नहीं हुए। दोबारा प्रयास करना सुरक्षित है — जो पहले ही हट चुका है वह न तो दोहराया जाएगा न ही खोएगा।',
    deleteAccountNeedsPassword: 'आगे बढ़ने के लिए अपना पासवर्ड दर्ज करें।',
    deleteAccountGoogleNativeUnsupported: 'इस डिवाइस से Google खाता हटाना अभी समर्थित नहीं है। कृपया इस खाते को हटाने के लिए वेब ऐप का उपयोग करें।',
    deleteAccountDone: 'पूर्ण हुआ',
    deleteAccountExported: 'बैकअप निर्यात हो गया।',
    deleteAccountStepWaitingSync: 'आगे बढ़ने से पहले लंबित सिंक पूरा किया जा रहा है…',
    deleteAccountSyncBusy: 'सिंक पूरा होने में अपेक्षा से अधिक समय लग रहा है। कृपया कुछ देर बाद फिर से प्रयास करें।',
    deleteAccountStepLock: 'हटाने के लिए आपका खाता सुरक्षित किया जा रहा है…',

    workspaces: 'कार्यक्षेत्र',
    workspacesSubtitle: 'विभिन्न कृषि भूखंडों को अलग-अलग कार्यक्षेत्र के रूप में प्रबंधित करें।',
    addWorkspace: 'कार्यक्षेत्र जोड़ें',
    editWorkspace: 'कार्यक्षेत्र संपादित करें',
    workspaceName: 'कार्यक्षेत्र का नाम',
    workspaceNamePlaceholder: 'उदा. दक्षिण फ़ार्म / जैविक प्लॉट',
    defaultWorkspaceName: 'डिफ़ॉल्ट',
    exportSeasonReport: 'सीज़न रिपोर्ट निर्यात करें (PDF)',

    cropStageCalendarTitle: 'स्वचालित फसल विकास कैलेंडर',
    cropStageCalendarSubtitle: 'कार्यक्षेत्र-आधारित विकास चरण और कृषि संबंधी सुझाव',
    cropInputLabel: 'फसल का नाम',
    cropInputPlaceholder: 'अपनी फसल का नाम दर्ज करें (उदा. धान, गेहूं, कपास, मक्का…)',
    sowingDateLabel: 'बुआई की तारीख (YYYY-MM-DD)',
    quickPick: 'त्वरित चयन:',
    trackedInWorkspace: 'कार्यक्षेत्र में ट्रैक की जा रही फसलें:',
    newCropPlan: '＋ नई फसल',
    growthSchedule: 'विकास अनुसूची',
    activeNow: 'वर्तमान में सक्रिय',
    stageCompleted: 'पूर्ण हुआ',
    stageUpcoming: 'आगामी',
    irrigation: 'सिंचाई',
    fertilizerNutrition: 'उर्वरक एवं पोषण',
    trackingActive: '✓ इस कार्यक्षेत्र में ट्रैकिंग सक्रिय है',
    deleteSchedule: 'कैलेंडर हटाएं',
    deleteScheduleTitle: 'कैलेंडर हटाएं?',
    deleteScheduleConfirm: 'क्या आप {name} का विकास कैलेंडर हटाना चाहते हैं?',
    saveScheduleToWorkspace: 'कैलेंडर कार्यक्षेत्र में सहेजें',
    savingSchedule: 'सहेजा जा रहा है…',
    daysGrowth: 'कुल विकास दिवस',
    cropMatured: 'फसल परिपक्व हो गई',
    sowingInDays: 'बुआई में शेष दिन',
    stageLabel: 'चरण',
    stageGermination: 'अंकुरण',
    stageVegetative: 'वानस्पतिक वृद्धि',
    stageFlowering: 'फूल/फल बनना',
    stageHarvest: 'कटाई',
    voiceInputStart: 'आवाज से इनपुट शुरू करें',
    voiceInputStop: 'आवाज इनपुट रोकें',
    voiceListening: 'सुन रहे हैं… रोकने के लिए माइक दबाएं',
    voicePermissionDenied: 'माइक्रोफ़ोन की अनुमति अस्वीकृत है। वॉइस टाइपिंग के लिए सेटिंग्स में माइक्रोफ़ोन की अनुमति दें।',
    voiceExpoGoUnsupported: 'मोबाइल पर वॉइस टाइपिंग के लिए इंस्टॉल किया गया ऐप या डेवलपमेंट बिल्ड आवश्यक है (Expo Go में समर्थित नहीं है)।',
    voiceUnsupportedBrowser: 'इस ब्राउज़र में वॉइस टाइपिंग समर्थित नहीं है। कृपया Chrome या Edge का उपयोग करें या मैन्युअल रूप से टाइप करें।',
    voiceUnavailableDevice: 'इस डिवाइस पर स्पीच रिकग्निशन सेवा उपलब्ध नहीं है। कृपया Google Speech Services सक्षम करें।',
    voiceNoSpeech: 'कोई आवाज़ नहीं सुनाई दी। माइक दबाएं और स्पष्ट रूप से बोलें।',
    voiceNetworkError: 'वॉइस टाइपिंग के लिए इंटरनेट कनेक्शन या ऑफ़लाइन भाषा पैक आवश्यक है।',
    voiceErrorGeneric: 'वॉइस इनपुट अप्रत्याशित रूप से रुक गया। कृपया पुनः प्रयास करें।',
    farmerAccount: 'किसान खाता और क्लाउड सिंक',
    createFarmerAccount: 'किसान खाता बनाएं',
    villageOrFarm: 'गाँव / खेत का नाम',
    villageOrFarmPlaceholder: 'उदा: रामपुर, मण्ड्या',
    farmerNamePlaceholderInput: 'उदा: रमेश पाटिल',
    offlineNotice: 'आपकी डायरी 100% ऑफ़लाइन काम करती है। डेटा आपके फ़ोन के SQLite में सुरक्षित रहता है और इंटरनेट होने पर क्लाउड से सिंक हो जाता है।',
    farmerAccountSubtitle: 'अपनी डायरी की प्रविष्टियाँ, फसल कैलेंडर और कृषि डेटा को सुरक्षित क्लाउड पर बैकअप करें।',
    syncingWithCloud: 'आपके कृषि रिकॉर्ड को क्लाउड से सिंक किया जा रहा है…',
    syncedJustNow: 'अभी-अभी सिंक हुआ',
    syncFailed: 'क्लाउड सिंक पूरा नहीं हो सका। आपका स्थानीय डेटा पूरी तरह सुरक्षित है।',
    syncStatusActive: 'सक्रिय',
    syncStatusFailed: 'विफल',
    verificationEmailSent: 'सत्यापन ईमेल भेज दिया गया है। अपना इनबॉक्स या स्पैम फ़ोल्डर जांचें, फिर स्थिति रिफ़्रेश करें दबाएँ।',
    verificationEmailRateLimited: 'बहुत अधिक प्रयास हो गए हैं। दूसरा सत्यापन ईमेल मांगने से पहले कृपया कुछ मिनट प्रतीक्षा करें।',
    emailNotVerified: 'ईमेल अभी सत्यापित नहीं है',
    emailVerified: 'सत्यापित',
    resendVerificationEmail: 'सत्यापन ईमेल फिर से भेजें',
    resendVerificationCountdown: '{sec} सेकंड में फिर भेजें',
    refreshVerificationStatusBtn: 'स्थिति रिफ़्रेश करें',
    emailVerifiedRefreshedMsg: 'ईमेल सत्यापित हो गया! आपके खाते की स्थिति अपडेट हो गई है।',
    emailStillNotVerifiedMsg: 'ईमेल अभी सत्यापित नहीं हुआ है। अपने इनबॉक्स या स्पैम फ़ोल्डर में सत्यापन लिंक खोलें, फिर स्थिति रिफ़्रेश करें दबाएँ।',
    notificationsTitle: 'कृषि अनुस्मारक और सूचनाएं',
    notificationsSubtitle: 'फसल अवस्था की सुबह की सूचनाएं और दैनिक शाम की डायरी याद दिलाने वाले अलर्ट।',
    dailyReminder: 'दैनिक शाम 7:00 बजे डायरी अनुस्मारक',
    dailyReminderSubtitle: 'दिनभर की गतिविधियों, खर्चों और उपज को दर्ज करने के लिए हर शाम 7:00 बजे सूचना।',
    dailyReminderNotifTitle: 'दैनिक कृषि डायरी अनुस्मारक',
    dailyReminderNotifBody: 'आज के कृषि कार्य, खर्च और कटाई का विवरण अपनी डायरी में दर्ज करना न भूलें।',
    notificationPermissionDenied: 'नोटिफिकेशन अनुमति नहीं मिली। कृपया फ़ोन सेटिंग्स में इसे चालू करें।',
    cropMilestonesActive: 'फसल अवस्था के महत्वपूर्ण दिनों पर सुबह 7:00 बजे सूचनाएं निर्धारित की गई हैं।',
    alarmToneTitle: 'अलार्म टोन: फ़ार्म चाइम',
    alarmToneSubtitle: 'अपने फ़ोन की तेज़ अलार्म टोन चुनने के लिए अलार्म टोन चुनें दबाएं, या अंतर्निहित फ़ार्म चाइम सुनें।',
    chooseAlarmTone: 'अलार्म टोन चुनें',
    previewAlarmTone: 'टोन सुनें',
    alarmTonePreviewing: 'अलार्म टोन प्रीव्यू चालू किया गया — अपने फ़ोन की आवाज़ और वॉल्यूम जांचें!',
    alarmTonePreviewTitle: 'BS Vaani अलार्म टोन',
    alarmTonePreviewBody: 'फ़ार्म चाइम अलार्म प्रीव्यू। अपने फ़ोन की अलार्म टोन बदलने के लिए अलार्म टोन चुनें पर टैप करें।',
    morningWeatherAlert: 'सुबह मौसम और स्प्रे अलर्ट (सुबह 6:30 बजे)',
    morningWeatherAlertSubtitle: 'खेत में जाने से पहले हवा, बारिश की संभावना और सुरक्षित स्प्रे समय जांचने के लिए रोज़ सुबह 6:30 बजे अलर्ट।',
    morningWeatherAlertNotifTitle: 'सुबह का मौसम और स्प्रे अलर्ट',
    morningWeatherAlertNotifBody: 'खेत पर जाने से पहले BS Vaani में आज की हवा, बारिश और सुरक्षित स्प्रे समय जांचें।',

    daysCultivatedLabel: 'बुआई के बाद बीते दिन',
    daysCultivatedPlaceholder: 'उदा. 45',
    totalCropDaysLabel: 'कुल फसल अवधि (दिन)',
    totalCropDaysPlaceholder: 'उदा. 150 (5+ माह)',
    defaultDurationHint: 'सामान्य अवधि: {days} दिन',
    monthsApprox: '~{months} माह',
    popularCropsLabel: 'प्रमुख फसलें:',
    bsjdkSystemLabel: 'BSJDK पोषण एवं देखभाल',
    dayWord: 'दिन',
    dayShort: 'दि',
    daysRangeLabel: 'दिन',
    daysUnit: 'दिन',
    customCropDefault: 'अन्य फसल',

    interactiveHub: 'किसान केंद्र',
    toolWeather: 'मौसम',
    toolLandUnit: 'भूमि इकाई',
    toolProfitPlanner: 'लाभ योजना',
    weatherHumidity: 'नमी',
    weatherWind: 'हवा गति',
    weatherRainChance: 'बारिश संभावना',
    weatherHighLow: 'अधिकतम {high}° / न्यूनतम {low}°',
    weatherKmhUnit: 'किमी/घं',
    weatherActivePlots: 'सक्रिय खेत',
    weatherSprayAdvisoryTitle: 'छिड़काव एवं कृषि सलाह',
    weatherIrrigationAdvisoryTitle: 'सिंचाई सलाह',
    weatherUpdating: 'ताज़ा मौसम प्राप्त किया जा रहा है…',
    weatherRefresh: 'रिफ़्रेश करें',
    weatherUseGps: 'GPS उपयोग करें',
    weatherSearchPlaceholder: 'गाँव / ज़िला (जैसे मण्ड्या)',
    weatherSearchBtn: 'खोजें',
    weatherLastUpdated: 'आख़िरी अपडेट',
    weatherOfflineCached: 'ऑफ़लाइन — सहेजा गया मौसम',
    weatherNoData: 'ताज़ा मौसम देखने के लिए इंटरनेट से जुड़ें या अपना गाँव/ज़िला दर्ज करें।',
    weatherGpsFallbackNotice: 'लोकेशन अनुमति नहीं मिली — आपके खेत के क्षेत्र का मौसम दिखाया जा रहा है।',
    weatherLocationNotFound: 'उस क्षेत्र का मौसम नहीं मिला। ज़िले का नाम लिखकर देखें।',
    weatherClear: 'साफ़ आसमान',
    weatherMainlyClear: 'लगभग साफ़',
    weatherPartlyCloudy: 'आंशिक बादल',
    weatherOvercast: 'घने बादल',
    weatherFoggy: 'कोहरा / धुंध',
    weatherDrizzle: 'हल्की बूंदाबांदी',
    weatherRain: 'बारिश',
    weatherHeavyRain: 'तेज़ बारिश',
    weatherShowers: 'बौछारें',
    weatherThunderstorm: 'आंधी-तूफ़ान',
    weatherSprayAvoidRain: 'बारिश या बारिश की उच्च संभावना के कारण आज BSJDK पत्तियों पर छिड़काव या जैव-घोल न छिड़कें।',
    weatherSprayAvoidWind: 'हवा तेज़ है (≥18 किमी/घं) — छिड़काव बहने से बचाने के लिए अभी स्प्रे न करें। शांत सुबह या शाम की प्रतीक्षा करें।',
    weatherSprayHotDry: 'गर्म और शुष्क मौसम है — पत्तियों को झुलसने से बचाने के लिए दोपहर में छिड़काव न करें। सुबह 9 बजे से पहले करें।',
    weatherSprayHighHumidity: 'अधिक नमी (≥85%) — घनी फसलों में फफूंद रोग की जांच करें और हवा का प्रवाह बनाए रखें।',
    weatherSprayOptimal: 'शांत हवा और अनुकूल मौसम — BSJDK जीवधारा पर्ण छिड़काव और निराई-गुड़ाई के लिए उत्तम समय है।',
    weatherIrrigRainExpected: 'बारिश की संभावना है या हो रही है — निर्धारित सिंचाई रोक दें और खेत से पानी निकलने की नालियां साफ़ रखें।',
    weatherIrrigWindy: 'हवा मध्यम तेज़ है — वाष्पीकरण कम करने के लिए सुबह जल्दी टपक या नाली से सिंचाई करें।',
    weatherIrrigHotDry: 'तेज़ गर्मी और वाष्पीकरण — शाम या सुबह हल्की सिंचाई दें और मिट्टी में मल्चिंग बनाए रखें।',
    weatherIrrigHighHumidity: 'नमी अधिक है — सिंचाई का अंतराल बढ़ाएं और जड़ों के पास जलभराव न होने दें।',
    weatherIrrigOptimal: 'संतुलित मौसम — तय अनुसूची के अनुसार चरणबद्ध सिंचाई और BSJDK नमी संरक्षण जारी रखें।',
    landConverterDesc: 'क्षेत्रीय और मानक इकाइयों के बीच भूमि माप को तुरंत बदलें।',
    enterArea: 'क्षेत्रफल दर्ज करें',
    selectUnit: 'इकाई चुनें',
    profitPlannerDesc: 'अपनी उपज से अनुमानित आय, खर्च और शुद्ध लाभ की गणना करें।',
    expectedYieldKg: 'अनुमानित उपज (किलो)',
    pricePerKg: 'प्रति किलो मूल्य (₹)',
    estimatedExpensesLabel: 'अनुमानित खर्च (₹)',
    projectedRevenue: 'अनुमानित आय',
    estimatedExpensesSummary: 'अनुमानित खर्च',
    netProjectedProfit: 'अनुमानित शुद्ध लाभ',
    netProjectedLoss: 'अनुमानित शुद्ध हानि',
    profitMargin: 'लाभ प्रतिशत',
    vaultTitle: 'रसीद और मिट्टी रिपोर्ट वॉल्ट',
    vaultSubtitle: 'बिल, मंडी पर्ची और मिट्टी जांच रिपोर्ट का कार्यक्षेत्र-आधारित संग्रह',
    vaultTakePhoto: 'फ़ोटो खींचें',
    vaultUploadGallery: 'गैलरी से चुनें',
    vaultFilterAll: 'सभी',
    vaultCatFertilizerBill: 'खाद बिल',
    vaultCatMandiSlip: 'मंडी पर्ची',
    vaultCatSoilReport: 'मिट्टी रिपोर्ट',
    vaultCatOther: 'अन्य',
    vaultEmptyTitle: 'कोई दस्तावेज़ सहेजा नहीं गया',
    vaultEmptyAll: 'इस कार्यक्षेत्र में सुरक्षित रखने के लिए खाद बिल या मिट्टी रिपोर्ट की फ़ोटो लें।',
    vaultEmptyCategory: '"{category}" श्रेणी में कोई दस्तावेज़ नहीं है।',
    vaultSaveModalTitle: 'वॉल्ट में दस्तावेज़ सहेजें',
    vaultDocTitleLabel: 'दस्तावेज़ का शीर्षक *',
    vaultDocTitlePlaceholder: 'उदा. BSJDK / कृषि बिल - मई 2026',
    vaultCategoryLabel: 'श्रेणी *',
    vaultSaveBtn: 'वॉल्ट में सहेजें',
    vaultSavingBtn: 'सहेजा जा रहा है…',
    vaultPermRequiredTitle: 'अनुमति आवश्यक है',
    vaultCameraPermMsg: 'बिल और मिट्टी रिपोर्ट की फ़ोटो लेने के लिए कैमरा अनुमति आवश्यक है।',
    vaultGalleryPermMsg: 'बिल और मिट्टी रिपोर्ट चुनने के लिए गैलरी अनुमति आवश्यक है।',
    vaultCameraErrorTitle: 'कैमरा त्रुटि',
    vaultCameraErrorMsg: 'कैमरा नहीं खुल सका। कृपया फिर से प्रयास करें।',
    vaultGalleryErrorTitle: 'गैलरी त्रुटि',
    vaultGalleryErrorMsg: 'गैलरी नहीं खुल सकी। कृपया फिर से प्रयास करें।',
    vaultTitleRequiredTitle: 'शीर्षक आवश्यक है',
    vaultTitleRequiredMsg: 'कृपया इस दस्तावेज़ के लिए शीर्षक या विवरण दर्ज करें।',
    vaultSaveErrorTitle: 'सहेजने में त्रुटि',
    vaultSaveErrorMsg: 'दस्तावेज़ वॉल्ट में सहेजा नहीं जा सका। कृपया फिर से प्रयास करें।',
    vaultDeleteTitle: 'दस्तावेज़ हटाएं',
    vaultDeleteConfirm: 'क्या आप "{title}" को हटाना चाहते हैं? इससे फ़ोटो और रिकॉर्ड स्थायी रूप से हट जाएंगे।',

    exportShareReportTitle: 'कृषि रिपोर्ट निर्यात एवं साझा करें',
    exportShareReportSubtitle: 'WhatsApp, ईमेल या Google Drive पर दैनिक या सीज़न की रिपोर्ट साझा करें।',
    exportReportButton: 'रिपोर्ट निर्यात करें',
    exportPdfReport: 'PDF रिपोर्ट निर्यात करें',
    exportPdfReportDesc: 'आय, खर्च, दैनिक कार्य, कटाई और फसल अवस्थाओं की सुंदर PDF रिपोर्ट।',
    exportCsvReport: 'Excel (.csv) शीट निर्यात करें',
    exportCsvReportDesc: 'Microsoft Excel और Google Sheets में खुलने वाली स्प्रेडशीट।',
    exportGeneratingPdf: 'PDF रिपोर्ट तैयार हो रही है…',
    exportGeneratingCsv: 'Excel (.csv) शीट तैयार हो रही है…',
    exportSuccessPdf: 'PDF रिपोर्ट साझा करने के लिए तैयार है।',
    exportSuccessCsv: 'Excel (.csv) शीट साझा करने के लिए तैयार है।',
    exportErrorGeneric: 'रिपोर्ट निर्यात नहीं हो सकी। कृपया फिर से प्रयास करें।',
    exportSharingUnavailable: 'इस डिवाइस पर फ़ाइल साझा करने की सुविधा उपलब्ध नहीं है।',
    sharePdfDialogTitle: 'BS Vaani (भूमि शक्ति) PDF रिपोर्ट साझा करें',
    shareCsvDialogTitle: 'BS Vaani (भूमि शक्ति) Excel (.csv) शीट साझा करें',
    reportSummaryHeading: 'खेत सारांश एवं वित्तीय विवरण',
    reportFinanceHeading: 'आय और खर्च',
    reportHarvestsHeading: 'कटाई रिकॉर्ड',
    reportActivitiesHeading: 'दैनिक कृषि गतिविधियाँ',
    reportCropSchedulesHeading: 'स्वचालित फसल विकास अनुसूची',
    reportGeneratedOn: 'निर्माण तिथि',
    reportNoRecords: 'अभी कोई रिकॉर्ड दर्ज नहीं है।',
    reportWorkspaceLabel: 'कार्यक्षेत्र',

    marketTab: 'मंडी',
    dailyMarket: 'दैनिक मंडी',
    dailyMarketSubtitle: 'सुबह की मंडी बिक्री, सब्ज़ी बॉक्स, खर्च और शुद्ध लाभ दर्ज करें।',
    newMarketRecord: 'नया मंडी रिकॉर्ड',
    editMarketRecord: 'मंडी रिकॉर्ड संपादित करें',
    deleteMarketRecord: 'मंडी रिकॉर्ड हटाएँ?',
    noMarketRecordsYet: 'अभी कोई मंडी रिकॉर्ड नहीं',
    addFirstMarketRecord: 'आज के सब्ज़ी बॉक्स, मंडी खर्च और शुद्ध लाभ दर्ज करने के लिए "+ नया मंडी रिकॉर्ड" दबाएं।',
    liveClockLabel: 'लाइव',
    marketGrossIncome: 'कुल आय',
    marketTotalExpenses: 'मंडी खर्च',
    marketNetProfit: 'शुद्ध लाभ',
    marketNetLoss: 'शुद्ध हानि',
    pendingBaaki: 'बकाया राशि',
    pendingCrates: 'बकाया क्रेट',
    cratesPendingBadge: '{count} क्रेट बकाया',
    boxesCountLabel: '{count} आइटम',
    marketLocationHeading: 'मंडी स्थान और समय',
    marketNameLabel: 'मंडी / APMC का नाम',
    marketNamePlaceholder: 'जैसे केआर मार्केट / APMC यार्ड',
    marketDateLabel: 'मंडी की तारीख़',
    marketTimeLabel: 'मंडी समय (24घं)',
    timeNowBtn: 'अभी',
    invalidTime: 'सही समय HH:MM (00:00–23:59) रूप में लिखें।',
    vegetableBoxesHeading: 'सब्ज़ी बॉक्स',
    addVegetableBox: 'सब्ज़ी बॉक्स जोड़ें',
    quickAddVegetables: 'जल्दी जोड़ने के लिए टैप करें:',
    vegetableNameLabel: 'सब्ज़ी का नाम',
    vegetableNamePlaceholder: 'जैसे टमाटर, बीन्स, मिर्च…',
    gradeOptionalLabel: 'ग्रेड (वैकल्पिक)',
    gradePlaceholder: 'जैसे ग्रेड A / देसी',
    weightPerUnitLabel: 'वज़न/इकाई किलो (वैक.)',
    ratePerUnitLabel: 'दर / इकाई (₹)',
    lineTotalLabel: 'कुल राशि',
    removeItem: 'हटाएँ',
    atLeastOneVegetable: 'नाम के साथ कम से कम एक सब्ज़ी बॉक्स जोड़ें।',
    marketExpensesHeading: 'मंडी खर्च',
    addCustomExpense: 'अन्य खर्च जोड़ें',
    expenseLabelPlaceholder: 'जैसे प्रवेश शुल्क, कांटा पर्ची…',
    expenseCommissionPreset: 'मंडी कमीशन / दलाली',
    expenseTransportPreset: 'भाड़ा / टेम्पो',
    expenseHamaliPreset: 'हमाली / उतराई',
    expenseCrateRentPreset: 'क्रेट किराया',
    expensePercentToggle: '% कुल आय का',
    expenseFlatToggle: 'निश्चित ₹',
    expensePercentPlaceholder: 'जैसे 8',
    settlementHeading: 'भुगतान, क्रेट और पट्टी फ़ोटो',
    paymentStatusLabel: 'भुगतान स्थिति',
    pendingAmountLabel: 'बकाया राशि (₹)',
    agentNameLabel: 'आढ़तिया / ख़रीदार का नाम (वैकल्पिक)',
    agentNamePlaceholder: 'जैसे श्री लक्ष्मी ट्रेडर्स',
    cratesSentLabel: 'भेजे गए क्रेट',
    cratesReturnedLabel: 'वापस मिले क्रेट',
    attachPattiPhoto: 'पट्टी फ़ोटो जोड़ें (वैकल्पिक)',
    pattiCameraBtn: 'कैमरा',
    pattiGalleryBtn: 'गैलरी',
    removePattiPhoto: 'फ़ोटो हटाएँ',
    darkSlipModeOn: 'डार्क स्लिप',
    darkSlipModeOff: 'लाइट स्लिप',
    exportMarketLedgerCsv: 'लेजर निर्यात (Excel/CSV)',
    exportPattiPdf: 'PDF पट्टी',
    exportDayCsv: 'Excel (.csv)',
    marketPattiTitle: 'दैनिक मंडी पट्टी',
    marketPattiFooter: 'भूमि शक्ति दैनिक मंडी लेजर · bhoomishakti.in',
    shareMarketPdfDialog: 'भूमि शक्ति मंडी पट्टी (PDF) साझा करें',
    shareMarketCsvDialog: 'भूमि शक्ति मंडी शीट (Excel/CSV) साझा करें',
    marketExportNoRecords: 'निर्यात करने के लिए अभी कोई मंडी रिकॉर्ड नहीं है।',
    mandiAlarmTitle: 'मंडी सुबह का अलार्म',
    mandiAlarmSubtitle: 'सुबह जल्दी मंडी लोडिंग और यात्रा से पहले तेज़ दैनिक अलार्म।',
    mandiAlarmTimeLabel: 'अलार्म का समय',
    mandiAlarmCustomTimePlaceholder: 'HH:MM (जैसे 03:15)',
    mandiAlarmSetTimeBtn: 'समय सेट करें',
    mandiAlarmNotifTitle: 'मंडी सुबह का अलार्म',
    mandiAlarmNotifBody: 'सुबह की मंडी की तैयारी का समय! आज के सब्ज़ी बॉक्स दर्ज करने के लिए BS Vaani खोलें।',
    mandiAlarmScheduledNote: 'रोज़ {time} पर निर्धारित',

    driveCardTitle: 'मेरा Google Drive बैकअप (15 GB मुफ़्त)',
    driveCardSubtitle: 'अपनी पूरी डायरी का निजी बैकअप अपने Google Drive पर रखें और मंडी पट्टियाँ "BS Diary" फ़ोल्डर में सहेजें।',
    driveConnectBtn: 'Google Drive जोड़ें',
    driveReconnectBtn: 'फिर से जोड़ें',
    driveDisconnectBtn: 'डिस्कनेक्ट करें',
    driveConnectedBadge: 'जुड़ा हुआ',
    driveConnectedAs: 'Google Drive से जुड़ा है',
    driveLastBackup: 'आख़िरी Drive बैकअप',
    driveNeverBackedUp: 'अभी तक Drive पर बैकअप नहीं हुआ',
    driveBackupNowBtn: 'अभी मेरे Drive पर बैकअप करें',
    driveBackingUp: 'Google Drive पर बैकअप हो रहा है…',
    driveBackupSuccess: '{count} कार्यक्षेत्र का बैकअप आपके Google Drive पर सुरक्षित हो गया।',
    driveRestoreBtn: 'मेरे Drive से पुनर्स्थापित करें',
    driveCheckingBackup: 'Google Drive बैकअप जाँचा जा रहा है…',
    driveRestoreNewerWarning: 'ध्यान दें: इस डिवाइस पर Drive बैकअप से नए बदलाव मौजूद हैं। पुनर्स्थापित करने से पहले जांच लें।',
    saveToMyDrive: 'मेरे Drive में सहेजें',
    savingToDrive: 'Drive में सहेजा जा रहा है…',
    savedToDriveSuccess: 'आपके Google Drive के "BS Diary" फ़ोल्डर में सहेजा गया।',
    saveReportToDriveDesc: 'इस कृषि रिपोर्ट को सीधे अपने Google Drive के "BS Diary" फ़ोल्डर में सहेजें।',
    driveErrorNotConfigured: 'इस ऐप बिल्ड में Google Drive OAuth क्लाइंट आईडी अभी सेट नहीं हैं।',
    driveErrorNotConnected: 'Drive बैकअप और सहेजने के लिए पहले अपना Google Drive जोड़ें।',
    driveErrorTokenExpired: 'आपका Google Drive सत्र समाप्त हो गया है। फिर से साइन इन करने के लिए Google Drive जोड़ें दबाएं।',
    driveErrorQuotaExceeded: 'आपका 15 GB Google Drive स्टोरेज भर गया है। आपके रिकॉर्ड इस फ़ोन में पूरी तरह सुरक्षित हैं।',
    driveErrorNetwork: 'इंटरनेट कनेक्शन नहीं है। ऑनलाइन आने तक आपके रिकॉर्ड इस फ़ोन में सुरक्षित रहेंगे।',
    driveErrorNoBackup: 'इस कार्यक्षेत्र के लिए आपके Google Drive में कोई बैकअप फ़ाइल नहीं मिली।',
    driveErrorInvalidBackup: 'Google Drive की बैकअप फ़ाइल पढ़ी नहीं जा सकी।',
    driveErrorCancelled: 'Google Drive साइन-इन रद्द कर दिया गया।',
    driveErrorGeneric: 'Google Drive साइन-इन या सिंक विफल रहा',
    driveErrorPopupBlocked: 'ब्राउज़र ने Google साइन-इन पॉपअप को रोक दिया। इस साइट के लिए पॉपअप की अनुमति दें और फिर प्रयास करें।',
    driveErrorRedirectMismatch: 'OAuth redirect_uri_mismatch: Google Cloud Console के Authorized redirect URIs में यह सटीक URL जोड़ें',
    driveErrorAccessDenied: 'Google Drive अनुमति अस्वीकार कर दी गई। Drive अनुमति स्वीकार करें, या Google Cloud OAuth Consent Screen के Test Users में अपना ईमेल जोड़ें।',
    driveErrorMissingWebClientId: 'आपके ऐप एनवायरनमेंट कॉन्फ़िगरेशन में EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID मौजूद नहीं है।',
    driveErrorMissingAndroidClientId: 'आपके ऐप बिल्ड कॉन्फ़िगरेशन में EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID मौजूद नहीं है।',
    driveErrorMissingIosClientId: 'आपके ऐप बिल्ड कॉन्फ़िगरेशन में EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID मौजूद नहीं है।',
    driveErrorRequestNotReady: 'Google साइन-इन अभी शुरू हो रहा है। कृपया एक क्षण रुकें और फिर प्रयास करें।',
    driveErrorAuthPopupLocked: 'एक अन्य Google साइन-इन विंडो पहले से खुली है। पहले उसे पूरा करें या बंद करें।',

    vaultCatWarrantySlip: 'वारंटी पर्ची',
    warrantyItemNameLabel: 'उपकरण / वस्तु का नाम',
    warrantyItemNamePlaceholder: 'जैसे बोरवेल मोटर, बैटरी स्प्रेयर, ट्रैक्टर…',
    warrantyExpiryDateLabel: 'वारंटी समाप्ति तिथि (YYYY-MM-DD)',
    warrantyQuickDurationLabel: 'त्वरित वारंटी अवधि:',
    warrantyAlertBeforeLabel: 'समाप्ति अलार्म अनुस्मारक',
    warrantyAlertSameDay: 'उसी दिन',
    warrantyAlert3Days: '3 दिन पहले',
    warrantyAlert7Days: '7 दिन पहले',
    warrantyAlert15Days: '15 दिन पहले',
    warrantyInvalidExpiryMsg: 'कृपया सही वारंटी समाप्ति तिथि YYYY-MM-DD रूप में दर्ज करें।',
    warrantyExpiresInDays: '{days} दिन में समाप्त',
    warrantyExpiringToday: 'आज समाप्त हो रही है',
    warrantyExpired: 'समाप्त हो चुकी है',
    warrantyExpiryNotifTitle: 'वारंटी आज समाप्त · BS Vaani',
    warrantyExpiryNotifBody: '{item} की वारंटी आज ({date}) समाप्त हो रही है। पर्ची देखने के लिए BS Vaani वॉल्ट खोलें।',
    warrantyPreExpiryNotifTitle: 'वारंटी {days} दिन में समाप्त · BS Vaani',
    warrantyPreExpiryNotifBody: '{item} की वारंटी {date} को समाप्त हो रही है ({days} दिन शेष)। BS Vaani वॉल्ट में पर्ची देखें।',
    alarmTroubleshootHint: 'सुझाव: अलार्म की तेज़ आवाज़ और वाइब्रेशन के लिए फ़ोन का अलार्म वॉल्यूम बढ़ाएं और Android सेटिंग्स में BS Vaani सूचनाएं चालू रखें।',

    marketSlipRefLabel: 'पर्ची सं.',
    marketViewDailySlips: 'दैनिक पर्चियाँ',
    marketViewByBuyerMarket: 'मंडी / ख़रीदार अनुसार',
    unnamedMarketOrBuyer: 'सामान्य मंडी / सीधी बिक्री',
    tripsCountLabel: '{count} फेरे',
    tripSingleLabel: '1 फेरा',
    unitsCountLabel: '{count} बॉक्स/इकाई',
    latestTripLabel: 'आख़िरी फेरा',
    marketSummaryCsvHeading: 'मंडी / ख़रीदार अनुसार सारांश',
    tripsColumnLabel: 'फेरे',
    totalUnitsColumnLabel: 'कुल बॉक्स/इकाई',
    shareAppTitle: 'BS Vaani साझा करें',
    shareAppSubtitle: 'दैनिक कृषि कार्य, मंडी पट्टी और फसल विकास को ऑफ़लाइन दर्ज करने के लिए अन्य किसान भाइयों को आमंत्रित करें।',
    shareAppBtn: 'BS Vaani साझा करें',
    shareAppCopyBtn: 'संदेश कॉपी करें',
    shareAppCopied: 'साझा करने का संदेश क्लिपबोर्ड पर कॉपी हो गया।',
    shareAppMessage: 'भूमि शक्ति BS Vaani — रोज़ के कृषि कार्य, मंडी बिक्री पट्टी, फसल अवस्था और खर्च को ऑफ़लाइन दर्ज करें।\nऐप खोलें: https://app.bhoomishakti.in\nवेबसाइट: https://www.bhoomishakti.in/',

    customItemsNoteLabel: 'अतिरिक्त वस्तुएँ / कस्टम विवरण (वैकल्पिक)',
    customItemsNotePlaceholder: 'जैसे 2 बोरी खुली मिर्च, सैंपल क्रेट, मिक्स लॉट विवरण…',
    buyerMarketerSectionHeading: 'ख़रीदार / मार्केटर आय और खर्च (वैकल्पिक)',
    buyerMarketerSectionHint: 'व्यापारियों, आढ़तियों या मार्केटर के लिए इस पर्ची का अपना लाभ-खर्च दर्ज करने हेतु (वैकल्पिक)।',
    buyerIncomeLabel: 'ख़रीदार/मार्केटर आय (₹)',
    buyerExpenseLabel: 'ख़रीदार/मार्केटर खर्च (₹)',
    buyerMarketerNetLabel: 'ख़रीदार/मार्केटर शुद्ध',
    settledAmountLabel: 'चुकाई गई राशि (₹)',
    settledAmountShort: 'चुकाया गया',
    fillPendingBalanceBtn: 'बकाया भरें',

    quickBillBtn: 'क्विक बिल POS',
    quickBillTitle: 'त्वरित ग्राहक बिल',
    quickBillSubtitle: 'टाइप या आवाज़ से वस्तुएँ जोड़ें, फिर भुगतान और PDF बिल QR दिखाएँ।',
    customerNameOptionalLabel: 'ग्राहक का नाम (वैकल्पिक)',
    customerNamePlaceholder: 'जैसे सुरेश / सीधे ग्राहक',
    billItemsHeading: 'वस्तुएँ',
    addBillItemBtn: 'वस्तु जोड़ें',
    billItemNamePlaceholder: 'वस्तु का नाम (जैसे टमाटर)',
    billItemPricePlaceholder: 'कीमत ₹',
    billTotalPriceLabel: 'कुल राशि',
    showPaymentAndBillQrBtn: 'भुगतान और बिल QR दिखाएँ',
    billAtLeastOneItemError: 'कृपया नाम या कीमत के साथ कम से कम एक वस्तु जोड़ें।',
    billInvalidPriceError: 'भुगतान QR बनाने के लिए 0 से अधिक सही कीमत दर्ज करें।',
    billQrModalTitle: 'ग्राहक भुगतान एवं बिल QR',
    billQrTabPayUpi: 'भुगतान {amount} (UPI QR)',
    billQrTabPdfBill: 'ग्राहक PDF बिल QR',
    billQrDynamicUpiOption: 'डायनामिक UPI',
    billQrScannerOption: 'स्कैनर {num}',
    billQrScanToPayHint: 'ग्राहक सटीक राशि के भुगतान के लिए PhonePe, GPay, Paytm या किसी भी UPI ऐप से स्कैन कर सकते हैं।',
    billQrUpiNotConfigured: 'और → मालिक भुगतान सेटअप में अपनी UPI ID जोड़ें या भुगतान स्कैनर अपलोड करें।',
    billQrPdfHint: 'ग्राहक Google Lens या फ़ोन कैमरे से स्कैन करके तुरंत PDF बिल देख और डाउनलोड कर सकते हैं।',
    billQrKeepOpenHint: 'जब तक आप भुगतान पूर्ण / बंद करें या बिल रद्द करें नहीं दबाते, यह स्क्रीन खुली रहेगी।',
    billPaymentDoneCloseBtn: 'भुगतान पूर्ण / बंद करें',
    billCancelBtn: 'बिल रद्द करें',
    billPaidSuccessToast: 'बिल भुगतान के रूप में दर्ज हुआ। अगले ग्राहक के लिए तैयार।',
    billNumberLabel: 'बिल सं.',
    recentBillsHeading: 'हाल के ग्राहक बिल',
    billStatusPaid: 'भुगतान पूर्ण',
    billStatusPending: 'बकाया',
    billStatusCancelled: 'रद्द',
    paymentSetupTitle: 'मालिक भुगतान और स्कैनर सेटअप',
    paymentSetupSubtitle: 'क्विक ग्राहक बिलिंग के लिए अधिकतम 3 भुगतान QR स्कैनर अपलोड करें और अपनी UPI ID दर्ज करें।',
    paymentScannersHeading: 'भुगतान QR स्कैनर (अधिकतम 3)',
    paymentScannerSlotLabel: 'स्कैनर {num}',
    paymentScannerUploadBtn: 'अपलोड',
    paymentScannerReplaceBtn: 'बदलें',
    paymentScannerRemoveBtn: 'हटाएँ',
    ownerUpiIdLabel: 'मालिक की UPI ID',
    ownerUpiIdPlaceholder: 'जैसे farmname@upi',
    savePaymentSetupBtn: 'भुगतान सेटअप सेव करें',
    paymentSetupSavedMsg: 'भुगतान सेटिंग्स इस डिवाइस पर सेव हो गईं।',
    webReceiptTitle: 'BS Vaani ग्राहक बिल',
    webReceiptShopLabel: 'दुकान / खेत',
    webReceiptCustomerLabel: 'ग्राहक',
    webReceiptDateLabel: 'तारीख़',
    webReceiptItemCol: 'वस्तु',
    webReceiptQtyCol: 'मात्रा',
    webReceiptPriceCol: 'कीमत',
    webReceiptGrandTotal: 'कुल योग',
    webReceiptDownloadPdfBtn: 'PDF बिल डाउनलोड करें',
    webReceiptOpenAppBtn: 'BS Vaani ऐप खोलें',
    webReceiptPoweredBy: 'BS Vaani · भूमि शक्ति द्वारा निर्मित',
    webReceiptInvalidMsg: 'यह बिल लिंक अधूरा या अमान्य है।',

    billDiscountHeading: 'शाम क्लियरेंस / त्वरित छूट',
    billDiscountNone: 'कोई छूट नहीं',
    billDiscount10Off: '10% छूट',
    billDiscount20Off: '20% छूट',
    billDiscountFlatOff: 'सीधी ₹ छूट',
    billDiscountFlatPlaceholder: '₹ छूट दर्ज करें',
    billSubtotalLabel: 'वस्तुओं का उप-योग',
    billClearanceSavingsLabel: 'क्लियरेंस छूट',
    billProduceTotalLabel: 'उपज शुद्ध राशि',
    billDepositToggleHeading: 'बोरी / क्रेट जमा राशि (वैकल्पिक)',
    billDepositSeparateHint: 'उपज के लाभ से अलग दर्ज होता है; वापस लौटाने पर पूरा रिफंड।',
    billContainerGunnyBag: 'बोरी',
    billContainerGunnyBags: 'बोरियाँ',
    billContainerCrate: 'क्रेट',
    billContainerCrates: 'क्रेट',
    billContainerQtyLabel: 'संख्या',
    billContainerDepositUnitLabel: 'प्रति इकाई जमा (₹)',
    billContainerReturnByLabel: 'वापसी की समय-सीमा',
    billReturnTodayEvening: 'आज शाम',
    billReturnTomorrow: 'कल',
    billReturnThreeDays: '3 दिन',
    billReturnCustomPlaceholder: 'YYYY-MM-DD HH:mm',
    billDepositHeldLabel: 'रिफंडेबल जमा राशि',
    billDepositTokenTitle: 'रिफंडेबल जमा टोकन',
    billDepositTokenRefundLine: 'वापसी पर पूरा {amount} रिफंड होगा',
    billDepositReturnByShort: 'वापसी समय',
    billOverdueBadge: 'समय समाप्त',
    billReturnBagsBtn: 'बोरी वापस',
    billReturnQtyPrompt: 'अभी वापस की गई संख्या',
    billConfirmReturnBtn: 'वापसी और रिफंड पक्का करें',
    billRefundHandBackToast: '{qty} वापस प्राप्त · ग्राहक को {amount} रिफंड करें।',
    billBagsOutSummary: '{remaining}/{total} बाकी · जमा {amount}',
    billBagsAllReturned: 'सभी वापस और रिफंड पूर्ण',
    billPaymentModeHeading: 'भुगतान का तरीका',
    billModeFullPaid: 'पूरा भुगतान',
    billModePartialPay: 'आंशिक भुगतान',
    billModeFullUdhaar: 'पूरा उधार',
    billPaidNowLabel: 'अभी चुकाया (₹)',
    billBalanceDueLabel: 'बकाया राशि (₹)',
    billTotalPayableNowLabel: 'कुल देय राशि',
    billCollectingNowLabel: 'अभी वसूल राशि',
    billPaymentSummaryTitle: 'भुगतान सारांश',
    billPaidShort: 'चुकाया गया',
    billDueShort: 'बकाया राशि',
    billTabAll: 'सभी',
    billTabUdhaarDue: 'उधार / बकाया',
    billTabPendingBags: 'बाकी बोरियाँ',
    billCollectDueBtn: 'बकाया वसूलें',
    billCollectAmountLabel: 'अभी प्राप्त राशि (₹)',
    billConfirmCollectBtn: 'भुगतान सेव करें',
    billDueCollectedToast: '{amount} प्राप्त · शेष बकाया {due}।',
    billDueClearedToast: '{amount} प्राप्त · बिल पूरा चुकता हो गया।',
    billUdhaarSavedToast: '{due} बकाया के साथ बिल सेव हुआ। अगले ग्राहक के लिए तैयार।',
    billNoPendingDues: 'अभी कोई उधार बकाया नहीं है।',
    billNoPendingBags: 'कोई बकाया बोरी या क्रेट नहीं है।',
    freshStockBtn: 'आज का ताज़ा स्टॉक साझा करें',
    freshStockTitle: 'आज का ताज़ा प्री-ऑर्डर स्टॉक',
    freshStockSubtitle: 'आज की ताज़ा फ़सल और दरें जोड़ें और तुरंत प्री-ऑर्डर के लिए WhatsApp पर साझा करें।',
    freshStockAddRowBtn: 'आइटम जोड़ें',
    freshStockItemPlaceholder: 'उपज (जैसे ताज़ा टमाटर)',
    freshStockRatePlaceholder: 'दर ₹',
    freshStockUnitKg: 'किग्रा',
    freshStockUnitBox: 'बॉक्स',
    freshStockUnitCrate: 'क्रेट',
    freshStockUnitBundle: 'गड्डी',
    freshStockNoteLabel: 'पिकअप / डिलीवरी नोट (वैकल्पिक)',
    freshStockNotePlaceholder: 'जैसे सुबह 6:30 बजे से खेत पर उपलब्ध',
    freshStockShareBtn: 'WhatsApp / साझा करें',
    freshStockCopyBtn: 'टेक्स्ट कॉपी करें',
    freshStockCopiedToast: 'ताज़ा स्टॉक संदेश क्लिपबोर्ड पर कॉपी हो गया।',
    freshStockEmptyError: 'साझा करने से पहले कम से कम एक ताज़ा आइटम जोड़ें।',
    freshStockMsgHeader: 'आज की ताज़ा उपज - सीधे खेत से',
    freshStockMsgLocation: 'स्थान',
    freshStockMsgFooter: 'स्टॉक खत्म होने से पहले अपना ऑर्डर बुक करने के लिए उत्तर दें या कॉल करें।',

    shopStallNameLabel: 'दुकान / स्टॉल का नाम',
    shopStallNamePlaceholder: 'जैसे श्री बसवेश्वर ताज़ा सब्ज़ी भंडार',
    shopOwnerNameLabel: 'मालिक का नाम',
    shopOwnerNamePlaceholder: 'जैसे रमेश पाटिल',
    shopPhoneOptionalLabel: 'दुकान का फ़ोन नंबर (वैकल्पिक)',
    shopPhonePlaceholder: 'जैसे 9876543210',
    billShopHeaderLabel: 'दुकान / स्टॉल',
    billOwnerLabel: 'मालिक',
    billPhoneLabel: 'फ़ोन',

    billSharePdfWhatsappBtn: 'बिल साझा करें (WhatsApp / PDF)',
    billGeneratingPdf: 'बिल PDF तैयार हो रहा है…',
    billSharePdfDialogTitle: 'ग्राहक बिल PDF साझा करें',
    billCustomerWhatsappLabel: 'ग्राहक WhatsApp नंबर (वैकल्पिक)',
    billCustomerWhatsappPlaceholder: '10 अंकों का WhatsApp नंबर (वैकल्पिक)',
    billSendWhatsappDirectBtn: 'WhatsApp',
    billWhatsappShareSuccess: 'बिल PDF साझा करने के लिए तैयार है।',
    billWhatsappOpenFailed: 'इस डिवाइस पर WhatsApp नहीं खुल सका।',
    billWhatsappLinkLabel: 'PDF बिल देखें / डाउनलोड करें',
    freshStockSharePdfBtn: 'स्टॉक PDF साझा करें (WhatsApp)',
    freshStockGeneratingPdf: 'स्टॉक PDF तैयार हो रहा है…',
    freshStockPdfDialogTitle: 'आज का ताज़ा स्टॉक PDF साझा करें',
    freshStockPdfReadyToast: 'ताज़ा स्टॉक PDF साझा करने के लिए तैयार है।',
    freshStockItemCol: 'ताज़ा उपज',
    freshStockRateCol: 'दर / इकाई',
    freshStockRateOnRequest: 'दर पूछें',
    rateBookBtn: 'रेट बुक',
    rateBookTitle: 'सेव की गई रेट बुक',
    rateBookSubtitle: 'अपने रोज़ के आइटम खुदरा और थोक रेट के साथ एक बार सेव करें। क्विक बिल में टैप करते ही रेट अपने आप भर जाएगा।',
    rateBookItemNameLabel: 'आइटम का नाम',
    rateBookItemNamePlaceholder: 'जैसे: टमाटर',
    rateBookUnitLabel: 'इकाई',
    rateBookUnitKg: '/किलो',
    rateBookUnitBox: '/बॉक्स',
    rateBookUnitCrate: '/क्रेट',
    rateBookUnitBundle: '/गट्ठर',
    rateBookUnitPcs: '/पीस',
    rateBookRetailRateLabel: 'खुदरा रेट (₹)',
    rateBookWholesaleRateLabel: 'थोक रेट (₹)',
    rateBookAddBtn: 'रेट बुक में सेव करें',
    rateBookUpdateBtn: 'आइटम अपडेट करें',
    rateBookCancelEditBtn: 'एडिट रद्द करें',
    rateBookEditingLabel: 'सेव आइटम एडिट हो रहा है',
    rateBookSavedItemsHeading: 'सेव किए गए आइटम',
    rateBookEmpty: 'अभी कोई आइटम सेव नहीं है। ऊपर पहला आइटम जोड़ें।',
    rateBookNameRequired: 'कृपया आइटम का नाम डालें।',
    rateBookRateRequired: 'कम से कम खुदरा या थोक रेट डालें।',
    rateBookSavedToast: 'रेट बुक में सेव हो गया।',
    rateBookDeletedToast: 'आइटम रेट बुक से हटा दिया गया।',
    rateBookDeleteConfirm: 'यह आइटम हटाएं?',
    rateBookChipsHeading: 'रेट बुक से',
    rateBookManageBtn: 'प्रबंधित करें',
    rateBookQtyLabel: 'मात्रा',
    rateBookNoDb: 'रेट बुक के लिए लोकल स्टोरेज चाहिए। कृपया ऐप दोबारा खोलें।',
    pricingTierLabel: 'रेट प्रकार',
    pricingTierRetail: 'खुदरा',
    pricingTierWholesale: 'थोक',
    billPaymentMethodLabel: 'भुगतान का तरीका',
    billPaymentMethodCash: 'नकद',
    billPaymentMethodUpi: 'UPI',
    gallaBtn: 'आज का गल्ला / क्लोज़िंग',
    gallaTitle: 'गल्ला क्लोज़िंग सारांश',
    gallaSubtitle: 'आपके क्विक बिल से दिन के अंत का गल्ला हिसाब।',
    gallaToday: 'आज',
    gallaYesterday: 'कल',
    gallaPrevDay: 'पिछला दिन',
    gallaNextDay: 'अगला दिन',
    gallaExpectedCash: 'गल्ले में होना चाहिए नकद',
    gallaExpectedCashFormula: 'जमा नकद + नकद डिपॉज़िट - लौटाया डिपॉज़िट',
    gallaCashCollected: 'नकद प्राप्त',
    gallaUpiCollected: 'UPI प्राप्त',
    gallaTotalSales: 'कुल उपज बिक्री',
    gallaDiscounts: 'दी गई क्लियरेंस छूट',
    gallaNetSales: 'छूट के बाद शुद्ध बिक्री',
    gallaNewUdhaar: 'नया उधार दिया',
    gallaDepositsHeld: 'बोरी / क्रेट डिपॉज़िट रखा',
    gallaDepositsRefunded: 'लौटाया गया डिपॉज़िट',
    gallaContainersLine: '{out} बाहर · {returned} वापस',
    gallaBillsCount: 'बिल',
    gallaBillsCountLine: '{count} बिल',
    gallaRetailBills: 'खुदरा बिल',
    gallaWholesaleBills: 'थोक बिल',
    gallaTierBreakdown: 'खुदरा बनाम थोक',
    gallaPaymentsSection: 'वसूली',
    gallaSalesSection: 'बिक्री और उधार',
    gallaDepositsSection: 'बोरी / क्रेट डिपॉज़िट',
    gallaNoBills: 'इस तारीख को कोई बिल दर्ज नहीं है।',
    gallaExportBtn: 'क्लोज़िंग PDF एक्सपोर्ट / शेयर करें',
    gallaGeneratingPdf: 'क्लोज़िंग PDF तैयार हो रहा है…',
    gallaPdfDialogTitle: 'गल्ला क्लोज़िंग PDF शेयर करें',
    gallaPdfReadyToast: 'क्लोज़िंग PDF शेयर के लिए तैयार है।',
    gallaDateLabel: 'तारीख',
    gallaNoDb: 'गल्ला सारांश के लिए लोकल स्टोरेज चाहिए। कृपया ऐप दोबारा खोलें।',
    khataBtn: 'ग्राहक खाता',
    khataTitle: 'ग्राहक खाता',
    khataSubtitle: 'समूहबद्ध उधार लेजर, एकमुश्त भुगतान और 1-टैप WhatsApp रिमाइंडर।',
    khataTotalMarketUdhaar: 'कुल बाजार उधार बकाया',
    khataCustomersWithDue: 'बकाया वाले ग्राहक',
    khataSearchPlaceholder: 'ग्राहक का नाम या फोन खोजें…',
    khataFilterAll: 'सभी ग्राहक',
    khataFilterPendingDue: 'बकाया',
    khataFilterPendingBags: 'बकाया बोरी',
    khataNoCustomers: 'अभी कोई ग्राहक खाता नहीं है। ग्राहक के नाम या फोन के साथ क्विक बिल सेव करें।',
    khataNoMatchingCustomers: 'आपकी खोज या फ़िल्टर से कोई ग्राहक नहीं मिला।',
    khataNoDb: 'ग्राहक खाता के लिए लोकल स्टोरेज चाहिए। कृपया ऐप दोबारा खोलें।',
    khataSettledBadge: 'चुक्ता',
    khataDueBadge: 'बकाया',
    khataBagsBadge: '{count} बोरी बाहर',
    khataBackToList: 'सभी ग्राहक',
    khataRunningBalanceDue: 'कुल बकाया राशि',
    khataPendingBagsTitle: 'बकाया बोरी / क्रेट',
    khataDepositHeldShort: 'जमा डिपॉज़िट',
    khataTotalBilledLabel: 'कुल बिल',
    khataTotalPaidLabel: 'कुल भुगतान',
    khataRecordPaymentBtn: 'एकमुश्त भुगतान दर्ज करें',
    khataRecordPaymentTitle: 'एकमुश्त भुगतान (पुराने बिल पहले)',
    khataEnterAmountLabel: 'प्राप्त राशि (₹)',
    khataFullDueBtn: 'पूरा बकाया',
    khataApplyPaymentBtn: 'भुगतान दर्ज करें',
    khataInvalidAmountError: 'कृपया 0 से अधिक सही राशि डालें।',
    khataPaymentAppliedToast: '{count} बिल पर {amount} दर्ज किया गया। शेष बकाया: {due}।',
    khataAccountClearedToast: '{amount} दर्ज किया गया। ग्राहक का खाता पूरा चुक्ता हो गया!',
    khataSendWhatsappBtn: 'WhatsApp रिमाइंडर भेजें',
    khataWhatsappPhonePlaceholder: 'ग्राहक का WhatsApp नंबर (वैकल्पिक)',
    khataExportPdfBtn: 'खाता स्टेटमेंट PDF',
    khataGeneratingPdf: 'स्टेटमेंट PDF तैयार हो रहा है…',
    khataPdfDialogTitle: 'ग्राहक खाता स्टेटमेंट PDF शेयर करें',
    khataPdfReadyToast: 'ग्राहक स्टेटमेंट PDF शेयर के लिए तैयार है।',
    khataStatementTitle: 'ग्राहक खाता स्टेटमेंट',
    khataBillHistoryHeading: 'बिल इतिहास',
    khataColBill: 'बिल #',
    khataColDate: 'तारीख',
    khataColItems: 'आइटम',
    khataColTotal: 'कुल',
    khataColPaid: 'जमा',
    khataColBalance: 'बकाया',
    khataTotalDueLabel: 'कुल बकाया राशि',
    khataUpiPayLabel: 'UPI आईडी से भुगतान करें',
    khataWaGreeting: 'नमस्ते {customer},',
    khataWaBodyLine: '{shop} की ओर से बकाया भुगतान का विनम्र अनुस्मारक।',
    khataWaPendingBalanceLine: 'बकाया उधार राशि: {amount}',
    khataWaPendingBagsLine: 'बकाया बोरी / क्रेट: {count} (डिपॉज़िट: {deposit})',
    khataWaPayUpiLine: 'तुरंत भुगतान के लिए UPI: {upi}',
    khataWaClosingLine: 'आपके सहयोग के लिए धन्यवाद।',

    ownerLockCardTitle: 'मालिक सुरक्षा और लॉक',
    ownerLockCardSubtitle: 'गल्ला नकद हिसाब, ग्राहक खाता और Google Drive बैकअप को 4-अंकीय PIN या फिंगरप्रिंट से सुरक्षित रखें।',
    ownerLockStatusActive: 'सुरक्षित',
    ownerLockStatusOff: 'बंद',
    ownerLockEnableLabel: 'मालिक लॉक चालू करें',
    ownerLockEnableSubtitle: 'संवेदनशील वित्तीय स्क्रीन खोलने से पहले मालिक PIN या फिंगरप्रिंट आवश्यक होगा।',
    ownerLockBiometricLabel: 'फिंगरप्रिंट / Face ID से अनलॉक करें',
    ownerLockBiometricSubtitle: 'तेज़ 1-टैप मालिक अनलॉक के लिए अपने फ़ोन के बायोमेट्रिक सेंसर का उपयोग करें।',
    ownerLockChangePinBtn: '4-अंकीय PIN बदलें',
    ownerLockLockNowBtn: 'अभी लॉक करें',
    ownerLockLockedNowMsg: 'मालिक सत्र लॉक हो गया है। अब PIN या फिंगरप्रिंट आवश्यक है।',
    ownerLockEnabledMsg: 'मालिक लॉक चालू हो गया है। वित्तीय स्क्रीन अब सुरक्षित हैं।',
    ownerLockDisabledMsg: 'मालिक लॉक बंद कर दिया गया है।',
    ownerLockPinUpdatedMsg: '4-अंकीय मालिक PIN अपडेट हो गया है।',
    ownerLockProtectedHint: 'दुकान के सहायकों के लिए क्विक बिल POS खुला रहता है। आज का गल्ला, ग्राहक खाता और Google Drive बैकअप लॉक रहते हैं और 5 मिनट बाद फिर लॉक हो जाते हैं।',
    ownerLockSetupTitle: '4-अंकीय मालिक PIN सेट करें',
    ownerLockChangeTitle: '4-अंकीय मालिक PIN बदलें',
    ownerLockEnterNewPin: 'मालिक स्क्रीन के लिए नया 4-अंकीय PIN दर्ज करें।',
    ownerLockConfirmNewPin: 'पुष्टि करने के लिए वही 4-अंकीय PIN फिर से दर्ज करें।',
    ownerLockPinMismatch: 'PIN मेल नहीं खाया। कृपया वही 4 अंक फिर से दर्ज करें।',
    ownerLockPinInvalid: 'कृपया सही 4-अंकीय PIN दर्ज करें।',
    ownerLockUnlockTitle: 'मालिक सत्यापन आवश्यक',
    ownerLockUnlockSubtitle: 'आगे बढ़ने के लिए 4-अंकीय मालिक PIN दर्ज करें या फिंगरप्रिंट का उपयोग करें।',
    ownerLockUnlockGallaSubtitle: 'आज का गल्ला खोलने के लिए फिंगरप्रिंट या 4-अंकीय PIN सत्यापित करें।',
    ownerLockUnlockKhataSubtitle: 'ग्राहक खाता खोलने के लिए फिंगरप्रिंट या 4-अंकीय PIN सत्यापित करें।',
    ownerLockUnlockDriveSubtitle: 'Google Drive बैकअप प्रबंधित करने के लिए फिंगरप्रिंट या 4-अंकीय PIN सत्यापित करें।',
    ownerLockDisablePrompt: 'मालिक लॉक बंद करने से पहले फिंगरप्रिंट या 4-अंकीय PIN सत्यापित करें।',
    ownerLockVerifyChangePinPrompt: 'नया PIN सेट करने से पहले वर्तमान PIN या फिंगरप्रिंट सत्यापित करें।',
    ownerLockWrongPin: 'गलत PIN। कृपया फिर से प्रयास करें।',
    ownerLockUseFingerprintBtn: 'फिंगरप्रिंट उपयोग करें',
    ownerLockBiometricPrompt: 'मालिक अनुभाग अनलॉक करें',
    ownerLockBiometricFallback: '4-अंकीय PIN उपयोग करें',
    ownerLockBiometricFailed: 'बायोमेट्रिक सत्यापन सफल नहीं हुआ। नीचे अपना 4-अंकीय PIN दर्ज करें।',
    ownerLockStepBack: 'अलग PIN दर्ज करें',
    accountHubTitle: 'खाता और मालिक सुरक्षा',
    accountHubSubtitle: 'क्लाउड सिंक, मालिक लॉक, पेमेंट स्कैनर और Google Drive',
    accountHeaderBtnLabel: 'खाता और मालिक सुरक्षा खोलें',
    ownerLockUnlockAccountSubtitle: 'खाता और सुरक्षा खोलने के लिए फिंगरप्रिंट या 4-अंकीय PIN सत्यापित करें।',

    rateBookCostPriceLabel: 'खरीद / लागत मूल्य (₹)',
    rateBookCostPricePlaceholder: 'वैकल्पिक (जैसे 38)',
    rateBookOwnerOnlyBadge: 'केवल मालिक (बिल पर नहीं दिखेगा)',
    rateBookMarginPreview: 'मार्जिन: {amount}{unit} ({pct}%)',
    rateBookCostShort: 'लागत',
    billBelowCostWarning: 'लागत मूल्य से कम',
    gallaProfitSection: 'लाभ और मार्जिन सारांश',
    gallaOwnerOnlyTag: 'केवल मालिक',
    gallaProfitRevenueLabel: 'कुल बिक्री (राजस्व)',
    gallaProfitCogsLabel: 'ट्रैक की गई माल लागत (COGS)',
    gallaEstimatedNetProfit: 'अनुमानित शुद्ध लाभ',
    gallaAverageMargin: 'औसत मार्जिन',
    gallaTopProfitableItem: 'आज का सबसे लाभदायक आइटम',
    gallaProfitEmptyHint: 'दैनिक शुद्ध लाभ को स्वतः ट्रैक करने के लिए अपनी रेट बुक में वैकल्पिक खरीद/लागत मूल्य जोड़ें।',

    clearanceBtn: 'शाम की ताज़ा छूट',
    clearanceTitle: 'शाम की ताज़ा छूट (क्लियरेंस)',
    clearanceSubtitle: 'बचा हुआ ताज़ा माल जल्दी बेचने के लिए शाम 6 बजे का डील कार्ड और WhatsApp स्टेटस बनाएं।',
    clearanceBannerBadge: 'शाम की ताज़ा क्लियरेंस डील',
    clearanceDiscountPresetLabel: 'त्वरित छूट विकल्प',
    clearancePreset10: '10% छूट',
    clearancePreset20: '20% छूट',
    clearancePreset30: '30% छूट',
    clearancePresetCustomPct: 'कस्टम %',
    clearancePresetDirectPrice: 'सीधा भाव ₹',
    clearanceCustomPctInputLabel: 'कस्टम छूट (%)',
    clearanceFromRateBook: 'रेट बुक से चुनें',
    clearanceRegularPriceLabel: 'सामान्य भाव (₹)',
    clearanceDealPriceLabel: 'छूट भाव (₹)',
    clearanceAvailQtyPlaceholder: 'बची मात्रा (जैसे 15 किलो)',
    clearanceAddCustomItemBtn: 'अन्य आइटम जोड़ें',
    clearanceValidUntilLabel: 'ऑफ़र की समय सीमा',
    clearanceValid9Pm: 'आज रात 9:00 बजे तक',
    clearanceValid8Pm: 'आज रात 8:00 बजे तक',
    clearanceValidWhileStockLasts: 'स्टॉक रहने तक',
    clearanceValidCustom: 'कस्टम',
    clearanceValidCustomPlaceholder: 'जैसे आज रात 10:00 बजे तक',
    clearanceValidPrefix: 'मान्य समय:',
    clearanceNoteLabel: 'दुकान / पिकअप नोट (वैकल्पिक)',
    clearanceNotePlaceholder: 'जैसे ताज़ा माल काउंटर पर उपलब्ध है, आने से पहले कॉल करें',
    clearancePreviewHeading: 'WhatsApp स्टेटस प्रीव्यू',
    clearanceSharePdfBtn: 'डील कार्ड शेयर करें (PDF / WhatsApp)',
    clearanceCopyStatusBtn: 'WhatsApp स्टेटस टेक्स्ट कॉपी करें',
    clearancePdfDialogTitle: 'शाम की ताज़ा क्लियरेंस डील कार्ड शेयर करें',
    clearancePdfReadyToast: 'क्लियरेंस डील कार्ड PDF शेयर के लिए तैयार है।',
    clearanceCopiedToast: 'WhatsApp स्टेटस टेक्स्ट कॉपी हो गया!',
    clearanceEmptyError: 'कृपया पहले छूट भाव के साथ कम से कम एक आइटम जोड़ें।',
    clearanceOrigRateCol: 'सामान्य भाव',
    clearanceDealRateCol: 'छूट भाव',
    clearanceDiscountCol: 'छूट',
    clearanceAvailQtyCol: 'उपलब्ध मात्रा',
    clearanceWasLabel: 'पहले',
    clearanceOffWord: 'छूट',
    clearanceQtyShort: 'मात्रा',

    walletBalanceLabel: 'वॉलेट बैलेंस',
    walletApplyBtn: 'वॉलेट लगाएं ({amount})',
    walletAppliedBtn: 'वॉलेट लागू',
    walletUsedLabel: 'वॉलेट उपयोग',
    walletCreditedLabel: 'वॉलेट में जमा (चिल्लर)',
    walletUpdatedBalanceLabel: 'नया वॉलेट बैलेंस',
    walletReceiptHeading: 'ग्राहक वॉलेट सारांश',
    walletChillarHeading: 'चिल्लर (खुल्ला पैसा) वॉलेट में जोड़ें',
    walletChillarCustomBtn: 'कस्टम ₹',
    walletChillarCustomPlaceholder: 'चिल्लर राशि दर्ज करें (₹)',
    walletPhoneRequiredHint: 'चिल्लर को वॉलेट में सेव करने के लिए ऊपर ग्राहक का फोन नंबर दर्ज करें।',
    walletChillarShort: 'वॉलेट में',
    walletNetPayableLabel: 'शुद्ध देय राशि',
    walletKhataCardTitle: 'ग्राहक वॉलेट (क्रेडिट)',
    walletKhataCreditHint: 'अगले बिल के लिए उपलब्ध चिल्लर / एडवांस क्रेडिट — उधार बकाया से अलग।',
    walletCreditBadge: 'क्रेडिट',
    walletCreditShort: 'वॉलेट',
    walletRecentHistoryHeading: 'हाल के वॉलेट लेनदेन',
    walletTxnCreditLabel: 'चिल्लर / वॉलेट जमा',
    walletTxnRedeemLabel: 'वॉलेट उपयोग',

    // Phase 3 Sprint 18: Farmer Operations Pack
    saving: 'सेव हो रहा है...',
    confirmDelete: 'हटाने के लिए दबाएं',
    date: 'तारीख',
    notesOptional: 'नोट (वैकल्पिक)',
    farmOpsSectionTitle: 'किसान संचालन',
    farmOpsLoadError: 'किसान संचालन डेटा लोड नहीं हो सका।',
    farmOpsSaveError: 'बदलाव सेव नहीं हो सके। कृपया पुनः प्रयास करें।',

    // Crop Break-Even Ledger
    cropOpBtnTitle: 'फसल लागत व लाभ',
    cropOpBtnSub: 'लागत/किग्रा व मुनाफा',
    cropOpTitle: 'फसल ब्रेक-ईवन खाता',
    cropOpSubtitle: 'सीजन लागत, उपज बिक्री और न्यूनतम मंडी भाव जानें',
    cropOpNewBatch: 'नया बैच',
    cropOpCreateBatchTitle: 'नया फसल बैच शुरू करें',
    cropOpCropNameLabel: 'फसल का नाम',
    cropOpCropNamePlaceholder: 'जैसे: टमाटर, प्याज, मिर्च',
    cropOpSeasonLabel: 'सीजन',
    cropOpSeasonKharif: 'खरीफ',
    cropOpSeasonRabi: 'रबी',
    cropOpSeasonSummer: 'गर्मी / जायद',
    cropOpAreaLabel: 'खेत का क्षेत्रफल',
    cropOpUnitAcre: 'एकड़',
    cropOpUnitGunta: 'गुंटा',
    cropOpExpectedYieldLabel: 'अनुमानित उपज (किग्रा, वैकल्पिक)',
    cropOpExpectedShort: 'अनुमानित उपज',
    cropOpSaveBatch: 'फसल बैच बनाएं',
    cropOpStatusActive: 'सक्रिय',
    cropOpStatusHarvested: 'कटाई पूर्ण',
    cropOpEmptyTitle: 'अभी कोई फसल बैच नहीं है',
    cropOpEmptySub: 'प्रति किग्रा लागत और ब्रेक-ईवन मंडी भाव जानने के लिए एक फसल बैच बनाएं।',
    cropOpTotalInvestment: 'कुल निवेश',
    cropOpTotalRevenue: 'कुल बिक्री आय',
    cropOpNetProfitLoss: 'शुद्ध लाभ / हानि',
    cropOpCostPerKg: 'लागत प्रति किग्रा',
    cropOpBreakEvenRate: 'ब्रेक-ईवन भाव',
    cropOpHarvestedBasis: 'कटाई हुई उपज',
    cropOpAvgSellRate: 'औसत बिक्री',
    cropOpExpectedBasis: 'अनुमानित उपज के आधार पर',
    cropOpNoYieldBasis: 'प्रति किग्रा ब्रेक-ईवन भाव जानने के लिए अनुमानित उपज या फसल बिक्री दर्ज करें।',
    cropOpAddExpense: 'फसल खर्च',
    cropOpAddHarvestSale: 'उपज बिक्री',
    cropOpCategoryLabel: 'खर्च की श्रेणी',
    cropOpCatSeeds: 'बीज',
    cropOpCatFertilizer: 'खाद',
    cropOpCatLabour: 'मजदूरी',
    cropOpCatDiesel: 'डीजल',
    cropOpCatTransport: 'परिवहन',
    cropOpCatOther: 'अन्य',
    cropOpHarvestSale: 'उपज बिक्री',
    cropOpHarvestQtyLabel: 'उपज की मात्रा (किग्रा)',
    cropOpExpenseAmountLabel: 'खर्च राशि (₹)',
    cropOpSaleAmountLabel: 'बिक्री राशि (₹)',
    cropOpNotePlaceholder: 'दुकान का नाम, मंडी या टिप्पणी',
    cropOpSaveExpense: 'खर्च जोड़ें',
    cropOpSaveHarvestSale: 'बिक्री जोड़ें',
    cropOpLedgerHistory: 'फसल खाता प्रविष्टियाँ',
    cropOpNoEntriesYet: 'इस बैच में अभी कोई खर्च या बिक्री दर्ज नहीं है।',
    cropOpErrCropName: 'कृपया फसल का नाम दर्ज करें।',
    cropOpErrValidNumber: 'कृपया सही संख्या दर्ज करें।',
    cropOpErrAmount: 'कृपया 0 से अधिक राशि दर्ज करें।',
    cropOpErrHarvestQty: 'कृपया उपज की मात्रा किग्रा में दर्ज करें।',
    cropOpErrDate: 'कृपया सही तारीख दर्ज करें (YYYY-MM-DD)।',

    // Labour Attendance & Wage Register
    labourBtnTitle: 'मजदूर रजिस्टर',
    labourBtnSub: 'हाजिरी व मजदूरी',
    labourTitle: 'मजदूर हाजिरी व वेतन रजिस्टर',
    labourSubtitle: 'दैनिक हाजिरी, एडवांस और साप्ताहिक मजदूरी हिसाब',
    labourAddWorker: 'मजदूर जोड़ें',
    labourAddWorkerTitle: 'नया खेत मजदूर जोड़ें',
    labourWorkerNameLabel: 'मजदूर का नाम',
    labourWorkerNamePlaceholder: 'जैसे: रमेश, सविता',
    labourDailyWageLabel: 'दैनिक मजदूरी (₹)',
    labourPhoneOptional: 'फोन नंबर (वैकल्पिक)',
    labourSaveWorker: 'मजदूर सेव करें',
    labourTotalPending: 'कुल बकाया मजदूरी',
    labourWorkersCount: 'मजदूर',
    labourToday: 'आज',
    labourYesterday: 'कल',
    labourEmptyTitle: 'अभी कोई मजदूर नहीं जोड़ा गया है',
    labourEmptySub: 'दैनिक हाजिरी लगाने और साप्ताहिक मजदूरी तय करने के लिए मजदूर जोड़ें।',
    labourDayUnit: 'दिन',
    labourNetPayable: 'कुल देय',
    labourFullShort: 'पूरा',
    labourHalfShort: 'आधा',
    labourEarned: 'कमाई',
    labourAdvances: 'एडवांस',
    labourAllSettled: 'सभी मजदूरी चुकता है',
    labourDateAlreadySettled: 'इस तारीख की मजदूरी चुकता हो चुकी है',
    labourMarkForDate: 'हाजिरी तारीख',
    labourFullDay: 'पूरा दिन',
    labourHalfDay: 'आधा दिन',
    labourAbsent: 'अनुपस्थित',
    labourAdvancePlaceholder: 'आज दिया गया नकद एडवांस (₹)',
    labourSaveAdvance: 'एडवांस सेव करें',
    labourAdvanceSaved: 'नकद एडवांस अपडेट हो गया।',
    labourShareSlip: 'वेतन पर्ची',
    labourSlipHeader: 'खेत मजदूरी पर्ची',
    labourSlipCopied: 'वेतन पर्ची क्लिपबोर्ड पर कॉपी हो गई।',
    labourMarkSettled: 'चुकता / भुगतान करें',
    labourConfirmSettled: 'भुगतान पक्का?',
    labourSettledToast: 'मजदूरी चुकता कर दी गई।',
    labourErrName: 'कृपया मजदूर का नाम दर्ज करें।',
    labourErrWage: 'कृपया 0 से अधिक दैनिक मजदूरी दर्ज करें।',

    // Spray & Harvest Safety (PHI)
    sprayBtnTitle: 'स्प्रे PHI सुरक्षा',
    sprayBtnSub: 'सुरक्षित कटाई अवधि',
    sprayTitle: 'स्प्रे और सुरक्षित कटाई (PHI)',
    spraySubtitle: 'दवा छिड़काव की प्रतीक्षा अवधि और सुरक्षित कटाई तारीख',
    sprayLogNew: 'स्प्रे दर्ज करें',
    sprayAddFormTitle: 'रासायनिक स्प्रे दर्ज करें',
    sprayPlotOptionalLabel: 'खेत / प्लॉट (वैकल्पिक)',
    sprayPlotPlaceholder: 'जैसे: उत्तरी खेत, बोरवेल प्लॉट',
    sprayChemicalLabel: 'कीटनाशक / फफूंदनाशी का नाम',
    sprayChemicalPlaceholder: 'जैसे: इमिडाक्लोप्रिड, मैंकोज़ेब',
    sprayDateLabel: 'स्प्रे की तारीख',
    sprayPhiDaysLabel: 'सुरक्षित प्रतीक्षा अवधि (PHI दिन)',
    sprayDaysUnit: 'दिन',
    spraySafeHarvestOn: 'कटाई के लिए सुरक्षित तारीख',
    sprayReminderHint: 'मोबाइल पर सुरक्षित कटाई की तारीख को सुबह 7:00 बजे रिमाइंडर अपने आप सेट हो जाएगा।',
    sprayNotePlaceholder: 'मात्रा, टंकी संख्या या मौसम का नोट',
    spraySaveBtn: 'स्प्रे लॉग सेव करें',
    spraySavedToast: 'स्प्रे लॉग सेव हो गया।',
    spraySavedWithReminder: 'स्प्रे सेव हो गया और सुरक्षित कटाई रिमाइंडर सेट हो गया।',
    sprayActiveAlertBanner: '{count} स्प्रे प्रतीक्षा अवधि अभी सक्रिय है',
    sprayActiveAlertSub: 'सुरक्षित कटाई तारीख से पहले इन फसलों की तुड़ाई न करें।',
    sprayEmptyTitle: 'अभी कोई स्प्रे लॉग दर्ज नहीं है',
    sprayEmptySub: 'सुरक्षित और अवशेष-मुक्त उपज के लिए दवा छिड़काव और PHI प्रतीक्षा दिन दर्ज करें।',
    sprayDaysLeftBadge: '{days} दिन बाकी',
    spraySafeToHarvest: 'कटाई के लिए सुरक्षित',
    sprayDoNotHarvestUntil: 'इस तारीख तक कटाई न करें',
    spraySafeSince: 'कटाई सुरक्षित हुई',
    spraySprayedOn: 'छिड़काव',
    sprayReminderScheduled: 'रिमाइंडर सेट (सुबह 7:00)',
    sprayErrCrop: 'कृपया फसल का नाम दर्ज करें।',
    sprayErrChemical: 'कृपया कीटनाशक या रसायन का नाम दर्ज करें।',
    sprayErrPhiDays: 'कृपया सही PHI प्रतीक्षा दिन दर्ज करें (0-180)।',
    sprayPhiNotifTitle: 'कटाई के लिए सुरक्षित: {crop}',
    sprayPhiNotifBody: '{crop} पर {chemical} के छिड़काव की {days} दिन की PHI प्रतीक्षा अवधि आज पूरी हो गई है।',

    // Phase 3 Sprint 19: Mandi Patti Settlement Tracker
    pattiBtnTitle: 'मंडी पट्टी',
    pattiBtnSub: 'आढ़त कटौती व बकाया',
    pattiTitle: 'मंडी पट्टी हिसाब-किताब',
    pattiSubtitle: 'एपीएमसी बिक्री, कटौती और आढ़तिया बकाया ट्रैक करें',
    pattiNewBtn: 'नई पट्टी',
    pattiFormTitle: 'मंडी पट्टी दर्ज करें',
    pattiTotalPending: 'आढ़तियों पर कुल बकाया',
    pattiTotalReceived: 'कुल प्राप्त राशि',
    pattiAgentNameLabel: 'कमीशन एजेंट / आढ़तिया नाम',
    pattiAgentNamePlaceholder: 'जैसे: श्री बसवेश्वर ट्रेडर्स',
    pattiMandiNameLabel: 'एपीएमसी / मंडी का नाम (वैकल्पिक)',
    pattiMandiPlaceholder: 'जैसे: कोलार मंडी, आज़ादपुर मंडी',
    pattiAgentPhoneLabel: 'एजेंट का फोन (वैकल्पिक)',
    pattiUnitLabel: 'इकाई',
    pattiUnitKg: 'किग्रा',
    pattiUnitCrates: 'क्रेट',
    pattiUnitBags: 'बोरी',
    pattiQtyLabel: 'मात्रा',
    pattiRateLabel: 'भाव',
    pattiDeductionsHeading: 'मंडी कटौती',
    pattiCommissionPctLabel: 'कमीशन / आढ़त (%)',
    pattiHamaliLabel: 'हमाली (₹)',
    pattiWeighingLabel: 'तुलाई (₹)',
    pattiTransportLabel: 'भाड़ा / परिवहन (₹)',
    pattiOtherDedLabel: 'अन्य कटौती (₹)',
    pattiGrossAmount: 'कुल बिक्री राशि',
    pattiTotalDeductions: 'कुल कटौती',
    pattiDeductionsShort: 'कटौती',
    pattiNetReceivable: 'शुद्ध प्राप्य राशि',
    pattiHighDeductionAlert: 'अधिक कटौती चेतावनी: कुल कटौती {pct}% है (कुल राशि के 12% से अधिक)।',
    pattiHighDeductionBadge: 'अधिक कटौती: कुल बिक्री का {pct}% (>12%)',
    pattiInitialReceivedLabel: 'अभी प्राप्त राशि (₹, वैकल्पिक)',
    pattiPhotoOptional: 'पट्टी की फोटो (वैकल्पिक)',
    pattiTakePhoto: 'फोटो लें',
    pattiChoosePhoto: 'गैलरी',
    pattiNotePlaceholder: 'लॉट नंबर, गाड़ी या अन्य विवरण',
    pattiSaveBtn: 'मंडी पट्टी सेव करें',
    pattiSavedToast: 'मंडी पट्टी सेव हो गई।',
    pattiPaymentRecordedToast: 'एजेंट भुगतान दर्ज हो गया।',
    pattiDriveArchivedToast: 'पट्टी फोटो Google Drive के BS Diary फोल्डर में सेव हो गई।',
    pattiDriveArchivedBadge: 'BS Diary में सुरक्षित',
    pattiArchiveToDriveBtn: 'Drive में सेव करें (BS Diary)',
    pattiTabList: 'पट्टियाँ',
    pattiTabByAgent: 'एजेंट के अनुसार',
    pattiEmptyTitle: 'अभी कोई मंडी पट्टी दर्ज नहीं है',
    pattiEmptySub: 'कटौती जांचने और आढ़तिया बकाया ट्रैक करने के लिए मंडी पट्टी दर्ज करें।',
    pattiStatusPending: 'बकाया',
    pattiStatusPartial: 'आंशिक',
    pattiStatusSettled: 'चुकता',
    pattiReceivedLabel: 'प्राप्त',
    pattiPendingBalance: 'बकाया',
    pattiPendingShort: 'बकाया',
    pattiRecordPaymentBtn: 'भुगतान जोड़ें',
    pattiMarkFullPaid: 'पूरा भुगतान',
    pattiWaFollowUpBtn: 'व्हाट्सएप बकाया रिमाइंडर भेजें',
    pattiWaReminderText: 'नमस्ते {agent}, मंडी पट्टी की बकाया राशि {amount} के भुगतान के लिए विनम्र अनुस्मारक। कृपया भुगतान की तारीख बताएं।',
    pattiErrAgent: 'कृपया एजेंट या आढ़तिया का नाम दर्ज करें।',
    pattiErrQtyRate: 'कृपया 0 से अधिक सही मात्रा और भाव दर्ज करें।',

    // Harvest Tomorrow Pre-Book Card
    prebookBtnTitle: 'कल की कटाई',
    prebookBtnSub: 'सीधा खरीदार कार्ड',
    prebookTitle: 'कल की कटाई प्री-बुक कार्ड',
    prebookSubtitle: 'स्थानीय दुकानों और थोक खरीदारों के साथ सीधा खेत भाव साझा करें',
    prebookNewBtn: 'नया कार्ड',
    prebookFormTitle: 'कटाई प्री-बुक कार्ड बनाएं',
    prebookCardBadge: 'कल की ताज़ा कटाई - प्री-बुक',
    prebookFromFarm: 'खेत',
    prebookGradeLabel: 'क्वालिटी ग्रेड',
    prebookGradeA: 'ग्रेड A',
    prebookGradeB: 'ग्रेड B',
    prebookGradeMix: 'मिक्स',
    prebookAvailQtyLabel: 'उपलब्ध मात्रा',
    prebookFarmGateRateLabel: 'खेत भाव (फार्म-गेट)',
    prebookEstLotValue: 'अनुमानित मूल्य',
    prebookHarvestDateLabel: 'कटाई / पिकअप तारीख',
    prebookTomorrow: 'कल',
    prebookDayAfter: 'परसों',
    prebookPickupWindowLabel: 'पिकअप समय',
    prebookLocationLabel: 'खेत का स्थान (वैकल्पिक)',
    prebookLocationPlaceholder: 'गांव, पहचान या तहसील',
    prebookContactLabel: 'संपर्क फोन (वैकल्पिक)',
    prebookNotePlaceholder: 'ताज़ी तुड़ाई, क्रेट उपलब्ध, थोक छूट आदि',
    prebookSaveBtn: 'प्री-बुक कार्ड बनाएं',
    prebookSavedToast: 'कटाई प्री-बुक कार्ड बन गया।',
    prebookEmptyTitle: 'अभी कोई प्री-बुक कार्ड नहीं है',
    prebookEmptySub: 'दुकानदारों और थोक व्यापारियों को कल की ताज़ी उपज का भाव भेजने के लिए कार्ड बनाएं।',
    prebookSharePdfBtn: 'कार्ड शेयर करें (PDF)',
    prebookCopyWaBtn: 'व्हाट्सएप कॉपी करें',
    prebookShareWaLabel: 'व्हाट्सएप में खोलें',
    prebookCopiedToast: 'व्हाट्सएप प्री-बुक संदेश कॉपी हो गया।',
    prebookWaCallToAction: 'सीधे खेत से ताज़ी सप्लाई - प्री-बुक करने के लिए कॉल या व्हाट्सएप करें।',
    prebookPdfDialogTitle: 'कटाई प्री-बुक कार्ड शेयर करें',

    // Phase 3 Sprint 20: Tank-Mix Calculator, Livestock Calendar, Cold Storage Tracker
    tankCalcBtnTitle: 'टैंक-मिक्स कैल्क',
    tankCalcBtnSub: 'दवा व खाद मात्रा',
    tankCalcTitle: 'टैंक-मिक्स व खाद कैलकुलेटर',
    tankCalcSubtitle: 'प्रति टंकी दवा की सही मात्रा और प्रति खेत खाद की बोरियाँ',
    tankCalcSprayMode: 'स्प्रे टैंक-मिक्स',
    tankCalcFertMode: 'खाद की मात्रा',
    tankCalcPlotSizeLabel: 'खेत का क्षेत्रफल',
    tankCalcGuntaConversionHint: '40 गुंटा = 1 एकड़',
    tankCalcChemicalOptional: 'दवा / रसायन का नाम (वैकल्पिक)',
    tankCalcTankSizeLabel: 'स्प्रेयर टंकी का आकार',
    tankCalcWaterPerAcreLabel: 'पानी प्रति एकड़',
    tankCalcRecDoseLabel: 'अनुशंसित मात्रा (डोज़)',
    tankCalcPricePerLitreOptional: 'दवा की कीमत (₹ / लीटर, वैकल्पिक)',
    tankCalcPricePerKgOptional: 'दवा की कीमत (₹ / किग्रा, वैकल्पिक)',
    tankCalcFertNameLabel: 'खाद का नाम',
    tankCalcRecKgPerAcre: 'अनुशंसित (किग्रा/एकड़)',
    tankCalcBagPriceOptional: '50 किग्रा बोरी कीमत (₹, वैकल्पिक)',
    tankCalcResultsTitle: 'गणना परिणाम',
    tankCalcDosePerTank: 'प्रति टंकी मात्रा',
    tankCalcTotalTanks: 'कुल टंकियाँ',
    tankCalcTotalWater: 'कुल पानी',
    tankCalcTotalChemical: 'कुल दवा आवश्यक',
    tankCalcTotalFertKg: 'कुल खाद',
    tankCalcBags50Kg: '50 किग्रा बोरियाँ',
    tankCalcEstimatedCost: 'अनुमानित खर्च',
    tankCalcCopyBtn: 'गणना कॉपी करें',
    tankCalcShareWaBtn: 'व्हाट्सएप शेयर',
    tankCalcCopiedToast: 'दवा / खाद गणना क्लिपबोर्ड पर कॉपी हो गई।',

    livestockBtnTitle: 'पशुपालन केयर',
    livestockBtnSub: 'ब्यांत व टीकाकरण',
    livestockTitle: 'पशुपालन व डेयरी कैलेंडर',
    livestockSubtitle: 'कृत्रिम गर्भाधान (AI), ब्यांत तारीख और टीकाकरण रिमाइंडर',
    livestockAddBtn: 'पशु जोड़ें',
    livestockFormTitle: 'नया पशु रिकॉर्ड जोड़ें',
    livestockNameTagLabel: 'पशु का नाम / कान टैग नंबर',
    livestockNameTagPlaceholder: 'जैसे: गौरी #102, लक्ष्मी',
    livestockSpeciesLabel: 'पशु प्रकार',
    livestockSpeciesCow: 'गाय',
    livestockSpeciesBuffalo: 'भैंस',
    livestockSpeciesGoat: 'बकरी',
    livestockSpeciesSheep: 'भेड़',
    livestockSpeciesOther: 'अन्य',
    livestockBreedOptional: 'नस्ल (वैकल्पिक)',
    livestockBreedPlaceholder: 'जैसे: एचएफ, गिर, मुर्रा',
    livestockAiDateOptional: 'गर्भाधान (AI) तारीख (वैकल्पिक)',
    livestockExpectedCalving: 'संभावित ब्यांत तारीख',
    livestockVaccinationLabel: 'टीकाकरण विवरण',
    livestockVaccinePlaceholder: 'जैसे: FMD, HS, BQ, कृमिनाशक',
    livestockLastVacDateLabel: 'पिछले टीकाकरण की तारीख',
    livestockNextVacDateLabel: 'अगली टीका तारीख',
    livestockNotePlaceholder: 'दूध उत्पादन, पशु चिकित्सक या स्वास्थ्य नोट',
    livestockSaveBtn: 'पशु रिकॉर्ड सेव करें',
    livestockSavedToast: 'पशु रिकॉर्ड सेव हो गया।',
    livestockSavedWithReminder: 'पशु रिकॉर्ड सेव हो गया और रिमाइंडर सेट हो गया।',
    livestockVacUpdatedToast: 'टीकाकरण अपडेट हो गया और रिमाइंडर सेट हो गया।',
    livestockUpcomingBanner: '{count} आगामी ब्यांत या टीकाकरण अलर्ट हैं',
    livestockEmptyTitle: 'अभी कोई पशु रिकॉर्ड नहीं है',
    livestockEmptySub: 'ब्यांत काउंटडाउन और टीकाकरण रिमाइंडर के लिए गाय, भैंस, बकरी या भेड़ जोड़ें।',
    livestockCalvingShort: 'ब्यांत',
    livestockVaccineShort: 'टीका',
    livestockAiShort: 'AI',
    livestockDoneShort: 'पूर्ण',
    livestockNextShort: 'अगला',
    livestockDueInDays: '{days} दिन बाकी',
    livestockDueToday: 'आज देय',
    livestockOverdueDays: '{days} दिन विलंब',
    livestockLogVacBtn: 'टीका दर्ज करें',
    livestockErrName: 'कृपया पशु का नाम या टैग नंबर दर्ज करें।',
    livestockErrVaccineName: 'कृपया टीके का नाम दर्ज करें।',
    livestockCalvingNotifTitle: 'ब्यांत नजदीक है: {name}',
    livestockCalvingNotifBody: '{name} का संभावित ब्यांत {date} को है (7 दिन शेष)। देखभाल की तैयारी करें।',
    livestockVaccineNotifTitle: 'टीकाकरण देय है: {name}',
    livestockVaccineNotifBody: '{name} के लिए आज ({date}) {vaccine} का टीका लगवाना है।',

    storageBtnTitle: 'कोल्ड स्टोरेज',
    storageBtnSub: 'गोदाम स्टॉक व किराया',
    storageTitle: 'कोल्ड स्टोरेज व गोदाम स्टॉक',
    storageSubtitle: 'भंडारित बोरियाँ, मासिक किराया और ब्रेक-ईवन बिक्री भाव',
    storageNewLotBtn: 'लॉट जोड़ें',
    storageFormTitle: 'कोल्ड स्टोरेज / गोदाम लॉट दर्ज करें',
    storageGodownNameLabel: 'कोल्ड स्टोरेज / गोदाम का नाम',
    storageGodownPlaceholder: 'जैसे: श्री वेंकटेश्वर कोल्ड स्टोरेज',
    storageCropPlaceholder: 'जैसे: प्याज, आलू, सूखी मिर्च',
    storageLotNumberOptional: 'लॉट / रसीद नंबर (वैकल्पिक)',
    storageEntryDateLabel: 'भंडारण तारीख',
    storageTotalBagsLabel: 'कुल बोरियाँ',
    storageBagWeightOptional: 'बोरी का वजन (किग्रा, वैकल्पिक)',
    storageMonthlyRentLabel: 'मासिक किराया / बोरी (₹)',
    storageCostPerKgOptional: 'लागत / खरीद भाव (₹/किग्रा, वैकल्पिक)',
    storageNotePlaceholder: 'चेंबर नंबर, ग्रेड या टिप्पणी',
    storageSaveBtn: 'स्टोरेज लॉट सेव करें',
    storageSavedToast: 'कोल्ड स्टोरेज लॉट सेव हो गया।',
    storageWithdrawnToast: 'बोरी निकासी दर्ज हो गई।',
    storageRemainingBags: 'शेष बोरियाँ',
    storageDaysStored: 'भंडारण दिन',
    storageAccumulatedRent: 'कुल संचित किराया',
    storageEnteredOn: 'भंडारित',
    storageMonthShort: 'माह',
    storageStatusStored: 'भंडारित',
    storageStatusPartial: 'आंशिक',
    storageStatusCleared: 'खाली',
    storageBreakEvenLabel: 'ब्रेक-ईवन बिक्री भाव',
    storageWithdrawBtn: 'बोरियाँ निकालें',
    storageAllBags: 'सभी',
    storageConfirmWithdraw: 'निकालें',
    storageEmptyTitle: 'अभी कोई गोदाम लॉट नहीं है',
    storageEmptySub: 'संचित किराया और ब्रेक-ईवन भाव जानने के लिए प्याज, आलू या मिर्च के लॉट दर्ज करें।',
    storageErrGodown: 'कृपया गोदाम या कोल्ड स्टोरेज का नाम दर्ज करें।',
    storageErrBags: 'कृपया 0 से अधिक कुल बोरियाँ दर्ज करें।',
    storageErrRent: 'कृपया सही मासिक किराया दर्ज करें।',

    // Phase 3 Sprint 21: Independent Voice Language Pill & Biometric Status
    voiceLangSwitchLabel: 'आवाज़ टाइपिंग भाषा बदलें',
    ownerLockBiometricAvailableBadge: 'उपलब्ध',
    ownerLockBiometricWebBadge: 'केवल PIN (वेब)',
    ownerLockBiometricNotEnrolledBadge: 'सेट नहीं है',
    ownerLockBiometricWebNote: 'फिंगरप्रिंट अनलॉक Android और iOS ऐप पर काम करता है। वेब ब्राउज़र पर अपने 4-अंकों के ओनर PIN से अनलॉक करें।',
    ownerLockBiometricNotEnrolledNote: '1-टैप अनलॉक के लिए अपने फ़ोन की सेटिंग में फिंगरप्रिंट सेट करें। आपका 4-अंकों का PIN हमेशा काम करता है।',

    // Phase 3 Sprint 23: Safe-Harvest Passport QR
    passportBtnTitle: 'सुरक्षित फसल QR',
    passportBtnSub: 'क्रेट व खरीदार भरोसा टैग',
    passportTitle: 'सुरक्षित फसल पासपोर्ट QR',
    passportSubtitle: 'क्रेट और खरीदारों के लिए निःशुल्क सुरक्षित तुड़ाई प्रमाण',
    passportNewBtn: 'नया QR',
    passportCreateTitle: 'सुरक्षित फसल पासपोर्ट बनाएं',
    passportCardHeader: 'सुरक्षित फसल पासपोर्ट',
    passportCodeLabel: 'पासपोर्ट ID',
    passportGradeNatural: 'प्राकृतिक / बिना स्प्रे',
    passportQtyLabel: 'लॉट मात्रा',
    passportHarvestDateLabel: 'तुड़ाई की तारीख',
    passportFarmerLabel: 'किसान का नाम',
    passportVillageLabel: 'गाँव / खेत का पता',
    passportPhoneOptionalLabel: 'संपर्क फ़ोन (वैकल्पिक)',
    passportNotePlaceholder: 'सुबह की ताज़ा तुड़ाई, छांटे हुए क्रेट...',
    passportGenerateBtn: 'सुरक्षित फसल QR बनाएं',
    passportSavedToast: 'सुरक्षित फसल पासपोर्ट QR तैयार हो गया।',
    passportCopiedToast: 'WhatsApp सत्यापन टेक्स्ट कॉपी हो गया।',
    passportEmptyTitle: 'अभी कोई सुरक्षित फसल पासपोर्ट नहीं है',
    passportEmptySub: 'खरीदारों का भरोसा बढ़ाने के लिए अपने स्प्रे PHI रिकॉर्ड से जुड़ा स्कैन करने योग्य QR बैज बनाएं।',
    passportPhiStatusLabel: 'PHI सुरक्षा स्थिति',
    passportLastSprayLabel: 'अंतिम स्प्रे',
    passportPhiPassedTitle: 'PHI पूर्ण — तुड़ाई के लिए सुरक्षित',
    passportPhiPassedShort: 'PHI सुरक्षित',
    passportPhiPassedSub: 'अंतिम स्प्रे: {chemical}, तारीख {date} ({days} दिन पहले)। प्रतीक्षा अवधि पूरी हो चुकी है।',
    passportPhiNoSprayTitle: 'कोई रासायनिक स्प्रे दर्ज नहीं',
    passportPhiNoSprayShort: 'कोई स्प्रे नहीं',
    passportPhiNoSpraySub: 'आपके स्प्रे सुरक्षा लॉग में इस फसल के लिए कोई रासायनिक स्प्रे दर्ज नहीं है।',
    passportPhiActiveTitle: 'चेतावनी: PHI प्रतीक्षा अवधि अभी सक्रिय है',
    passportPhiActiveShort: 'PHI प्रतीक्षा',
    passportPhiActiveBanner: 'चेतावनी: PHI प्रतीक्षा अवधि सक्रिय है ({days} दिन रुकें)',
    passportPhiActiveSub: 'अंतिम स्प्रे: {chemical}। सुरक्षित तुड़ाई {date} से शुरू होगी।',
    passportShowQrBtn: 'स्कैन करने योग्य QR कोड दिखाएं',
    passportHideQrBtn: 'QR कोड छिपाएं',
    passportScanToVerify: 'फसल सुरक्षा जांचने के लिए QR स्कैन करें',
    passportCrateStickerHint: 'प्रिंट कर क्रेट पर चिपकाएं या WhatsApp पर खरीदारों को भेजें',
    passportSharePdfBtn: 'कार्ड / स्टिकर शेयर करें (PDF)',
    passportCopyWaBtn: 'WhatsApp टेक्स्ट कॉपी करें',
    passportPdfDialogTitle: 'सुरक्षित फसल पासपोर्ट PDF शेयर करें',
    passportErrCrop: 'कृपया फसल का नाम दर्ज करें।',
    passportErrQty: 'कृपया 0 से अधिक मात्रा दर्ज करें।',
    passportErrFarmer: 'कृपया किसान का नाम दर्ज करें।',
    passportErrVillage: 'कृपया गाँव या खेत का पता दर्ज करें।',
    sprayCreatePassportQrBtn: 'सुरक्षित फसल QR बनाएं',

    // Phase 3 Sprint 24: Muddy-Hands Single-Sentence Voice Splitter
    muddyBtnTitle: 'बोलकर तुरंत लिखें',
    muddyBtnSub: 'एक वाक्य बोलें — मजदूरी, स्प्रे और खर्च सब साथ दर्ज',
    muddyBtnSubShort: '1-वाक्य मल्टी-लॉग',
    muddyTitle: 'बोलकर तुरंत लिखें (मडी-हैंड्स)',
    muddySubtitle: 'एक वाक्य बोलें — मजदूरी, स्प्रे और खर्च अपने आप अलग होंगे',
    muddySelectVoiceLang: 'बोलने की भाषा चुनें (ऐप भाषा से अलग)',
    muddyTapToSpeak: 'बोलने के लिए दबाएं',
    muddyListeningStop: 'सुन रहा है... रोकने के लिए दबाएं',
    muddySpeakOneSentenceHint: 'मजदूरी, दवा छिड़काव, खरीद या खेत की बात एक साथ बोलें',
    muddySpokenSentenceLabel: 'बोला गया वाक्य (बदल सकते हैं)',
    muddyTryExampleBtn: 'उदाहरण देखें',
    muddyClearBtn: 'साफ करें',
    muddyExampleEn: 'Paid Ramesh 500 coolie, sprayed Tomato 2 acres and bought fertilizer 1200',
    muddyExampleKn: 'ರಮೇಶ್ಗೆ 500 ರೂಪಾಯಿ ಕೂಲಿ ಕೊಟ್ಟೆ ಮತ್ತು ಟೊಮೆಟೊಗೆ ಔಷಧಿ ಹೊಡೆದೆ ಮತ್ತು ಗೊಬ್ಬರ 1200 ರೂಪಾಯಿ',
    muddyExampleHi: 'रमेश को 500 रुपये मजदूरी दी और टमाटर पर दवा छिड़की और खाद 1200 रुपये',
    muddyDetectedCount: 'सेव के लिए तैयार {count} प्रविष्टियाँ मिलीं',
    muddyEmptyTitle: 'ऊपर एक वाक्य बोलें या लिखें',
    muddyEmptySub: 'मजदूरी, स्प्रे PHI, खर्च और डायरी नोट अलग करने के लिए "और", कॉमा या "and" का उपयोग करें।',
    muddyKindLabour: 'मजदूरी / श्रमिक',
    muddyKindSpray: 'स्प्रे PHI',
    muddyKindFinance: 'खर्च / आय',
    muddyKindDiary: 'खेत की डायरी',
    muddyAmountInrLabel: 'राशि (₹)',
    muddyWageTypeLabel: 'हाजिरी / भुगतान प्रकार',
    muddyModeAdvance: 'एडवांस',
    muddyDiaryTitleLabel: 'गतिविधि शीर्षक',
    muddyDefaultSprayChem: 'स्प्रे दवाई',
    muddySaveAllBtn: 'सभी ({count}) प्रविष्टियाँ सेव करें',
    muddySavedAllToast: '{count} कृषि प्रविष्टियाँ सफलतापूर्वक सेव हो गईं।',
    muddyErrEmpty: 'सेव करने से पहले कम से कम एक गतिविधि बोलें या लिखें।',
    muddyErrWorkerName: 'प्रविष्टि #{num}: कृपया श्रमिक का नाम दर्ज करें।',
    muddyErrCropName: 'प्रविष्टि #{num}: कृपया फसल का नाम दर्ज करें।',
    muddyErrAmount: 'प्रविष्टि #{num}: कृपया सही ₹ राशि दर्ज करें।',
    muddyErrTitle: 'प्रविष्टि #{num}: कृपया गतिविधि का शीर्षक दर्ज करें।',
  },
};

const teCopy: Partial<Copy> = {
  brandName: 'బిఎస్ వాణి',
  vaani: 'వాణి',
  tagline: 'ప్రతి పొలం కథ, ఒకే డైరీలో',
  greeting: 'మీ పొలం, మీ కథ.',
  intro: 'మీ రోజువారీ వ్యవసాయ పనులు, ఖర్చులు మరియు సీజన్ రికార్డులను ఒకే చోట ఉంచండి.',
  addActivity: 'పని జోడించు',
  activities: 'పనులు',
  plots: 'పొలాలు',
  season: 'ప్రస్తుత సీజన్',
  recentActivities: 'ఇటీవలి పనులు',
  viewAll: 'అన్నీ చూడండి',
  noActivities: 'ఇంకా పనులు లేవు',
  startDiary: 'మీ డైరీని ప్రారంభించడానికి మొదటి వ్యవసాయ పనిని జోడించండి.',
  farmerTools: 'రైతు సాధనాలు',
  diary: 'వ్యవసాయ డైరీ',
  diarySubtitle: 'మీ పొలంలో జరిగే పనుల సరళమైన రికార్డు.',
  home: 'హోమ్',
  farm: 'పొలం',
  records: 'రికార్డులు',
  more: 'మరిన్ని',
  myFarm: 'నా పొలం',
  settingsSubtitle: 'భాష మరియు యాప్ సెట్టింగ్‌లు',
  language: 'యాప్ భాష',
  privacyTitle: 'మీ డేటా, మీ నియంత్రణ',
  activityTitle: 'పని పేరు',
  activityPlaceholder: 'ఉదా. టమాటా పొలానికి నీరు పెట్టాను',
  category: 'పని రకం',
  notes: 'గమనికలు (ఐచ్ఛికం)',
  notesPlaceholder: 'పరిమాణం, ఖర్చు లేదా ఇతర వివరాలు…',
  saveActivity: 'పని సేవ్ చేయండి',
  requiredTitle: 'పని పేరు అవసరం',
  enterActivity: 'కొనసాగించడానికి పని పేరును నమోదు చేయండి.',
  deleteEntry: 'పనిని తొలగించాలా?',
  deleteConfirm: 'ఈ పని ఈ పరికరం నుండి తొలగించబడుతుంది.',
  cancel: 'రద్దు',
  delete: 'తొలగించు',
  save: 'సేవ్',
  today: 'ఈరోజు',
  invalidDate: 'YYYY-MM-DD ఫార్మాట్‌లో సరైన తేదీని నమోదు చేయండి.',
  requiredField: 'ఈ ఫీల్డ్ అవసరం.',
  editActivity: 'పని సవరించు',
  noneOption: 'ఏదీ లేదు',
  profileTab: 'ప్రొఫైల్',
  plotsTab: 'పొలాలు',
  cropsTab: 'పంటలు',
  farmName: 'పొలం పేరు',
  farmNamePlaceholder: 'ఉదా. శ్రీ లక్ష్మి ఫామ్',
  farmerName: 'రైతు పేరు',
  farmerNamePlaceholder: 'ఉదా. రమేష్ రావు',
  village: 'గ్రామం',
  villagePlaceholder: 'ఉదా. నందిగామ',
  taluk: 'మండలం / తాలూకా',
  talukPlaceholder: 'ఉదా. గుంటూరు',
  district: 'జిల్లా',
  districtPlaceholder: 'ఉదా. గుంటూరు',
  stateField: 'రాష్ట్రం',
  statePlaceholder: 'ఉదా. ఆంధ్రప్రదేశ్ / తెలంగాణ',
  totalArea: 'మొత్తం విస్తీర్ణం',
  unit: 'యూనిట్',
  addPlot: 'పొలం జోడించు',
  editPlot: 'పొలం సవరించు',
  plotName: 'పొలం పేరు',
  plotArea: 'విస్తీర్ణం',
  addCrop: 'పంట జోడించు',
  editCrop: 'పంట సవరించు',
  cropName: 'పంట పేరు',
  seasonField: 'సీజన్',
  sowingDate: 'విత్తిన తేదీ',
  expectedHarvestDate: 'అంచనా కోత తేదీ',
  expenses: 'ఖర్చులు',
  income: 'ఆదాయం',
  addExpense: 'ఖర్చు జోడించు',
  addIncome: 'ఆదాయం జోడించు',
  amount: 'మొత్తం (₹)',
  financeCategory: 'వర్గం',
  financeDate: 'తేదీ',
  totalExpenses: 'మొత్తం ఖర్చులు',
  totalIncome: 'మొత్తం ఆదాయం',
  netBalance: 'నికర లాభం',
  harvests: 'కోతలు',
  addHarvest: 'కోత జోడించు',
  harvestDate: 'కోత తేదీ',
  quantity: 'పరిమాణం',
  sellingPrice: 'అమ్మకం ధర',
  buyer: 'కొనుగోలుదారు',
  recordsOverviewTab: 'సారాంశం',
  financeTab: 'ఖర్చులు / ఆదాయం',
  harvestsTab: 'కోతలు',
  marketTab: 'మార్కెట్',
  backupRestore: 'బ్యాకప్ & రీస్టోర్',
  account: 'ఖాతా',
  signIn: 'సైన్ ఇన్',
  signOut: 'సైన్ అవుట్',
  createAccount: 'ఖాతా సృష్టించు',
  syncNow: 'ఇప్పుడు సింక్ చేయండి',
  syncing: 'సింక్ అవుతోంది…',
  workspaces: 'వర్క్‌స్పేస్‌లు',
  notificationsTitle: 'నోటిఫికేషన్‌లు & అలారాలు',
  date: 'తేదీ',
  notesOptional: 'గమనికలు (ఐచ్ఛికం)',
  saving: 'సేవ్ అవుతోంది…',
  quickBillTitle: 'క్విక్ కస్టమర్ బిల్',
  quickBillSubtitle: 'టైప్ చేసి లేదా మాట్లాడి వస్తువులు చేర్చండి, ఆపై పేమెంట్ & PDF బిల్ QR చూపించండి.',
  customerNameOptionalLabel: 'కస్టమర్ పేరు (ఐచ్ఛికం)',
  customerNamePlaceholder: 'ఉదా. సురేష్ / కస్టమర్',
  billCustomerWhatsappLabel: 'కస్టమర్ WhatsApp నంబర్ (ఐచ్ఛికం)',
  billCustomerWhatsappPlaceholder: '10 అంకెల WhatsApp నంబర్ (ఐచ్ఛికం)',
  billItemsHeading: 'వస్తువులు',
  addBillItemBtn: 'వస్తువు చేర్చు',
  billItemNamePlaceholder: 'వస్తువు పేరు (ఉదా. టమాటా)',
  billItemPricePlaceholder: 'ధర ₹',
  billTotalPriceLabel: 'మొత్తం ధర',
  showPaymentAndBillQrBtn: 'పేమెంట్ & బిల్ QR చూపించు',
  billAtLeastOneItemError: 'కనీసం ఒక వస్తువు పేరు లేదా ధర నమోదు చేయండి.',
  billInvalidPriceError: 'పేమెంట్ QR కోసం 0 కంటే ఎక్కువ సరైన ధర నమోదు చేయండి.',
  billQrModalTitle: 'కస్టమర్ చెకౌట్ QR',
  billQrTabPayUpi: '{amount} చెల్లించండి (UPI QR)',
  billQrTabPdfBill: 'కస్టమర్ PDF బిల్ QR',
  billQrDynamicUpiOption: 'డైనమిక్ UPI',
  billQrScannerOption: 'స్కానర్ {num}',
  billQrScanToPayHint: 'ఖచ్చితమైన మొత్తం చెల్లించడానికి PhonePe, GPay, Paytm లేదా ఏదైనా UPI యాప్‌తో స్కాన్ చేయండి.',
  billQrUpiNotConfigured: 'మీ UPI ID సెట్ చేయండి లేదా ఖాతా → పేమెంట్ సెటప్‌లో స్కానర్ చిత్రాలను అప్‌లోడ్ చేయండి.',
  billQrPdfHint: 'PDF బిల్లును వెంటనే చూడటానికి & డౌన్‌లోడ్ చేయడానికి ఫోన్ కెమెరాతో స్కాన్ చేయండి.',
  billQrKeepOpenHint: 'పేమెంట్ పూర్తయింది లేదా బిల్ రద్దు నొక్కే వరకు స్క్రీన్ తెరిచి ఉంటుంది.',
  billPaymentDoneCloseBtn: 'పేమెంట్ పూర్తయింది / మూసివేయి',
  billCancelBtn: 'బిల్ రద్దు చేయండి',
  billPaidSuccessToast: 'బిల్ చెల్లించబడింది. తదుపరి కస్టమర్‌కు సిద్ధం.',
  billNumberLabel: 'బిల్ నం.',
  recentBillsHeading: 'ఇటీవలి కస్టమర్ బిల్లులు',
  billStatusPaid: 'చెల్లించబడింది',
  billStatusPending: 'బాకీ',
  billStatusCancelled: 'రద్దు చేయబడింది',
  paymentSetupTitle: 'యజమాని పేమెంట్ & స్కానర్ సెటప్',
  paymentSetupSubtitle: 'క్విక్ బిల్లింగ్ కోసం 3 పేమెంట్ QR స్కానర్లను అప్‌లోడ్ చేసి మీ UPI ID సెట్ చేయండి.',
  paymentScannersHeading: 'పేమెంట్ QR స్కానర్లు (గరిష్టంగా 3)',
  paymentScannerSlotLabel: 'స్కానర్ {num}',
  paymentScannerUploadBtn: 'అప్‌లోడ్',
  paymentScannerReplaceBtn: 'మార్చండి',
  paymentScannerRemoveBtn: 'తొలగించు',
  ownerUpiIdLabel: 'యజమాని UPI ID',
  ownerUpiIdPlaceholder: 'ఉదా. myshop@upi',
  savePaymentSetupBtn: 'పేమెంట్ సెటప్ సేవ్ చేయండి',
  paymentSetupSavedMsg: 'పేమెంట్ సెట్టింగ్‌లు ఈ పరికరంలో సేవ్ అయ్యాయి.',
  webReceiptTitle: 'బిఎస్ వాణి కస్టమర్ బిల్',
  webReceiptShopLabel: 'దుకాణం / ఫామ్',
  webReceiptCustomerLabel: 'కస్టమర్',
  webReceiptDateLabel: 'తేదీ',
  webReceiptItemCol: 'వస్తువు',
  webReceiptQtyCol: 'పరిమాణం',
  webReceiptPriceCol: 'ధర',
  webReceiptGrandTotal: 'మొత్తం',
  webReceiptDownloadPdfBtn: 'PDF బిల్ డౌన్‌లోడ్',
  webReceiptOpenAppBtn: 'బిఎస్ వాణి యాప్ తెరవండి',
  webReceiptPoweredBy: 'బిఎస్ వాణి · భూమిశక్తి ద్వారా రూపొందించబడింది',
  billDiscountHeading: 'సాయంత్రం క్లియరెన్స్ / తక్షణ డిస్కౌంట్',
  billDiscountNone: 'డిస్కౌంట్ లేదు',
  billDiscount10Off: '10% తగ్గింపు',
  billDiscount20Off: '20% తగ్గింపు',
  billDiscountFlatOff: 'ఫ్లాట్ ₹ తగ్గింపు',
  billDiscountFlatPlaceholder: '₹ డిస్కౌంట్ నమోదు చేయండి',
  billSubtotalLabel: 'వస్తువుల మొత్తం',
  billClearanceSavingsLabel: 'క్లియరెన్స్ డిస్కౌంట్',
  billProduceTotalLabel: 'నికర ఉత్పత్తి మొత్తం',
  billDepositToggleHeading: 'బస్తా / క్రేట్ డిపాజిట్ (ఐచ్ఛికం)',
  billDepositSeparateHint: 'లాభం నుండి విడిగా లెక్కించబడుతుంది; తిరిగి ఇచ్చినప్పుడు వాపసు చేయబడుతుంది.',
  billContainerGunnyBag: 'బస్తా',
  billContainerGunnyBags: 'బస్తాలు',
  billContainerCrate: 'క్రేట్',
  billContainerCrates: 'క్రేట్లు',
  billContainerQtyLabel: 'సంఖ్య',
  billContainerDepositUnitLabel: 'డిపాజిట్ / ఒక్కోదానికి (₹)',
  billContainerReturnByLabel: 'తిరిగి ఇచ్చే గడువు',
  billReturnTodayEvening: 'ఈరోజు సాయంత్రం',
  billReturnTomorrow: 'రేపు',
  billReturnThreeDays: '3 రోజులు',
  billReturnCustomPlaceholder: 'YYYY-MM-DD HH:mm',
  billDepositHeldLabel: 'తిరిగి చెల్లించే డిపాజిట్',
  billDepositTokenTitle: 'తిరిగి చెల్లించే డిపాజిట్ టోకెన్',
  billDepositTokenRefundLine: 'తిరిగి ఇచ్చినప్పుడు పూర్తి {amount} వాపసు చేయబడుతుంది',
  billDepositReturnByShort: 'తిరిగి ఇచ్చే తేదీ',
  billOverdueBadge: 'గడువు ముగిసింది',
  billReturnBagsBtn: 'బస్తాలు వాపసు',
  billReturnQtyPrompt: 'ఇప్పుడు తిరిగి ఇస్తున్నవి',
  billConfirmReturnBtn: 'వాపసు & రీఫండ్ నిర్ధారించు',
  billRefundHandBackToast: '{qty} తిరిగి వచ్చాయి · {amount} వాపసు చేయండి.',
  billBagsOutSummary: '{remaining}/{total} బయట · డిపాజిట్ {amount}',
  billBagsAllReturned: 'అన్నీ తిరిగి వచ్చాయి & రీఫండ్ అయింది',
  billPaymentModeHeading: 'చెల్లింపు విధానం',
  billModeFullPaid: 'పూర్తిగా చెల్లించారు',
  billModePartialPay: 'పాక్షిక చెల్లింపు',
  billModeFullUdhaar: 'పూర్తి ఉధార్ (బాకీ)',
  billPaidNowLabel: 'ఇప్పుడు చెల్లించినది (₹)',
  billBalanceDueLabel: 'బాకీ మొత్తం (₹)',
  billTotalPayableNowLabel: 'ఇప్పుడు చెల్లించవలసినది',
  billCollectingNowLabel: 'ఇప్పుడు వసూలు',
  billPaymentSummaryTitle: 'చెల్లింపు సారాంశం',
  billPaidShort: 'చెల్లించినది',
  billDueShort: 'బాకీ',
  billTabAll: 'అన్నీ',
  billTabUdhaarDue: 'ఉధార్ / బాకీ',
  billTabPendingBags: 'బాకీ బస్తాలు',
  billCollectDueBtn: 'బాకీ వసూలు',
  billCollectAmountLabel: 'ఇప్పుడు వసూలు చేసిన మొత్తం (₹)',
  billConfirmCollectBtn: 'చెల్లింపు సేవ్ చేయండి',
  billDueCollectedToast: '{amount} వసూలు అయింది · మిగిలిన బాకీ {due}.',
  billDueClearedToast: '{amount} వసూలు అయింది · బిల్ పూర్తిగా క్లియర్ అయింది.',
  billUdhaarSavedToast: '{due} బాకీతో బిల్ సేవ్ అయింది. తదుపరి కస్టమర్‌కు సిద్ధం.',
  billNoPendingDues: 'ప్రస్తుతం పెండింగ్ ఉధార్ బాకీలు లేవు.',
  billNoPendingBags: 'తిరిగి రావలసిన బస్తాలు లేదా క్రేట్లు లేవు.',
  freshStockBtn: 'నేటి తాజా స్టాక్ షేర్',
  shopStallNameLabel: 'దుకాణం / స్టాల్ పేరు',
  shopOwnerNameLabel: 'యజమాని పేరు',
  shopPhoneOptionalLabel: 'దుకాణం ఫోన్ (ఐచ్ఛికం)',
  billOwnerLabel: 'యజమాని',
  billPhoneLabel: 'ఫోన్',
  billSharePdfWhatsappBtn: 'బిల్ షేర్ చేయండి (WhatsApp / PDF)',
  billGeneratingPdf: 'బిల్ PDF సిద్ధమవుతోంది…',
  billSharePdfDialogTitle: 'కస్టమర్ బిల్ PDF షేర్ చేయండి',
  billSendWhatsappDirectBtn: 'వాట్సాప్',
  billWhatsappShareSuccess: 'బిల్ PDF షేర్ చేయడానికి సిద్ధం.',
  billWhatsappOpenFailed: 'ఈ పరికరంలో WhatsApp తెరవలేకపోయాము.',
  billWhatsappLinkLabel: 'PDF బిల్ చూడండి / డౌన్‌లోడ్',
  rateBookBtn: 'రేట్ బుక్',
  rateBookChipsHeading: 'రేట్ బుక్ నుండి',
  rateBookManageBtn: 'నిర్వహించు',
  rateBookQtyLabel: 'పరిమాణం',
  rateBookUnitKg: '/కిలో',
  rateBookUnitBox: '/బాక్స్',
  rateBookUnitCrate: '/క్రేట్',
  rateBookUnitBundle: '/కట్ట',
  rateBookUnitPcs: '/పీస్',
  pricingTierLabel: 'ధర విధానం',
  pricingTierRetail: 'రిటైల్',
  pricingTierWholesale: 'హోల్‌సేల్',
  billPaymentMethodLabel: 'స్వీకరించిన విధానం',
  billPaymentMethodCash: 'నగదు',
  billPaymentMethodUpi: 'UPI',
  gallaBtn: 'నేటి గల్లా / క్లోజింగ్',
  khataBtn: 'కస్టమర్ ఖాతా',
  billBelowCostWarning: 'కొనుగోలు ధర కంటే తక్కువ',
  walletBalanceLabel: 'వాలెట్ బ్యాలెన్స్',
  walletApplyBtn: 'వాలెట్ వాడు ({amount})',
  walletAppliedBtn: 'వాలెట్ వర్తించింది',
  walletUsedLabel: 'వాడిన వాలెట్',
  walletCreditedLabel: 'వాలెట్ జమ (చిల్లర)',
  walletUpdatedBalanceLabel: 'కొత్త వాలెట్ బ్యాలెన్స్',
  walletReceiptHeading: 'కస్టమర్ వాలెట్ సారాంశం',
  walletChillarHeading: 'చిల్లర (Chillar) వాలెట్‌లో జమ చేయండి',
  walletChillarCustomBtn: 'ఇతర ₹',
  walletChillarCustomPlaceholder: 'చిల్లర మొత్తం (₹) నమోదు చేయండి',
  walletPhoneRequiredHint: 'చిల్లర వాలెట్‌లో సేవ్ చేయడానికి పైన కస్టమర్ ఫోన్ నంబర్ ఇవ్వండి.',
  walletChillarShort: 'వాలెట్‌కు',
  walletNetPayableLabel: 'నికర చెల్లింపు',
  noDataYet: 'ఇంకా డేటా లేదు.',
  exportErrorGeneric: 'షేర్ చేయడంలో లోపం జరిగింది.',
  ownerLockUnlockGallaSubtitle: 'నేటి గల్లా తెరవడానికి పిన్ లేదా ఫింగర్‌ప్రింట్ ధృవీకరించండి.',
  ownerLockUnlockKhataSubtitle: 'కస్టమర్ ఖాతా తెరవడానికి పిన్ లేదా ఫింగర్‌ప్రింట్ ధృవీకరించండి.',
  voiceInputStart: 'వాయిస్ ఇన్‌పుట్ ప్రారంభించండి',
  voiceInputStop: 'వాయిస్ ఇన్‌పుట్ ఆపండి',
  voiceListening: 'వింటోంది…',
  voiceLangSwitchLabel: 'వాయిస్ భాష మార్చండి',
  muddyBtnTitle: 'మాట్లాడి నమోదు చేయండి',
  muddyBtnSub: 'ఒకే వాక్యంలో కూలి, స్ప్రే & ఖర్చు నమోదు',
  muddyTitle: 'వాయిస్ తక్షణ నమోదు',
  muddySelectVoiceLang: 'మాట్లాడే భాషను ఎంచుకోండి (యాప్ భాషకు వేరు)',
  muddyTapToSpeak: 'మాట్లాడటానికి నొక్కండి',
  muddyListeningStop: 'వింటోంది... ఆపడానికి నొక్కండి',
  muddySpokenSentenceLabel: 'మాట్లాడిన వాక్యం (సవరించవచ్చు)',
  muddyTryExampleBtn: 'ఉదాహరణ చూడండి',
  muddyClearBtn: 'క్లియర్',
  muddySaveAllBtn: 'అన్నీ ({count}) సేవ్ చేయండి',
};

const taCopy: Partial<Copy> = {
  brandName: 'பிஎஸ் வாணி',
  vaani: 'வாணி',
  tagline: 'ஒவ்வொரு பண்ணையின் கதையும் ஒரே நாட்குறிப்பில்',
  greeting: 'உங்கள் பண்ணை, உங்கள் கதை.',
  intro: 'தினசரி விவசாய பணிகள், செலவுகள் மற்றும் பருவ பதிவுகளை ஒரே இடத்தில் வையுங்கள்.',
  addActivity: 'பணி சேர்க்க',
  activities: 'பணிகள்',
  plots: 'நிலங்கள்',
  season: 'நடப்பு பருவம்',
  recentActivities: 'சமீபத்திய பணிகள்',
  viewAll: 'அனைத்தையும் காண்க',
  noActivities: 'இன்னும் பணிகள் இல்லை',
  startDiary: 'உங்கள் நாட்குறிப்பைத் தொடங்க முதல் விவசாய பணியைச் சேர்க்கவும்.',
  farmerTools: 'விவசாயி கருவிகள்',
  diary: 'விவசாய நாட்குறிப்பு',
  diarySubtitle: 'உங்கள் பண்ணையில் நடக்கும் பணிகளின் எளிய பதிவு.',
  home: 'முகப்பு',
  farm: 'பண்ணை',
  records: 'பதிவுகள்',
  more: 'மேலும்',
  myFarm: 'என் பண்ணை',
  settingsSubtitle: 'மொழி மற்றும் செயலி அமைப்புகள்',
  language: 'செயலி மொழி',
  privacyTitle: 'உங்கள் தரவு, உங்கள் கட்டுப்பாடு',
  activityTitle: 'பணியின் பெயர்',
  activityPlaceholder: 'எ.கா. தக்காளி தோட்டத்திற்கு நீர் பாய்ச்சினேன்',
  category: 'பணி வகை',
  notes: 'குறிப்புகள் (விருப்பம்)',
  notesPlaceholder: 'அளவு, செலவு அல்லது பிற விவரங்கள்…',
  saveActivity: 'பணியை சேமி',
  requiredTitle: 'பணி பெயர் தேவை',
  enterActivity: 'தொடர பணியின் பெயரை உள்ளிடவும்.',
  deleteEntry: 'பணியை நீக்கவா?',
  deleteConfirm: 'இந்தப் பணி இந்தச் சாதனத்திலிருந்து நீக்கப்படும்.',
  cancel: 'ரத்து',
  delete: 'நீக்கு',
  save: 'சேமி',
  today: 'இன்று',
  invalidDate: 'YYYY-MM-DD வடிவத்தில் சரியான தேதியை உள்ளிடவும்.',
  requiredField: 'இந்த புலம் கட்டாயமானது.',
  editActivity: 'பணியை திருத்து',
  noneOption: 'ஏதுமில்லை',
  profileTab: 'சுயவிவரம்',
  plotsTab: 'நிலங்கள்',
  cropsTab: 'பயிர்கள்',
  farmName: 'பண்ணை பெயர்',
  farmNamePlaceholder: 'எ.கா. பசுமை பண்ணை',
  farmerName: 'விவசாயி பெயர்',
  farmerNamePlaceholder: 'எ.கா. முருகன்',
  village: 'கிராமம்',
  villagePlaceholder: 'எ.கா. பொள்ளாச்சி',
  taluk: 'வட்டம் / தாலுகா',
  talukPlaceholder: 'எ.கா. பொள்ளாச்சி',
  district: 'மாவட்டம்',
  districtPlaceholder: 'எ.கா. கோயம்புத்தூர்',
  stateField: 'மாநிலம்',
  statePlaceholder: 'எ.கா. தமிழ்நாடு',
  totalArea: 'மொத்த பரப்பளவு',
  unit: 'அலகு',
  addPlot: 'நிலம் சேர்க்க',
  editPlot: 'நிலம் திருத்து',
  plotName: 'நிலத்தின் பெயர்',
  plotArea: 'பரப்பளவு',
  addCrop: 'பயிர் சேர்க்க',
  editCrop: 'பயிர் திருத்து',
  cropName: 'பயிர் பெயர்',
  seasonField: 'பருவம்',
  sowingDate: 'விதைப்பு தேதி',
  expectedHarvestDate: 'எதிர்பார்க்கப்படும் அறுவடை தேதி',
  expenses: 'செலவுகள்',
  income: 'வருமானம்',
  addExpense: 'செலவு சேர்க்க',
  addIncome: 'வருமானம் சேர்க்க',
  amount: 'தொகை (₹)',
  financeCategory: 'வகை',
  financeDate: 'தேதி',
  totalExpenses: 'மொத்த செலவுகள்',
  totalIncome: 'மொத்த வருமானம்',
  netBalance: 'நிகர லாபம்',
  harvests: 'அறுவடைகள்',
  addHarvest: 'அறுவடை சேர்க்க',
  harvestDate: 'அறுவடை தேதி',
  quantity: 'அளவு',
  sellingPrice: 'விற்பனை விலை',
  buyer: 'வாங்குபவர்',
  recordsOverviewTab: 'சுருக்கம்',
  financeTab: 'செலவு / வரவு',
  harvestsTab: 'அறுவடைகள்',
  marketTab: 'சந்தை',
  backupRestore: 'காப்புப்பிரதி & மீட்பு',
  account: 'கணக்கு',
  signIn: 'உள்நுழைக',
  signOut: 'வெளியேறு',
  createAccount: 'கணக்கு உருவாக்கு',
  syncNow: 'இப்போது ஒத்திசை',
  syncing: 'ஒத்திசைக்கிறது…',
  workspaces: 'பணியிடங்கள்',
  notificationsTitle: 'அறிவிப்புகள் & அலாரங்கள்',
  date: 'தேதி',
  notesOptional: 'குறிப்புகள் (விருப்பம்)',
  saving: 'சேமிக்கிறது…',
  quickBillTitle: 'விரைவு வாடிக்கையாளர் பில்',
  quickBillSubtitle: 'தட்டச்சு அல்லது குரல் மூலம் பொருட்களைச் சேர்த்து, கட்டணம் & PDF பில் QR காட்டவும்.',
  customerNameOptionalLabel: 'வாடிக்கையாளர் பெயர் (விருப்பம்)',
  customerNamePlaceholder: 'எ.கா. சுரேஷ் / வாடிக்கையாளர்',
  billCustomerWhatsappLabel: 'வாடிக்கையாளர் WhatsApp எண் (விருப்பம்)',
  billCustomerWhatsappPlaceholder: '10 இலக்க WhatsApp எண் (விருப்பம்)',
  billItemsHeading: 'பொருட்கள்',
  addBillItemBtn: 'பொருள் சேர்',
  billItemNamePlaceholder: 'பொருள் பெயர் (எ.கா. தக்காளி)',
  billItemPricePlaceholder: 'விலை ₹',
  billTotalPriceLabel: 'மொத்த விலை',
  showPaymentAndBillQrBtn: 'கட்டணம் & பில் QR காட்டு',
  billAtLeastOneItemError: 'குறைந்தது ஒரு பொருளின் பெயர் அல்லது விலையை உள்ளிடவும்.',
  billInvalidPriceError: 'கட்டண QR உருவாக்க 0-க்கு மேல் சரியான விலையை உள்ளிடவும்.',
  billQrModalTitle: 'வாடிக்கையாளர் செக்கவுட் QR',
  billQrTabPayUpi: '{amount} செலுத்து (UPI QR)',
  billQrTabPdfBill: 'வாடிக்கையாளர் PDF பில் QR',
  billQrDynamicUpiOption: 'டைனமிக் UPI',
  billQrScannerOption: 'ஸ்கேனர் {num}',
  billQrScanToPayHint: 'சரியான தொகையைச் செலுத்த PhonePe, GPay, Paytm அல்லது எந்த UPI ஆப் மூலமும் ஸ்கேன் செய்யவும்.',
  billQrUpiNotConfigured: 'உங்கள் UPI ID அமைக்கவும் அல்லது கணக்கு → கட்டண அமைப்பில் ஸ்கேனர் படங்களைப் பதிவேற்றவும்.',
  billQrPdfHint: 'PDF பில்லை உடனடியாகப் பார்க்கவும் பதிவிறக்கவும் போன் கேமராவில் ஸ்கேன் செய்யவும்.',
  billQrKeepOpenHint: 'கட்டணம் முடிந்தது அல்லது பில் ரத்து அழுத்தும் வரை திரை திறந்திருக்கும்.',
  billPaymentDoneCloseBtn: 'கட்டணம் முடிந்தது / மூடு',
  billCancelBtn: 'பில்லை ரத்து செய்',
  billPaidSuccessToast: 'பில் செலுத்தப்பட்டது. அடுத்த வாடிக்கையாளருக்குத் தயார்.',
  billNumberLabel: 'பில் எண்',
  recentBillsHeading: 'சமீபத்திய வாடிக்கையாளர் பில்கள்',
  billStatusPaid: 'செலுத்தப்பட்டது',
  billStatusPending: 'பாக்கி',
  billStatusCancelled: 'ரத்து',
  paymentSetupTitle: 'உரிமையாளர் கட்டணம் & ஸ்கேனர் அமைப்பு',
  paymentSetupSubtitle: 'விரைவு பில்லிங்கிற்கு 3 கட்டண QR ஸ்கேனர்களைப் பதிவேற்றி உங்கள் UPI ID அமைக்கவும்.',
  paymentScannersHeading: 'கட்டண QR ஸ்கேனர்கள் (அதிகபட்சம் 3)',
  paymentScannerSlotLabel: 'ஸ்கேனர் {num}',
  paymentScannerUploadBtn: 'பதிவேற்று',
  paymentScannerReplaceBtn: 'மாற்று',
  paymentScannerRemoveBtn: 'நீக்கு',
  ownerUpiIdLabel: 'உரிமையாளர் UPI ID',
  ownerUpiIdPlaceholder: 'எ.கா. myshop@upi',
  savePaymentSetupBtn: 'கட்டண அமைப்பைச் சேமி',
  paymentSetupSavedMsg: 'கட்டண அமைப்புகள் இந்த சாதனத்தில் சேமிக்கப்பட்டன.',
  webReceiptTitle: 'பிஎஸ் வாணி வாடிக்கையாளர் பில்',
  webReceiptShopLabel: 'கடை / பண்ணை',
  webReceiptCustomerLabel: 'வாடிக்கையாளர்',
  webReceiptDateLabel: 'தேதி',
  webReceiptItemCol: 'பொருள்',
  webReceiptQtyCol: 'அளவு',
  webReceiptPriceCol: 'விலை',
  webReceiptGrandTotal: 'மொத்த தொகை',
  webReceiptDownloadPdfBtn: 'PDF பில் பதிவிறக்கு',
  webReceiptOpenAppBtn: 'பிஎஸ் வாணி செயலி திற',
  webReceiptPoweredBy: 'பிஎஸ் வாணி · பூமிசக்தி மூலம் உருவாக்கப்பட்டது',
  billDiscountHeading: 'மாலை தள்ளுபடி / விரைவு டிஸ்கவுண்ட்',
  billDiscountNone: 'தள்ளுபடி இல்லை',
  billDiscount10Off: '10% தள்ளுபடி',
  billDiscount20Off: '20% தள்ளுபடி',
  billDiscountFlatOff: 'நேரடி ₹ தள்ளுபடி',
  billDiscountFlatPlaceholder: '₹ தள்ளுபடி உள்ளிடவும்',
  billSubtotalLabel: 'பொருட்கள் கூட்டுத்தொகை',
  billClearanceSavingsLabel: 'தள்ளுபடி சேமிப்பு',
  billProduceTotalLabel: 'விளைபொருள் நிகர தொகை',
  billDepositToggleHeading: 'சாக்கு / கிரேட் வைப்புத்தொகை (விருப்பம்)',
  billDepositSeparateHint: 'லாபத்திலிருந்து தனியாக கணக்கிடப்படும்; திரும்பக் கொடுத்தால் திருப்பித் தரப்படும்.',
  billContainerGunnyBag: 'சாக்கு',
  billContainerGunnyBags: 'சாக்குகள்',
  billContainerCrate: 'கிரேட்',
  billContainerCrates: 'கிரேட்கள்',
  billContainerQtyLabel: 'எண்ணிக்கை',
  billContainerDepositUnitLabel: 'வைப்பு / ஒன்றுக்கு (₹)',
  billContainerReturnByLabel: 'திரும்பக் கொடுக்கும் கெடு',
  billReturnTodayEvening: 'இன்று மாலை',
  billReturnTomorrow: 'நாளை',
  billReturnThreeDays: '3 நாட்கள்',
  billReturnCustomPlaceholder: 'YYYY-MM-DD HH:mm',
  billDepositHeldLabel: 'திரும்பத் தரும் வைப்பு',
  billDepositTokenTitle: 'திரும்பத் தரும் வைப்பு டோக்கன்',
  billDepositTokenRefundLine: 'திரும்பக் கொடுத்தால் முழு {amount} திருப்பித் தரப்படும்',
  billDepositReturnByShort: 'திரும்பும் தேதி',
  billOverdueBadge: 'கெடு கடந்தது',
  billReturnBagsBtn: 'சாக்குகள் திரும்பு',
  billReturnQtyPrompt: 'இப்போது திரும்புபவை',
  billConfirmReturnBtn: 'திரும்புதல் & பணம் உறுதி',
  billRefundHandBackToast: '{qty} திரும்பியது · {amount} வாடிக்கையாளருக்குத் திருப்பித் தரவும்.',
  billBagsOutSummary: '{remaining}/{total} வெளியில் · வைப்பு {amount}',
  billBagsAllReturned: 'அனைத்தும் திரும்பி பணம் வழங்கப்பட்டது',
  billPaymentModeHeading: 'கட்டண முறை',
  billModeFullPaid: 'முழுவதும் செலுத்தப்பட்டது',
  billModePartialPay: 'பகுதி கட்டணம்',
  billModeFullUdhaar: 'முழு கடன் (பாக்கி)',
  billPaidNowLabel: 'இப்போது செலுத்தியது (₹)',
  billBalanceDueLabel: 'பாக்கி தொகை (₹)',
  billTotalPayableNowLabel: 'இப்போது செலுத்த வேண்டியது',
  billCollectingNowLabel: 'இப்போது வசூல்',
  billPaymentSummaryTitle: 'கட்டணச் சுருக்கம்',
  billPaidShort: 'செலுத்தியது',
  billDueShort: 'பாக்கி',
  billTabAll: 'அனைத்தும்',
  billTabUdhaarDue: 'கடன் / பாக்கி',
  billTabPendingBags: 'பாக்கி சாக்குகள்',
  billCollectDueBtn: 'பாக்கி வசூலி',
  billCollectAmountLabel: 'இப்போது வசூலித்த தொகை (₹)',
  billConfirmCollectBtn: 'கட்டணம் சேமி',
  billDueCollectedToast: '{amount} வசூலிக்கப்பட்டது · மீதி பாக்கி {due}.',
  billDueClearedToast: '{amount} வசூலிக்கப்பட்டது · பில் முழுவதும் முடிந்தது.',
  billUdhaarSavedToast: '{due} பாக்கியுடன் பில் சேமிக்கப்பட்டது.',
  billNoPendingDues: 'தற்போது நிலுவை பாக்கிகள் எதுவுமில்லை.',
  billNoPendingBags: 'திரும்ப வரவேண்டிய சாக்குகள் அல்லது கிரேட்கள் இல்லை.',
  freshStockBtn: 'இன்றைய புதிய ஸ்டாக் பகிர்',
  shopStallNameLabel: 'கடை / ஸ்டால் பெயர்',
  shopOwnerNameLabel: 'உரிமையாளர் பெயர்',
  shopPhoneOptionalLabel: 'கடை போன் (விருப்பம்)',
  billOwnerLabel: 'உரிமையாளர்',
  billPhoneLabel: 'போன்',
  billSharePdfWhatsappBtn: 'பில் பகிர் (WhatsApp / PDF)',
  billGeneratingPdf: 'பில் PDF தயாராகிறது…',
  billSharePdfDialogTitle: 'வாடிக்கையாளர் பில் PDF பகிர்',
  billSendWhatsappDirectBtn: 'வாட்ஸ்அப்',
  billWhatsappShareSuccess: 'பில் PDF பகிரத் தயார்.',
  billWhatsappOpenFailed: 'இந்த சாதனத்தில் WhatsApp திறக்க முடியவில்லை.',
  billWhatsappLinkLabel: 'PDF பில் பார் / பதிவிறக்கு',
  rateBookBtn: 'விலை புத்தகம்',
  rateBookChipsHeading: 'விலை புத்தகத்திலிருந்து',
  rateBookManageBtn: 'நிர்வகி',
  rateBookQtyLabel: 'அளவு',
  rateBookUnitKg: '/கிலோ',
  rateBookUnitBox: '/பெட்டி',
  rateBookUnitCrate: '/கிரேட்',
  rateBookUnitBundle: '/கட்டு',
  rateBookUnitPcs: '/பீஸ்',
  pricingTierLabel: 'விலை வகை',
  pricingTierRetail: 'சில்லறை',
  pricingTierWholesale: 'மொத்த விலை',
  billPaymentMethodLabel: 'பெற்ற முறை',
  billPaymentMethodCash: 'ரொக்கம்',
  billPaymentMethodUpi: 'UPI',
  gallaBtn: 'இன்றைய கல்லா / மூடல்',
  khataBtn: 'வாடிக்கையாளர் கணக்கு',
  billBelowCostWarning: 'வாங்கிய விலையை விடக் குறைவு',
  walletBalanceLabel: 'வாலட் இருப்பு',
  walletApplyBtn: 'வாலட் பயன்படுத்து ({amount})',
  walletAppliedBtn: 'வாலட் பயன்படுத்தப்பட்டது',
  walletUsedLabel: 'பயன்படுத்திய வாலட்',
  walletCreditedLabel: 'வாலட் வரவு (சில்லறை)',
  walletUpdatedBalanceLabel: 'புதிய வாலட் இருப்பு',
  walletReceiptHeading: 'வாடிக்கையாளர் வாலட் சுருக்கம்',
  walletChillarHeading: 'சில்லறை (Chillar) வாலட்டில் சேர்',
  walletChillarCustomBtn: 'மற்ற ₹',
  walletChillarCustomPlaceholder: 'சில்லறை தொகை (₹) உள்ளிடவும்',
  walletPhoneRequiredHint: 'சில்லறையை வாலட்டில் சேமிக்க மேலே வாடிக்கையாளர் போன் எண்ணை இடவும்.',
  walletChillarShort: 'வாலட்டிற்கு',
  walletNetPayableLabel: 'நிகர செலுத்த வேண்டியது',
  noDataYet: 'இன்னும் தரவு இல்லை.',
  exportErrorGeneric: 'பகிர்வதில் பிழை ஏற்பட்டது.',
  ownerLockUnlockGallaSubtitle: 'இன்றைய கல்லாவைத் திறக்க PIN அல்லது கைரேகை உறுதிப்படுத்தவும்.',
  ownerLockUnlockKhataSubtitle: 'வாடிக்கையாளர் கணக்கைத் திறக்க PIN அல்லது கைரேகை உறுதிப்படுத்தவும்.',
  voiceInputStart: 'குரல் உள்ளீட்டைத் தொடங்கு',
  voiceInputStop: 'குரல் உள்ளீட்டை நிறுத்து',
  voiceListening: 'கேட்கிறது…',
  voiceLangSwitchLabel: 'குரல் மொழியை மாற்று',
  muddyBtnTitle: 'பேசி உடனடி பதிவு',
  muddyBtnSub: 'ஒரே வாக்கியத்தில் கூலி, மருந்து & செலவு பதிவு',
  muddyTitle: 'குரல் உடனடி பதிவு',
  muddySelectVoiceLang: 'பேசும் மொழியைத் தேர்ந்தெடுக்கவும் (செயலி மொழிக்கு தனி)',
  muddyTapToSpeak: 'பேச தட்டவும்',
  muddyListeningStop: 'கேட்கிறது... நிறுத்த தட்டவும்',
  muddySpokenSentenceLabel: 'பேசிய வாக்கியம் (திருத்தலாம்)',
  muddyTryExampleBtn: 'உதாரணம்',
  muddyClearBtn: 'அழி',
  muddySaveAllBtn: 'அனைத்தையும் ({count}) சேமி',
};

const mlCopy: Partial<Copy> = {
  brandName: 'ബിഎസ് വാണി',
  vaani: 'വാണി',
  tagline: 'ഓരോ കൃഷിയിടത്തിന്റെയും കഥ, ഒറ്റ ഡയറിയിൽ',
  greeting: 'നിങ്ങളുടെ കൃഷിയിടം, നിങ്ങളുടെ കഥ.',
  intro: 'ദൈനംദിന കൃഷിപ്പണികളും ചെലവുകളും വിളവെടുപ്പ് രേഖകളും ഒരിടത്ത് സൂക്ഷിക്കുക.',
  addActivity: 'പ്രവർത്തനം ചേർക്കുക',
  activities: 'പ്രവർത്തനങ്ങൾ',
  plots: 'പറമ്പുകൾ',
  season: 'നിലവിലെ സീസൺ',
  recentActivities: 'സമീപകാല പ്രവർത്തനങ്ങൾ',
  viewAll: 'എല്ലാം കാണുക',
  noActivities: 'പ്രവർത്തനങ്ങൾ ഇതുവരെ ഇല്ല',
  startDiary: 'നിങ്ങളുടെ ഡയറി തുടങ്ങാൻ ആദ്യത്തെ കൃഷിപ്പണി ചേർക്കുക.',
  farmerTools: 'കർഷക ഉപകരണങ്ങൾ',
  diary: 'കൃഷി ഡയറി',
  diarySubtitle: 'നിങ്ങളുടെ കൃഷിയിടത്തിലെ ദൈനംദിന പണികളുടെ ലളിതമായ രേഖ.',
  home: 'ഹോം',
  farm: 'കൃഷിയിടം',
  records: 'രേഖകൾ',
  more: 'കൂടുതൽ',
  myFarm: 'എന്റെ കൃഷിയിടം',
  settingsSubtitle: 'ഭാഷയും ആപ്പ് ക്രമീകരണങ്ങളും',
  language: 'ആപ്പ് ഭാഷ',
  privacyTitle: 'നിങ്ങളുടെ ഡാറ്റ, നിങ്ങളുടെ നിയന്ത്രണം',
  activityTitle: 'പ്രവർത്തനത്തിന്റെ പേര്',
  activityPlaceholder: 'ഉദാ. തക്കാളി തോട്ടത്തിൽ നനച്ചു',
  category: 'പ്രവർത്തന തരം',
  notes: 'കുറിപ്പുകൾ (ഐച്ഛികം)',
  notesPlaceholder: 'അളവ്, ചെലവ് അല്ലെങ്കിൽ മറ്റ് വിവരങ്ങൾ…',
  saveActivity: 'പ്രവർത്തനം സേവ് ചെയ്യുക',
  requiredTitle: 'പ്രവർത്തനത്തിന്റെ പേര് ആവശ്യമാണ്',
  enterActivity: 'തുടരാൻ പ്രവർത്തനത്തിന്റെ പേര് നൽകുക.',
  deleteEntry: 'പ്രവർത്തനം നീക്കം ചെയ്യണോ?',
  deleteConfirm: 'ഈ പ്രവർത്തനം ഈ ഉപകരണത്തിൽ നിന്ന് നീക്കം ചെയ്യും.',
  cancel: 'റദ്ദാക്കുക',
  delete: 'നീക്കുക',
  save: 'സേവ്',
  today: 'ഇന്ന്',
  invalidDate: 'YYYY-MM-DD രൂപത്തിൽ ശരിയായ തീയതി നൽകുക.',
  requiredField: 'ഈ ഫീൽഡ് നിർബന്ധമാണ്.',
  editActivity: 'പ്രവർത്തനം എഡിറ്റ് ചെയ്യുക',
  noneOption: 'ഒന്നുമില്ല',
  profileTab: 'പ്രൊഫൈൽ',
  plotsTab: 'പറമ്പുകൾ',
  cropsTab: 'വിളകൾ',
  farmName: 'കൃഷിയിടത്തിന്റെ പേര്',
  farmNamePlaceholder: 'ഉദാ. ഹരിത ഫാം',
  farmerName: 'കർഷകന്റെ പേര്',
  farmerNamePlaceholder: 'ഉദാ. രാജേഷ്',
  village: 'ഗ്രാമം',
  villagePlaceholder: 'ഉദാ. പാലക്കാട്',
  taluk: 'താലൂക്ക്',
  talukPlaceholder: 'ഉദാ. ആലത്തൂർ',
  district: 'ജില്ല',
  districtPlaceholder: 'ഉദാ. പാലക്കാട്',
  stateField: 'സംസ്ഥാനം',
  statePlaceholder: 'ഉദാ. കേരളം',
  totalArea: 'ആകെ വിസ്തീർണ്ണം',
  unit: 'യൂണിറ്റ്',
  addPlot: 'പറമ്പ് ചേർക്കുക',
  editPlot: 'പറമ്പ് എഡിറ്റ് ചെയ്യുക',
  plotName: 'പറമ്പിന്റെ പേര്',
  plotArea: 'വിസ്തീർണ്ണം',
  addCrop: 'വിള ചേർക്കുക',
  editCrop: 'വിള എഡിറ്റ് ചെയ്യുക',
  cropName: 'വിളയുടെ പേര്',
  seasonField: 'സീസൺ',
  sowingDate: 'വിതച്ച തീയതി',
  expectedHarvestDate: 'പ്രതീക്ഷിക്കുന്ന വിളവെടുപ്പ് തീയതി',
  expenses: 'ചെലവുകൾ',
  income: 'വരുമാനം',
  addExpense: 'ചെലവ് ചേർക്കുക',
  addIncome: 'വരുമാനം ചേർക്കുക',
  amount: 'തുക (₹)',
  financeCategory: 'വിഭാഗം',
  financeDate: 'തീയതി',
  totalExpenses: 'ആകെ ചെലവ്',
  totalIncome: 'ആകെ വരുമാനം',
  netBalance: 'അറ്റാദായം',
  harvests: 'വിളവെടുപ്പുകൾ',
  addHarvest: 'വിളവെടുപ്പ് ചേർക്കുക',
  harvestDate: 'വിളവെടുപ്പ് തീയതി',
  quantity: 'അളവ്',
  sellingPrice: 'വിൽപ്പന വില',
  buyer: 'വാങ്ങുന്നയാൾ',
  recordsOverviewTab: 'ചുരുക്കം',
  financeTab: 'ചെലവ് / വരുമാനം',
  harvestsTab: 'വിളവെടുപ്പ്',
  marketTab: 'മാർക്കറ്റ്',
  backupRestore: 'ബാക്കപ്പ് & റീസ്റ്റോർ',
  account: 'അക്കൗണ്ട്',
  signIn: 'സൈൻ ഇൻ',
  signOut: 'സൈൻ ഔട്ട്',
  createAccount: 'അക്കൗണ്ട് സൃഷ്ടിക്കുക',
  syncNow: 'ഇപ്പോൾ സിങ്ക് ചെയ്യുക',
  syncing: 'സിങ്ക് ചെയ്യുന്നു…',
  workspaces: 'വർക്ക്‌സ്പേസുകൾ',
  notificationsTitle: 'നോട്ടിഫിക്കേഷനുകളും അലാറങ്ങളും',
  date: 'തീയതി',
  notesOptional: 'കുറിപ്പുകൾ (ഐച്ഛികം)',
  saving: 'സേവ് ചെയ്യുന്നു…',
  quickBillTitle: 'ക്വിക്ക് കസ്റ്റമർ ബിൽ',
  quickBillSubtitle: 'ടൈപ്പ് ചെയ്തോ സംസാരിച്ചോ ഇനങ്ങൾ ചേർക്കുക, തുടർന്ന് പേയ്‌മെന്റ് & PDF ബിൽ QR കാണിക്കുക.',
  customerNameOptionalLabel: 'കസ്റ്റമറുടെ പേര് (ഐച്ഛികം)',
  customerNamePlaceholder: 'ഉദാ. സുരേഷ് / കസ്റ്റമർ',
  billCustomerWhatsappLabel: 'കസ്റ്റമറുടെ WhatsApp നമ്പർ (ഐച്ഛികം)',
  billCustomerWhatsappPlaceholder: '10 അക്ക WhatsApp നമ്പർ (ഐച്ഛികം)',
  billItemsHeading: 'ഇനങ്ങൾ',
  addBillItemBtn: 'ഇനം ചേർക്കുക',
  billItemNamePlaceholder: 'ഇനത്തിന്റെ പേര് (ഉദാ. തക്കാളി)',
  billItemPricePlaceholder: 'വില ₹',
  billTotalPriceLabel: 'ആകെ വില',
  showPaymentAndBillQrBtn: 'പേയ്‌മെന്റ് & ബിൽ QR കാണിക്കുക',
  billAtLeastOneItemError: 'കുറഞ്ഞത് ഒരു ഇനത്തിന്റെ പേരോ വിലയോ നൽകുക.',
  billInvalidPriceError: 'പേയ്‌മെന്റ് QR തയ്യാറാക്കാൻ 0-നേക്കാൾ കൂടിയ വില നൽകുക.',
  billQrModalTitle: 'കസ്റ്റമർ ചെക്ക്ഔട്ട് QR',
  billQrTabPayUpi: '{amount} അടയ്ക്കുക (UPI QR)',
  billQrTabPdfBill: 'കസ്റ്റമർ PDF ബിൽ QR',
  billQrDynamicUpiOption: 'ഡൈനാമിക് UPI',
  billQrScannerOption: 'സ്കാനർ {num}',
  billQrScanToPayHint: 'കൃത്യമായ തുക അടയ്ക്കാൻ PhonePe, GPay, Paytm അല്ലെങ്കിൽ ഏതെങ്കിലും UPI ആപ്പ് ഉപയോഗിച്ച് സ്കാൻ ചെയ്യുക.',
  billQrUpiNotConfigured: 'നിങ്ങളുടെ UPI ID സജ്ജമാക്കുക അല്ലെങ്കിൽ അക്കൗണ്ട് → പേയ്‌മെന്റ് സെറ്റപ്പിൽ സ്കാനർ ചിത്രങ്ങൾ അപ്‌ലോഡ് ചെയ്യുക.',
  billQrPdfHint: 'PDF ബിൽ ഉടൻ കാണാനും ഡൗൺലോഡ് ചെയ്യാനും ഫോൺ ക്യാമറയിൽ സ്കാൻ ചെയ്യുക.',
  billQrKeepOpenHint: 'പേയ്‌മെന്റ് പൂർത്തിയായി അല്ലെങ്കിൽ ബിൽ റദ്ദാക്കുക അമർത്തുന്നത് വരെ സ്ക്രീൻ തുറന്നിരിക്കും.',
  billPaymentDoneCloseBtn: 'പേയ്‌മെന്റ് പൂർത്തിയായി / അടയ്ക്കുക',
  billCancelBtn: 'ബിൽ റദ്ദാക്കുക',
  billPaidSuccessToast: 'ബിൽ അടച്ചു. അടുത്ത ഉപഭോക്താവിന് തയ്യാർ.',
  billNumberLabel: 'ബിൽ നമ്പർ',
  recentBillsHeading: 'സമീപകാല കസ്റ്റമർ ബില്ലുകൾ',
  billStatusPaid: 'അടച്ചു',
  billStatusPending: 'ബാക്കി',
  billStatusCancelled: 'റദ്ദാക്കി',
  paymentSetupTitle: 'ഉടമ പേയ്‌മെന്റ് & സ്കാനർ സെറ്റപ്പ്',
  paymentSetupSubtitle: 'ക്വിക്ക് ബില്ലിംഗിനായി 3 പേയ്‌മെന്റ് QR സ്കാനറുകൾ അപ്‌ലോഡ് ചെയ്ത് UPI ID സജ്ജമാക്കുക.',
  paymentScannersHeading: 'പേയ്‌മെന്റ് QR സ്കാനറുകൾ (പരമാവധി 3)',
  paymentScannerSlotLabel: 'സ്കാനർ {num}',
  paymentScannerUploadBtn: 'അപ്‌ലോഡ്',
  paymentScannerReplaceBtn: 'മാറ്റുക',
  paymentScannerRemoveBtn: 'നീക്കുക',
  ownerUpiIdLabel: 'ഉടമയുടെ UPI ID',
  ownerUpiIdPlaceholder: 'ഉദാ. myshop@upi',
  savePaymentSetupBtn: 'പേയ്‌മെന്റ് സെറ്റപ്പ് സേവ് ചെയ്യുക',
  paymentSetupSavedMsg: 'പേയ്‌മെന്റ് ക്രമീകരണങ്ങൾ ഈ ഉപകരണത്തിൽ സേവ് ചെയ്തു.',
  webReceiptTitle: 'ബിഎസ് വാണി കസ്റ്റമർ ബിൽ',
  webReceiptShopLabel: 'കട / ഫാം',
  webReceiptCustomerLabel: 'ഉപഭോക്താവ്',
  webReceiptDateLabel: 'തീയതി',
  webReceiptItemCol: 'ഇനം',
  webReceiptQtyCol: 'അളവ്',
  webReceiptPriceCol: 'വില',
  webReceiptGrandTotal: 'ആകെ തുക',
  webReceiptDownloadPdfBtn: 'PDF ബിൽ ഡൗൺലോഡ്',
  webReceiptOpenAppBtn: 'ബിഎസ് വാണി ആപ്പ് തുറക്കുക',
  webReceiptPoweredBy: 'ബിഎസ് വാണി · ഭൂമിശക്തി വഴി തയ്യാറാക്കിയത്',
  billDiscountHeading: 'വൈകുന്നേരത്തെ ക്ലിയറൻസ് / വേഗത്തിലുള്ള ഡിസ്കൗണ്ട്',
  billDiscountNone: 'ഡിസ്കൗണ്ട് ഇല്ല',
  billDiscount10Off: '10% കിഴിവ്',
  billDiscount20Off: '20% കിഴിവ്',
  billDiscountFlatOff: 'നേരിട്ട് ₹ കിഴിവ്',
  billDiscountFlatPlaceholder: '₹ ഡിസ്കൗണ്ട് നൽകുക',
  billSubtotalLabel: 'ഇനങ്ങളുടെ ആകെ',
  billClearanceSavingsLabel: 'ക്ലിയറൻസ് കിഴിവ്',
  billProduceTotalLabel: 'വിളയുടെ അറ്റ തുക',
  billDepositToggleHeading: 'ചാക്ക് / ക്രേറ്റ് നിക്ഷേപം (ഐച്ഛികം)',
  billDepositSeparateHint: 'ലാഭത്തിൽ നിന്ന് വേറിട്ട് കണക്കാക്കുന്നു; തിരികെ നൽകുമ്പോൾ തുക മടക്കി നൽകും.',
  billContainerGunnyBag: 'ചാക്ക്',
  billContainerGunnyBags: 'ചാക്കുകൾ',
  billContainerCrate: 'ക്രേറ്റ്',
  billContainerCrates: 'ക്രേറ്റുകൾ',
  billContainerQtyLabel: 'എണ്ണം',
  billContainerDepositUnitLabel: 'നിക്ഷേപം / ഒന്നിന് (₹)',
  billContainerReturnByLabel: 'തിരികെ നൽകേണ്ട സമയം',
  billReturnTodayEvening: 'ഇന്ന് വൈകിട്ട്',
  billReturnTomorrow: 'നാളെ',
  billReturnThreeDays: '3 ദിവസം',
  billReturnCustomPlaceholder: 'YYYY-MM-DD HH:mm',
  billDepositHeldLabel: 'തിരികെ നൽകുന്ന നിക്ഷേപം',
  billDepositTokenTitle: 'തിരികെ നൽകുന്ന നിക്ഷേപ ടോക്കൺ',
  billDepositTokenRefundLine: 'തിരികെ നൽകുമ്പോൾ മുഴുവൻ {amount} മടക്കി നൽകും',
  billDepositReturnByShort: 'തിരികെ നൽകേണ്ടത്',
  billOverdueBadge: 'സമയം കഴിഞ്ഞു',
  billReturnBagsBtn: 'ചാക്കുകൾ തിരികെ',
  billReturnQtyPrompt: 'ഇപ്പോൾ തിരികെ നൽകുന്നത്',
  billConfirmReturnBtn: 'തിരികെ വാങ്ങലും റീഫണ്ടും ഉറപ്പാക്കുക',
  billRefundHandBackToast: '{qty} തിരികെ ലഭിച്ചു · {amount} ഉപഭോക്താവിന് മടക്കി നൽകുക.',
  billBagsOutSummary: '{remaining}/{total} പുറത്ത് · നിക്ഷേപം {amount}',
  billBagsAllReturned: 'എല്ലാം തിരികെ ലഭിച്ചു & റീഫണ്ട് ചെയ്തു',
  billPaymentModeHeading: 'പേയ്‌മെന്റ് രീതി',
  billModeFullPaid: 'മുഴുവൻ അടച്ചു',
  billModePartialPay: 'ഭാഗിക പേയ്‌മെന്റ്',
  billModeFullUdhaar: 'മുഴുവൻ ഉധാർ (ബാക്കി)',
  billPaidNowLabel: 'ഇപ്പോൾ അടച്ചത് (₹)',
  billBalanceDueLabel: 'ബാക്കി തുക (₹)',
  billTotalPayableNowLabel: 'ഇപ്പോൾ അടയ്ക്കേണ്ട തുക',
  billCollectingNowLabel: 'ഇപ്പോൾ വാങ്ങുന്നത്',
  billPaymentSummaryTitle: 'പേയ്‌മെന്റ് സംഗ്രഹം',
  billPaidShort: 'അടച്ചത്',
  billDueShort: 'ബാക്കി',
  billTabAll: 'എല്ലാം',
  billTabUdhaarDue: 'ഉധാർ / ബാക്കി',
  billTabPendingBags: 'ബാക്കി ചാക്കുകൾ',
  billCollectDueBtn: 'ബാക്കി വാങ്ങുക',
  billCollectAmountLabel: 'ഇപ്പോൾ വാങ്ങിയ തുക (₹)',
  billConfirmCollectBtn: 'പേയ്‌മെന്റ് സേവ് ചെയ്യുക',
  billDueCollectedToast: '{amount} വാങ്ങി · ശേഷിക്കുന്ന ബാക്കി {due}.',
  billDueClearedToast: '{amount} വാങ്ങി · ബിൽ പൂർണ്ണമായി തീർത്തു.',
  billUdhaarSavedToast: '{due} ബാക്കിയുമായി ബിൽ സേവ് ചെയ്തു.',
  billNoPendingDues: 'നിലവിൽ ബാക്കി ഉധാർ തുകകളില്ല.',
  billNoPendingBags: 'തിരികെ ലഭിക്കാനുള്ള ചാക്കുകളോ ക്രേറ്റുകളോ ഇല്ല.',
  freshStockBtn: 'ഇന്നത്തെ പുതിയ സ്റ്റോക്ക് പങ്കിടുക',
  shopStallNameLabel: 'കടയുടെ / സ്റ്റാളിന്റെ പേര്',
  shopOwnerNameLabel: 'ഉടമയുടെ പേര്',
  shopPhoneOptionalLabel: 'കടയുടെ ഫോൺ (ഐച്ഛികം)',
  billOwnerLabel: 'ഉടമ',
  billPhoneLabel: 'ഫോൺ',
  billSharePdfWhatsappBtn: 'ബിൽ പങ്കിടുക (WhatsApp / PDF)',
  billGeneratingPdf: 'ബിൽ PDF തയ്യാറാകുന്നു…',
  billSharePdfDialogTitle: 'കസ്റ്റമർ ബിൽ PDF പങ്കിടുക',
  billSendWhatsappDirectBtn: 'വാട്ട്‌സ്ആപ്പ്',
  billWhatsappShareSuccess: 'ബിൽ PDF പങ്കിടാൻ തയ്യാർ.',
  billWhatsappOpenFailed: 'ഈ ഉപകരണത്തിൽ WhatsApp തുറക്കാൻ കഴിഞ്ഞില്ല.',
  billWhatsappLinkLabel: 'PDF ബിൽ കാണുക / ഡൗൺലോഡ്',
  rateBookBtn: 'റേറ്റ് ബുക്ക്',
  rateBookChipsHeading: 'റേറ്റ് ബുക്കിൽ നിന്ന്',
  rateBookManageBtn: 'കൈകാര്യം ചെയ്യുക',
  rateBookQtyLabel: 'അളവ്',
  rateBookUnitKg: '/കിലോ',
  rateBookUnitBox: '/ബോക്സ്',
  rateBookUnitCrate: '/ക്രേറ്റ്',
  rateBookUnitBundle: '/കെട്ട്',
  rateBookUnitPcs: '/എണ്ണം',
  pricingTierLabel: 'വില വിഭാഗം',
  pricingTierRetail: 'റീട്ടെയിൽ',
  pricingTierWholesale: 'ഹോൾസെയിൽ',
  billPaymentMethodLabel: 'സ്വീകരിച്ച രീതി',
  billPaymentMethodCash: 'പണം',
  billPaymentMethodUpi: 'UPI',
  gallaBtn: 'ഇന്നത്തെ ഗല്ല / ക്ലോസിംഗ്',
  khataBtn: 'കസ്റ്റമർ ഖാത',
  billBelowCostWarning: 'വാങ്ങിയ വിലയേക്കാൾ കുറവ്',
  walletBalanceLabel: 'വാലറ്റ് ബാലൻസ്',
  walletApplyBtn: 'വാലറ്റ് ഉപയോഗിക്കുക ({amount})',
  walletAppliedBtn: 'വാലറ്റ് ഉപയോഗിച്ചു',
  walletUsedLabel: 'ഉപയോഗിച്ച വാലറ്റ്',
  walletCreditedLabel: 'വാലറ്റിൽ ചേർത്തത് (ചില്ലറ)',
  walletUpdatedBalanceLabel: 'പുതിയ വാലറ്റ് ബാലൻസ്',
  walletReceiptHeading: 'കസ്റ്റമർ വാലറ്റ് സംഗ്രഹം',
  walletChillarHeading: 'ചില്ലറ (Chillar) വാലറ്റിൽ ചേർക്കുക',
  walletChillarCustomBtn: 'മറ്റ് ₹',
  walletChillarCustomPlaceholder: 'ചില്ലറ തുക (₹) നൽകുക',
  walletPhoneRequiredHint: 'ചില്ലറ വാലറ്റിൽ സേവ് ചെയ്യാൻ മുകളിൽ കസ്റ്റമറുടെ ഫോൺ നമ്പർ നൽകുക.',
  walletChillarShort: 'വാലറ്റിലേക്ക്',
  walletNetPayableLabel: 'ആകെ അടയ്ക്കേണ്ടത്',
  noDataYet: 'ഇതുവരെ ഡാറ്റ ഇല്ല.',
  exportErrorGeneric: 'പങ്കിടുന്നതിൽ പിശക് സംഭവിച്ചു.',
  ownerLockUnlockGallaSubtitle: 'ഇന്നത്തെ ഗല്ല തുറക്കാൻ PIN അല്ലെങ്കിൽ വിരലടയാളം നൽകുക.',
  ownerLockUnlockKhataSubtitle: 'കസ്റ്റമർ ഖാത തുറക്കാൻ PIN അല്ലെങ്കിൽ വിരലടയാളം നൽകുക.',
  voiceInputStart: 'വോയ്‌സ് ഇൻപുട്ട് തുടങ്ങുക',
  voiceInputStop: 'വോയ്‌സ് ഇൻപുട്ട് നിർത്തുക',
  voiceListening: 'കേൾക്കുന്നു…',
  voiceLangSwitchLabel: 'വോയ്‌സ് ഭാഷ മാറ്റുക',
  muddyBtnTitle: 'പറഞ്ഞ് രേഖപ്പെടുത്തുക',
  muddyBtnSub: 'ഒറ്റ വാചകത്തിൽ കൂലി, മരുന്ന്, ചെലവ് എന്നിവ രേഖപ്പെടുത്താം',
  muddyTitle: 'വോയ്‌സ് തൽക്ഷണ രേഖ',
  muddySelectVoiceLang: 'സംസാരിക്കുന്ന ഭാഷ തിരഞ്ഞെടുക്കുക (ആപ്പ് ഭാഷയിൽ നിന്ന് വ്യത്യസ്തം)',
  muddyTapToSpeak: 'സംസാരിക്കാൻ ടാപ്പ് ചെയ്യുക',
  muddyListeningStop: 'കേൾക്കുന്നു... നിർത്താൻ ടാപ്പ് ചെയ്യുക',
  muddySpokenSentenceLabel: 'പറഞ്ഞ വാചകം (തിരുത്താം)',
  muddyTryExampleBtn: 'ഉദാഹരണം',
  muddyClearBtn: 'മായ്ക്കുക',
  muddySaveAllBtn: 'എല്ലാം ({count}) സേവ് ചെയ്യുക',
};

function withEnglishFallback(partial: Partial<Copy>): Copy {
  return { ...baseCopy.en, ...partial };
}

export const copy: Record<Language, Copy> = {
  en: baseCopy.en,
  kn: baseCopy.kn,
  te: withEnglishFallback(teCopy),
  ta: withEnglishFallback(taCopy),
  ml: withEnglishFallback(mlCopy),
  hi: baseCopy.hi,
};
