import type { VaaniLang } from './types';

export type VaaniHubFeatureKey =
  | 'khata_recovery'
  | 'profit_brief'
  | 'harvest_match'
  | 'mandi_pool'
  | 'bill_scale';

export type KhataAgingBucketKey = 'all' | '7d' | '15d' | '30d';

export interface VaaniHubStrings {
  tabLabel: string;
  hubTitle: string;
  hubSubtitle: string;
  voiceReadyBadge: string;
  voiceListeningBadge: string;
  voiceSpeakingBadge: string;
  voiceStopBtn: string;
  voiceSpeakBtn: string;
  voiceMicBtn: string;
  voiceStopMicBtn: string;
  syncCloudBadge: string;
  syncLocalBadge: string;
  refreshBtn: string;
  copiedToast: string;

  featureTabs: Record<VaaniHubFeatureKey, string>;

  // 1. Khata Recovery + Pre-Filled UPI QR
  khataTitle: string;
  khataSubtitle: string;
  khataBuckets: Record<KhataAgingBucketKey, string>;
  khataPendingSummary: string;
  khataDaysOverdue: string;
  khataNoPending: string;
  khataPayAmountLabel: string;
  khataFullBtn: string;
  khataHalfBtn: string;
  khataQuarterBtn: string;
  khataShowQrBtn: string;
  khataHideQrBtn: string;
  khataSendWaBtn: string;
  khataSpeakReminderBtn: string;
  khataUpiMissingWarn: string;
  khataQrCaption: string;
  khataWaHeading: string;
  khataWaBody: string;
  khataWaPayLinkLine: string;
  khataSpeechReminder: string;
  khataWaSentToast: string;

  // 2. Evening 30-Sec Spoken Profit Brief
  profitTitle: string;
  profitSubtitle: string;
  profitTotalSales: string;
  profitCashSales: string;
  profitUpiSales: string;
  profitPurchaseCost: string;
  profitNewUdhaar: string;
  profitEstNet: string;
  profitBillsCount: string;
  profitSpeakBtn: string;
  profitStopBtn: string;
  profitRefreshedToast: string;
  profitSpeechScript: string;
  profitSpeechZero: string;

  // 3. Harvest-to-Shop Direct Match
  harvestTitle: string;
  harvestSubtitle: string;
  harvestPostHeading: string;
  harvestVoiceHint: string;
  harvestCropLabel: string;
  harvestCropPlaceholder: string;
  harvestQtyLabel: string;
  harvestQtyPlaceholder: string;
  harvestUnitLabel: string;
  harvestPriceLabel: string;
  harvestPricePlaceholder: string;
  harvestNoteLabel: string;
  harvestNotePlaceholder: string;
  harvestPhoneLabel: string;
  harvestPhonePlaceholder: string;
  harvestPostBtn: string;
  harvestPostedToast: string;
  harvestValidationErr: string;
  harvestListHeading: string;
  harvestEmpty: string;
  harvestRemainingLine: string;
  harvestReserveQtyPlaceholder: string;
  harvestReserveBtn: string;
  harvestReservedToast: string;
  harvestReserveErr: string;
  harvestDeleteBtn: string;
  harvestWaReserveMsg: string;

  // 4. Group-Buy / Mandi Pool
  poolTitle: string;
  poolSubtitle: string;
  poolCreateHeading: string;
  poolVoiceHint: string;
  poolItemLabel: string;
  poolItemPlaceholder: string;
  poolTargetQtyLabel: string;
  poolTargetQtyPlaceholder: string;
  poolUnitRateLabel: string;
  poolUnitRatePlaceholder: string;
  poolMandiNoteLabel: string;
  poolMandiNotePlaceholder: string;
  poolUpiLabel: string;
  poolUpiPlaceholder: string;
  poolCreateBtn: string;
  poolCreatedToast: string;
  poolValidationErr: string;
  poolListHeading: string;
  poolEmpty: string;
  poolProgressLine: string;
  poolJoinNamePlaceholder: string;
  poolJoinQtyPlaceholder: string;
  poolShareCostPreview: string;
  poolJoinBtn: string;
  poolJoinedToast: string;
  poolJoinErr: string;
  poolShowShareQrBtn: string;
  poolSpeakSummaryBtn: string;
  poolSpeechSummary: string;
  poolFullBadge: string;

  // 5. Camera Bill & Scale Reader
  readerTitle: string;
  readerSubtitle: string;
  readerCapturePhotoBtn: string;
  readerPickImageBtn: string;
  readerImageReadyBadge: string;
  readerClearImageBtn: string;
  readerCameraDeniedErr: string;
  readerInputLabel: string;
  readerInputPlaceholder: string;
  readerVoiceHint: string;
  readerDetectedWeight: string;
  readerDetectedTotal: string;
  readerParsedItemsHeading: string;
  readerNoParsedItems: string;
  readerSpeakBtn: string;
  readerSendQuickBillBtn: string;
  readerSaveDiaryBtn: string;
  readerDiarySavedToast: string;
  readerTransferErr: string;
  readerSpeechIntro: string;
  readerSpeechWeight: string;
  readerSpeechTotal: string;
  readerSpeechEmpty: string;
}

const EN_IN: VaaniHubStrings = {
  tabLabel: 'Vaani Hub',
  hubTitle: 'Vaani Hub',
  hubSubtitle: 'Voice-first Khata recovery, evening profit brief, harvest direct match, mandi pool, and bill/scale reader.',
  voiceReadyBadge: 'Mic Ready',
  voiceListeningBadge: 'Listening',
  voiceSpeakingBadge: 'Speaking',
  voiceStopBtn: 'Stop',
  voiceSpeakBtn: 'Speak',
  voiceMicBtn: 'Speak to Type',
  voiceStopMicBtn: 'Stop Mic',
  syncCloudBadge: 'Cloud + Local',
  syncLocalBadge: 'Local Ready',
  refreshBtn: 'Refresh',
  copiedToast: 'Copied to clipboard.',

  featureTabs: {
    khata_recovery: 'Khata + UPI QR',
    profit_brief: 'Profit Brief',
    harvest_match: 'Harvest Match',
    mandi_pool: 'Mandi Pool',
    bill_scale: 'Bill & Scale',
  },

  // 1. Khata Recovery
  khataTitle: 'Khata Recovery + Pre-Filled UPI QR',
  khataSubtitle: 'Filter pending credit by aging bucket, collect full or partial UPI payment, and send WhatsApp reminders.',
  khataBuckets: {
    all: 'All Pending',
    '7d': '7d+',
    '15d': '15d+',
    '30d': '30d+',
  },
  khataPendingSummary: '{count} pending · {total}',
  khataDaysOverdue: '{days}d pending',
  khataNoPending: 'No pending Khata dues in this aging bucket.',
  khataPayAmountLabel: 'UPI QR Amount (Full / Partial ₹)',
  khataFullBtn: 'Full',
  khataHalfBtn: '50%',
  khataQuarterBtn: '25%',
  khataShowQrBtn: 'Show UPI QR',
  khataHideQrBtn: 'Hide QR',
  khataSendWaBtn: 'WhatsApp Reminder',
  khataSpeakReminderBtn: 'Speak Reminder',
  khataUpiMissingWarn: 'Set your Shop UPI ID in Quick Bill or Account Setup to generate dynamic UPI QR codes.',
  khataQrCaption: 'Scan with any UPI app to pay ₹{amount}',
  khataWaHeading: 'Friendly Khata Payment Reminder',
  khataWaBody: 'Namaste {name}, your pending Khata balance at {shop} is ₹{balance} ({days} days pending). Requested payment: ₹{amount}.',
  khataWaPayLinkLine: 'Pay directly via UPI: {uri}',
  khataSpeechReminder: 'Namaste {name}. Your pending Khata balance at {shop} is {balance} rupees. Please pay {amount} rupees using the UPI QR code.',
  khataWaSentToast: 'Khata WhatsApp reminder opened.',

  // 2. Evening 30-Sec Spoken Profit Brief
  profitTitle: 'Evening 30-Sec Spoken Profit Brief',
  profitSubtitle: 'Instant daily closing recap of sales, Cash vs. UPI, wholesale/purchase cost, new credit, and net profit.',
  profitTotalSales: "Today's Sales",
  profitCashSales: 'Cash Collected',
  profitUpiSales: 'UPI Collected',
  profitPurchaseCost: 'Purchase / COGS',
  profitNewUdhaar: 'New Credit Given',
  profitEstNet: 'Est. Net Profit',
  profitBillsCount: '{count} bills today',
  profitSpeakBtn: 'Speak Profit Brief',
  profitStopBtn: 'Stop Speaking',
  profitRefreshedToast: 'Today profit brief refreshed.',
  profitSpeechScript:
    'Evening brief for {shop}. Today total sales {sales} rupees across {bills} bills. Cash collected {cash} rupees and UPI collected {upi} rupees. Purchase and goods cost {cost} rupees. New credit given {udhaar} rupees. Estimated net profit is {profit} rupees.',
  profitSpeechZero: 'No sales or expenses are recorded yet for {shop} today.',

  // 3. Harvest-to-Shop Direct Match
  harvestTitle: 'Harvest-to-Shop Direct Match',
  harvestSubtitle: 'Farmers post fresh harvest lots by voice; nearby shopkeepers reserve crates directly.',
  harvestPostHeading: 'Post Available Harvest Lot',
  harvestVoiceHint: 'Tap mic and say e.g. "Tomato 30 crates 26 rupees Chikkaballapur mandi"',
  harvestCropLabel: 'Crop / Produce',
  harvestCropPlaceholder: 'e.g. Tomato, Banana, Beans',
  harvestQtyLabel: 'Qty',
  harvestQtyPlaceholder: 'e.g. 30',
  harvestUnitLabel: 'Unit',
  harvestPriceLabel: 'Expected Price (₹)',
  harvestPricePlaceholder: 'e.g. 26',
  harvestNoteLabel: 'Village / Mandi Note',
  harvestNotePlaceholder: 'e.g. Chikkaballapur morning pickup',
  harvestPhoneLabel: 'Farmer Phone (optional)',
  harvestPhonePlaceholder: '10-digit WhatsApp number',
  harvestPostBtn: 'Post Harvest Lot',
  harvestPostedToast: 'Harvest lot posted for nearby shops.',
  harvestValidationErr: 'Enter crop name, quantity, and expected price.',
  harvestListHeading: 'Available Farm Harvest Lots',
  harvestEmpty: 'No harvest lots posted yet. Post your first harvest lot above.',
  harvestRemainingLine: '{rem} of {total} {unit} open · ₹{price}/{unit}',
  harvestReserveQtyPlaceholder: 'Qty',
  harvestReserveBtn: 'Reserve Crates',
  harvestReservedToast: 'Reserved {qty} {unit} of {crop}.',
  harvestReserveErr: 'Enter a valid quantity within remaining crates.',
  harvestDeleteBtn: 'Remove',
  harvestWaReserveMsg: 'Namaste {farmer}, {shop} has reserved {qty} {unit} of {crop} at ₹{price}/{unit} via BhoomiShakti Harvest Match.',

  // 4. Group-Buy / Mandi Pool
  poolTitle: 'Group-Buy / Mandi Pool',
  poolSubtitle: 'Combine retailer or buyer demand into bulk bag/crate pools with instant per-share UPI QR.',
  poolCreateHeading: 'Start Bulk Mandi Pool',
  poolVoiceHint: 'Tap mic and say e.g. "Onion 50 bags 24 rupees Yeshwanthpur mandi"',
  poolItemLabel: 'Bulk Item Name',
  poolItemPlaceholder: 'e.g. Onion, Potato, Tur Dal',
  poolTargetQtyLabel: 'Target Qty',
  poolTargetQtyPlaceholder: 'e.g. 50',
  poolUnitRateLabel: 'Bulk Rate (₹)',
  poolUnitRatePlaceholder: 'e.g. 24',
  poolMandiNoteLabel: 'Mandi / Pickup Note',
  poolMandiNotePlaceholder: 'e.g. Yeshwanthpur 6 AM load',
  poolUpiLabel: 'Pool Organizer UPI ID',
  poolUpiPlaceholder: 'organizer@upi',
  poolCreateBtn: 'Start Mandi Pool',
  poolCreatedToast: 'Mandi group-buy pool created.',
  poolValidationErr: 'Enter item name, target quantity, and bulk rate.',
  poolListHeading: 'Active Bulk Pools',
  poolEmpty: 'No active bulk pools yet. Start one above to split mandi rates.',
  poolProgressLine: 'Claimed {claimed}/{target} {unit} · {rem} left · ₹{rate}/{unit}',
  poolJoinNamePlaceholder: 'Your name / shop',
  poolJoinQtyPlaceholder: 'Claim qty',
  poolShareCostPreview: 'Your share: ₹{cost}',
  poolJoinBtn: 'Join Pool',
  poolJoinedToast: 'Joined pool! Your share is ₹{cost}.',
  poolJoinErr: 'Enter your name and a valid quantity within remaining pool units.',
  poolShowShareQrBtn: 'Share UPI QR',
  poolSpeakSummaryBtn: 'Speak Pool',
  poolSpeechSummary: '{item} bulk pool at {rate} rupees per {unit}. {claimed} of {target} {unit} claimed, {rem} {unit} remaining.',
  poolFullBadge: 'Pool Full',

  // 5. Camera Bill & Scale Reader
  readerTitle: 'Camera Bill & Scale Reader',
  readerSubtitle: 'Snap a bill or weighing scale photo, dictate or paste readings, and send straight to Quick Bill or Farm Diary.',
  readerCapturePhotoBtn: 'Camera Capture',
  readerPickImageBtn: 'Pick Photo',
  readerImageReadyBadge: 'Photo attached',
  readerClearImageBtn: 'Clear Photo',
  readerCameraDeniedErr: 'Camera or photo library access was cancelled or unavailable.',
  readerInputLabel: 'Scanned Bill / Scale Reading Text',
  readerInputPlaceholder: 'e.g. Scale 42.5 kg Tomato @ 28, Onion 15 kg @ 34, Total ₹1700',
  readerVoiceHint: 'Use camera/gallery photo alongside voice dictation to auto-type bill items or scale weight in any of the 7 languages.',
  readerDetectedWeight: 'Scale Weight',
  readerDetectedTotal: 'Parsed Total',
  readerParsedItemsHeading: 'Parsed Line Items',
  readerNoParsedItems: 'Speak or type item rates or a weight reading above (e.g. "Tomato 12 kg 28, Onion 8 kg 34").',
  readerSpeakBtn: 'Speak Reading',
  readerSendQuickBillBtn: 'Transfer to Quick Bill',
  readerSaveDiaryBtn: 'Save to Farm Diary',
  readerDiarySavedToast: 'Reading saved to Farm Diary.',
  readerTransferErr: 'Enter or dictate at least one bill item or scale reading first.',
  readerSpeechIntro: 'Parsed bill and scale reading.',
  readerSpeechWeight: 'Detected scale weight {weight} kilograms.',
  readerSpeechTotal: 'Total amount {total} rupees across {count} items.',
  readerSpeechEmpty: 'No bill items or scale weights detected yet.',
};

const KN_IN: VaaniHubStrings = {
  ...EN_IN,
  tabLabel: 'ವಾಣಿ ಹಬ್',
  hubTitle: 'ವಾಣಿ ಹಬ್',
  hubSubtitle: 'ಧ್ವನಿ ಆಧಾರಿತ ಖಾತಾ ವಸೂಲಿ, ಸಂಜೆ ಲಾಭದ ಸಾರಾಂಶ, ಬೆಳೆ-ಅಂಗಡಿ ನೇರ ಜೋಡಣೆ, ಮಂಡಿ ಪೂಲ್ ಮತ್ತು ಬಿಲ್/ತೂಕ ಓದುಗ.',
  voiceReadyBadge: 'ಮೈಕ್ ಸಿದ್ಧ',
  voiceListeningBadge: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ',
  voiceSpeakingBadge: 'ಮಾತನಾಡುತ್ತಿದೆ',
  voiceStopBtn: 'ನಿಲ್ಲಿಸಿ',
  voiceSpeakBtn: 'ಕೇಳಿ',
  voiceMicBtn: 'ಮಾತನಾಡಿ ಟೈಪ್',
  voiceStopMicBtn: 'ಮೈಕ್ ನಿಲ್ಲಿಸಿ',
  syncCloudBadge: 'ಕ್ಲೌಡ್ + ಸ್ಥಳೀಯ',
  syncLocalBadge: 'ಸ್ಥಳೀಯ ಸಿದ್ಧ',
  refreshBtn: 'ರಿಫ್ರೆಶ್',
  copiedToast: 'ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ಕಾಪಿ ಮಾಡಲಾಗಿದೆ.',

  featureTabs: {
    khata_recovery: 'ಖಾತಾ + UPI QR',
    profit_brief: 'ಲಾಭದ ಸಾರಾಂಶ',
    harvest_match: 'ಬೆಳೆ ಮ್ಯಾಚ್',
    mandi_pool: 'ಮಂಡಿ ಪೂಲ್',
    bill_scale: 'ಬಿಲ್ & ತೂಕ',
  },

  khataTitle: 'ಖಾತಾ ವಸೂಲಿ + ಮುಂಚಿತ UPI QR',
  khataSubtitle: 'ಬಾಕಿ ದಿನಗಳ ಆಧಾರದಲ್ಲಿ ಖಾತಾ ಫಿಲ್ಟರ್ ಮಾಡಿ, ಪೂರ್ಣ ಅಥವಾ ಭಾಗಶಃ UPI QR ಮತ್ತು WhatsApp ನೆನಪು ಕಳುಹಿಸಿ.',
  khataBuckets: { all: 'ಎಲ್ಲಾ ಬಾಕಿ', '7d': '7ದಿನ+', '15d': '15ದಿನ+', '30d': '30ದಿನ+' },
  khataPendingSummary: '{count} ಬಾಕಿ · {total}',
  khataDaysOverdue: '{days} ದಿನ ಬಾಕಿ',
  khataNoPending: 'ಈ ವಿಭಾಗದಲ್ಲಿ ಯಾವುದೇ ಬಾಕಿ ಖಾತಾ ಇಲ್ಲ.',
  khataPayAmountLabel: 'UPI QR ಮೊತ್ತ (ಪೂರ್ಣ / ಭಾಗಶಃ ₹)',
  khataFullBtn: 'ಪೂರ್ಣ',
  khataHalfBtn: '50%',
  khataQuarterBtn: '25%',
  khataShowQrBtn: 'UPI QR ತೋರಿಸಿ',
  khataHideQrBtn: 'QR ಮುಚ್ಚಿ',
  khataSendWaBtn: 'WhatsApp ನೆನಪು',
  khataSpeakReminderBtn: 'ನೆನಪು ಕೇಳಿ',
  khataUpiMissingWarn: 'ಡೈನಾಮಿಕ್ UPI QR ಗೆ Quick Bill ಅಥವಾ Account ನಲ್ಲಿ ಅಂಗಡಿ UPI ID ಸೇರಿಸಿ.',
  khataQrCaption: '₹{amount} ಪಾವತಿಸಲು ಯಾವುದೇ UPI ಆ್ಯಪ್‌ನಿಂದ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ',
  khataWaHeading: 'ಖಾತಾ ಪಾವತಿ ನೆನಪು',
  khataWaBody: 'ನಮಸ್ಕಾರ {name}, {shop} ನಲ್ಲಿ ನಿಮ್ಮ ಬಾಕಿ ಖಾತಾ ₹{balance} ({days} ದಿನ ಬಾಕಿ). ಪಾವತಿ ಮೊತ್ತ: ₹{amount}.',
  khataWaPayLinkLine: 'UPI ಮೂಲಕ ನೇರ ಪಾವತಿ: {uri}',
  khataSpeechReminder: 'ನಮಸ್ಕಾರ {name}. {shop} ನಲ್ಲಿ ನಿಮ್ಮ ಬಾಕಿ ಖಾತಾ {balance} ರೂಪಾಯಿ ಇದೆ. ದಯವಿಟ್ಟು UPI QR ಮೂಲಕ {amount} ರೂಪಾಯಿ ಪಾವತಿಸಿ.',
  khataWaSentToast: 'ಖಾತಾ WhatsApp ನೆನಪು ತೆರೆಯಲಾಗಿದೆ.',

  profitTitle: 'ಸಂಜೆ 30-ಸೆಕೆಂಡ್ ಲಾಭದ ಸಾರಾಂಶ',
  profitSubtitle: 'ಇಂದಿನ ಮಾರಾಟ, ನಗದು vs UPI, ಖರೀದಿ ವೆಚ್ಚ, ಹೊಸ ಉದರಿ ಮತ್ತು ಅಂದಾಜು ನಿವ್ವಳ ಲಾಭದ ತಕ್ಷಣದ ವರದಿ.',
  profitTotalSales: 'ಇಂದಿನ ಮಾರಾಟ',
  profitCashSales: 'ನಗದು ಸಂಗ್ರಹ',
  profitUpiSales: 'UPI ಸಂಗ್ರಹ',
  profitPurchaseCost: 'ಖರೀದಿ / ವೆಚ್ಚ',
  profitNewUdhaar: 'ಹೊಸ ಉದರಿ',
  profitEstNet: 'ಅಂದಾಜು ನಿವ್ವಳ ಲಾಭ',
  profitBillsCount: 'ಇಂದು {count} ಬಿಲ್‌ಗಳು',
  profitSpeakBtn: 'ಲಾಭದ ಸಾರಾಂಶ ಕೇಳಿ',
  profitStopBtn: 'ಮಾತು ನಿಲ್ಲಿಸಿ',
  profitRefreshedToast: 'ಇಂದಿನ ಲಾಭದ ಸಾರಾಂಶ ನವೀಕರಿಸಲಾಗಿದೆ.',
  profitSpeechScript:
    '{shop} ನ ಸಂಜೆ ಸಾರಾಂಶ. ಇಂದು {bills} ಬಿಲ್‌ಗಳಲ್ಲಿ ಒಟ್ಟು ಮಾರಾಟ {sales} ರೂಪಾಯಿ. ನಗದು {cash} ರೂಪಾಯಿ ಮತ್ತು UPI {upi} ರೂಪಾಯಿ ಸಂಗ್ರಹವಾಗಿದೆ. ಖರೀದಿ ವೆಚ್ಚ {cost} ರೂಪಾಯಿ. ಹೊಸ ಉದರಿ {udhaar} ರೂಪಾಯಿ. ಅಂದಾಜು ನಿವ್ವಳ ಲಾಭ {profit} ರೂಪಾಯಿ.',
  profitSpeechZero: '{shop} ನಲ್ಲಿ ಇಂದು ಇನ್ನೂ ಯಾವುದೇ ಮಾರಾಟ ಅಥವಾ ವೆಚ್ಚ ದಾಖಲಾಗಿಲ್ಲ.',

  harvestTitle: 'ಬೆಳೆ-ಅಂಗಡಿ ನೇರ ಜೋಡಣೆ',
  harvestSubtitle: 'ರೈತರು ಧ್ವನಿಯಿಂದ ಬೆಳೆ ಪೋಸ್ಟ್ ಮಾಡಬಹುದು; ಹತ್ತಿರದ ಅಂಗಡಿಯವರು ನೇರವಾಗಿ ಕ್ರೇಟ್ ಕಾಯ್ದಿರಿಸಬಹುದು.',
  harvestPostHeading: 'ಲಭ್ಯವಿರುವ ಬೆಳೆ ಪೋಸ್ಟ್ ಮಾಡಿ',
  harvestVoiceHint: 'ಮೈಕ್ ಒತ್ತಿ ಹೇಳಿ: "ಟೊಮೆಟೊ 30 ಕ್ರೇಟ್ 26 ರೂಪಾಯಿ ಚಿಕ್ಕಬಳ್ಳಾಪುರ ಮಂಡಿ"',
  harvestCropLabel: 'ಬೆಳೆ / ತರಕಾರಿ',
  harvestCropPlaceholder: 'ಉದಾ: ಟೊಮೆಟೊ, ಬಾಳೆಹಣ್ಣು, ಬೀನ್ಸ್',
  harvestQtyLabel: 'ಪ್ರಮಾಣ',
  harvestQtyPlaceholder: 'ಉದಾ: 30',
  harvestUnitLabel: 'ಘಟಕ',
  harvestPriceLabel: 'ನಿರೀಕ್ಷಿತ ದರ (₹)',
  harvestPricePlaceholder: 'ಉದಾ: 26',
  harvestNoteLabel: 'ಗ್ರಾಮ / ಮಂಡಿ ಟಿಪ್ಪಣಿ',
  harvestNotePlaceholder: 'ಉದಾ: ಚಿಕ್ಕಬಳ್ಳಾಪುರ ಬೆಳಗಿನ ಲೋಡ್',
  harvestPhoneLabel: 'ರೈತರ ಫೋನ್ (ಐಚ್ಛಿಕ)',
  harvestPhonePlaceholder: '10 ಅಂಕಿಯ WhatsApp ಸಂಖ್ಯೆ',
  harvestPostBtn: 'ಬೆಳೆ ಪೋಸ್ಟ್ ಮಾಡಿ',
  harvestPostedToast: 'ಹತ್ತಿರದ ಅಂಗಡಿಗಳಿಗಾಗಿ ಬೆಳೆ ಪೋಸ್ಟ್ ಆಗಿದೆ.',
  harvestValidationErr: 'ಬೆಳೆ ಹೆಸರು, ಪ್ರಮಾಣ ಮತ್ತು ನಿರೀಕ್ಷಿತ ದರ ನಮೂದಿಸಿ.',
  harvestListHeading: 'ಲಭ್ಯವಿರುವ ರೈತರ ಬೆಳೆಗಳು',
  harvestEmpty: 'ಇನ್ನೂ ಯಾವುದೇ ಬೆಳೆ ಪೋಸ್ಟ್ ಆಗಿಲ್ಲ.',
  harvestRemainingLine: '{total} ರಲ್ಲಿ {rem} {unit} ಲಭ್ಯ · ₹{price}/{unit}',
  harvestReserveQtyPlaceholder: 'ಪ್ರಮಾಣ',
  harvestReserveBtn: 'ಕ್ರೇಟ್ ಕಾಯ್ದಿರಿಸಿ',
  harvestReservedToast: '{crop} ನ {qty} {unit} ಕಾಯ್ದಿರಿಸಲಾಗಿದೆ.',
  harvestReserveErr: 'ಲಭ್ಯವಿರುವ ಪ್ರಮಾಣದೊಳಗೆ ಸರಿಯಾದ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ.',
  harvestDeleteBtn: 'ತೆಗೆಯಿರಿ',
  harvestWaReserveMsg: 'ನಮಸ್ಕಾರ {farmer}, {shop} ಭೂಮಿಶಕ್ತಿ ಹಾರ್ವೆಸ್ಟ್ ಮ್ಯಾಚ್ ಮೂಲಕ ₹{price}/{unit} ದರದಲ್ಲಿ {qty} {unit} {crop} ಕಾಯ್ದಿರಿಸಿದೆ.',

  poolTitle: 'ಗ್ರೂಪ್-ಬೈ / ಮಂಡಿ ಪೂಲ್',
  poolSubtitle: 'ಬಲ್ಕ್ ಚೀಲ/ಕ್ರೇಟ್ ಪೂಲ್ ಸೇರಿಕೊಂಡು ಪ್ರತಿ ಸದಸ್ಯರ ಪಾಲಿನ ಡೈನಾಮಿಕ್ UPI QR ಪಡೆಯಿರಿ.',
  poolCreateHeading: 'ಬಲ್ಕ್ ಮಂಡಿ ಪೂಲ್ ಆರಂಭಿಸಿ',
  poolVoiceHint: 'ಮೈಕ್ ಒತ್ತಿ ಹೇಳಿ: "ಈರುಳ್ಳಿ 50 ಚೀಲ 24 ರೂಪಾಯಿ ಯಶವಂತಪುರ ಮಂಡಿ"',
  poolItemLabel: 'ಬಲ್ಕ್ ವಸ್ತುವಿನ ಹೆಸರು',
  poolItemPlaceholder: 'ಉದಾ: ಈರುಳ್ಳಿ, ಆಲೂಗಡ್ಡೆ, ತೊಗರಿ ಬೇಳೆ',
  poolTargetQtyLabel: 'ಗುರಿ ಪ್ರಮಾಣ',
  poolTargetQtyPlaceholder: 'ಉದಾ: 50',
  poolUnitRateLabel: 'ಬಲ್ಕ್ ದರ (₹)',
  poolUnitRatePlaceholder: 'ಉದಾ: 24',
  poolMandiNoteLabel: 'ಮಂಡಿ / ಪಿಕಪ್ ಟಿಪ್ಪಣಿ',
  poolMandiNotePlaceholder: 'ಉದಾ: ಯಶವಂತಪುರ ಬೆಳಿಗ್ಗೆ 6 ಗಂಟೆ',
  poolUpiLabel: 'ಪೂಲ್ ಸಂಘಟಕರ UPI ID',
  poolUpiPlaceholder: 'organizer@upi',
  poolCreateBtn: 'ಮಂಡಿ ಪೂಲ್ ಆರಂಭಿಸಿ',
  poolCreatedToast: 'ಮಂಡಿ ಗ್ರೂಪ್-ಬೈ ಪೂಲ್ ರಚಿಸಲಾಗಿದೆ.',
  poolValidationErr: 'ವಸ್ತುವಿನ ಹೆಸರು, ಗುರಿ ಪ್ರಮಾಣ ಮತ್ತು ಬಲ್ಕ್ ದರ ನಮೂದಿಸಿ.',
  poolListHeading: 'ಸಕ್ರಿಯ ಬಲ್ಕ್ ಪೂಲ್‌ಗಳು',
  poolEmpty: 'ಇನ್ನೂ ಯಾವುದೇ ಸಕ್ರಿಯ ಪೂಲ್ ಇಲ್ಲ.',
  poolProgressLine: '{claimed}/{target} {unit} ಸೇರಿವೆ · {rem} ಬಾಕಿ · ₹{rate}/{unit}',
  poolJoinNamePlaceholder: 'ನಿಮ್ಮ ಹೆಸರು / ಅಂಗಡಿ',
  poolJoinQtyPlaceholder: 'ನಿಮ್ಮ ಪ್ರಮಾಣ',
  poolShareCostPreview: 'ನಿಮ್ಮ ಪಾಲು: ₹{cost}',
  poolJoinBtn: 'ಪೂಲ್ ಸೇರಿ',
  poolJoinedToast: 'ಪೂಲ್ ಸೇರಿದ್ದೀರಿ! ನಿಮ್ಮ ಪಾಲು ₹{cost}.',
  poolJoinErr: 'ನಿಮ್ಮ ಹೆಸರು ಮತ್ತು ಲಭ್ಯವಿರುವ ಪ್ರಮಾಣದೊಳಗೆ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ.',
  poolShowShareQrBtn: 'ಪಾಲಿನ UPI QR',
  poolSpeakSummaryBtn: 'ಪೂಲ್ ಕೇಳಿ',
  poolSpeechSummary: '{item} ಬಲ್ಕ್ ಪೂಲ್ ಪ್ರತಿ {unit} ಗೆ {rate} ರೂಪಾಯಿ. {target} ರಲ್ಲಿ {claimed} {unit} ಸೇರಿವೆ, {rem} {unit} ಬಾಕಿ ಇದೆ.',
  poolFullBadge: 'ಪೂಲ್ ಪೂರ್ಣ',

  readerTitle: 'ಕ್ಯಾಮೆರಾ ಬಿಲ್ & ತೂಕ ಓದುಗ',
  readerSubtitle: 'ಬಿಲ್ ಅಥವಾ ತೂಕದ ಯಂತ್ರದ ಫೋಟೋ ತೆಗೆದು, ಧ್ವನಿಯಿಂದ ಓದಿ Quick Bill ಅಥವಾ Farm Diary ಗೆ ಕಳುಹಿಸಿ.',
  readerCapturePhotoBtn: 'ಕ್ಯಾಮೆರಾ ಫೋಟೋ',
  readerPickImageBtn: 'ಗ್ಯಾಲರಿ ಫೋಟೋ',
  readerImageReadyBadge: 'ಫೋಟೋ ಲಗತ್ತಿಸಲಾಗಿದೆ',
  readerClearImageBtn: 'ಫೋಟೋ ತೆರವು',
  readerCameraDeniedErr: 'ಕ್ಯಾಮೆರಾ ಅಥವಾ ಗ್ಯಾಲರಿ ಅನುಮತಿ ರದ್ದಾಗಿದೆ ಅಥವಾ ಲಭ್ಯವಿಲ್ಲ.',
  readerInputLabel: 'ಬಿಲ್ / ತೂಕ ಓದುವಿಕೆ ಪಠ್ಯ',
  readerInputPlaceholder: 'ಉದಾ: Scale 42.5 kg Tomato @ 28, Onion 15 kg @ 34, Total ₹1700',
  readerVoiceHint: 'ಫೋಟೋ ಜೊತೆಗೆ 7 ಭಾಷೆಗಳಲ್ಲಿ ಧ್ವನಿಯಿಂದ ಬಿಲ್ ಅಥವಾ ತೂಕ ಹೇಳಿದರೆ ತಕ್ಷಣ ಪಟ್ಟಿ ಸಿದ್ಧವಾಗುತ್ತದೆ.',
  readerDetectedWeight: 'ತೂಕದ ಅಳತೆ',
  readerDetectedTotal: 'ಪತ್ತೆಯಾದ ಮೊತ್ತ',
  readerParsedItemsHeading: 'ಗುರುತಿಸಿದ ವಸ್ತುಗಳು',
  readerNoParsedItems: 'ಮೇಲೆ ವಸ್ತು ದರ ಅಥವಾ ತೂಕ ಹೇಳಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
  readerSpeakBtn: 'ಓದುವಿಕೆ ಕೇಳಿ',
  readerSendQuickBillBtn: 'Quick Bill ಗೆ ಕಳುಹಿಸಿ',
  readerSaveDiaryBtn: 'Farm Diary ನಲ್ಲಿ ಉಳಿಸಿ',
  readerDiarySavedToast: 'ಓದುವಿಕೆ Farm Diary ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ.',
  readerTransferErr: 'ಮೊದಲು ಕನಿಷ್ಠ ಒಂದು ಬಿಲ್ ವಸ್ತು ಅಥವಾ ತೂಕ ನಮೂದಿಸಿ.',
  readerSpeechIntro: 'ಗುರುತಿಸಿದ ಬಿಲ್ ಮತ್ತು ತೂಕದ ವಿವರ.',
  readerSpeechWeight: 'ತೂಕ {weight} ಕಿಲೋಗ್ರಾಂ.',
  readerSpeechTotal: '{count} ವಸ್ತುಗಳ ಒಟ್ಟು ಮೊತ್ತ {total} ರೂಪಾಯಿ.',
  readerSpeechEmpty: 'ಇನ್ನೂ ಯಾವುದೇ ಬಿಲ್ ವಸ್ತು ಅಥವಾ ತೂಕ ಪತ್ತೆಯಾಗಿಲ್ಲ.',
};

const KN_EN: VaaniHubStrings = {
  ...EN_IN,
  tabLabel: 'Vaani Hub',
  hubTitle: 'Vaani Hub',
  hubSubtitle: 'Voice-first Khata vasooli, sanje profit brief, harvest direct match, mandi pool mattu bill/scale reader.',
  voiceReadyBadge: 'Mic Ready',
  voiceListeningBadge: 'Kelisikolluttide',
  voiceSpeakingBadge: 'Maatanaduttide',
  voiceStopBtn: 'Stop',
  voiceSpeakBtn: 'Keli',
  voiceMicBtn: 'Heli Type Maadi',
  voiceStopMicBtn: 'Mic Nillisi',
  syncCloudBadge: 'Cloud + Local',
  syncLocalBadge: 'Local Ready',
  refreshBtn: 'Refresh',
  copiedToast: 'Clipboard ge copy aayitu.',

  featureTabs: {
    khata_recovery: 'Khata + UPI QR',
    profit_brief: 'Profit Brief',
    harvest_match: 'Harvest Match',
    mandi_pool: 'Mandi Pool',
    bill_scale: 'Bill & Scale',
  },

  khataTitle: 'Khata Recovery + Pre-Filled UPI QR',
  khataSubtitle: 'Aging bucket prakaara pending khata nodi, full/partial UPI QR mattu WhatsApp reminder kalisi.',
  khataBuckets: { all: 'All Pending', '7d': '7d+', '15d': '15d+', '30d': '30d+' },
  khataPendingSummary: '{count} baki · {total}',
  khataDaysOverdue: '{days} dina baki',
  khataNoPending: 'Ee bucket nalli yaavude baki khata illa.',
  khataShowQrBtn: 'UPI QR Torisi',
  khataHideQrBtn: 'QR Muchhi',
  khataSendWaBtn: 'WhatsApp Reminder',
  khataSpeakReminderBtn: 'Reminder Keli',
  khataWaSentToast: 'Khata WhatsApp reminder open aayitu.',
  khataSpeechReminder: 'Namaskara {name}. {shop} nalli nimma baki khata {balance} rupaayi ide. Dayavittu UPI QR inda {amount} rupaayi pay maadi.',

  profitTitle: 'Evening 30-Sec Spoken Profit Brief',
  profitSubtitle: 'Indina sales, Cash vs UPI, purchase cost, hosa udhaar mattu net profit summary.',
  profitSpeakBtn: 'Profit Brief Keli',
  profitStopBtn: 'Stop Speaking',
  profitSpeechScript:
    '{shop} na sanje brief. Indu {bills} bills nalli total sales {sales} rupaayi. Cash {cash} rupaayi mattu UPI {upi} rupaayi bandide. Purchase cost {cost} rupaayi. Hosa udhaar {udhaar} rupaayi. Net profit andaju {profit} rupaayi.',
  profitSpeechZero: '{shop} nalli indu innu yaavude sales athava kharchu record aagilla.',

  harvestTitle: 'Harvest-to-Shop Direct Match',
  harvestSubtitle: 'Raitharu voice inda harvest post maadabahudu; hattirada shopkeepers crates reserve maadabahudu.',
  harvestPostBtn: 'Harvest Post Maadi',
  harvestReserveBtn: 'Crates Reserve Maadi',

  poolTitle: 'Group-Buy / Mandi Pool',
  poolSubtitle: 'Bulk bag/crate pool serikondu nimma share ge instant UPI QR padeyiri.',
  poolCreateBtn: 'Mandi Pool Start Maadi',
  poolJoinBtn: 'Pool Seri',
  poolShowShareQrBtn: 'Share UPI QR',
  poolSpeakSummaryBtn: 'Pool Keli',

  readerTitle: 'Camera Bill & Scale Reader',
  readerSubtitle: 'Bill athava scale photo tagondu voice auto-type maadi Quick Bill athava Farm Diary ge kalisi.',
  readerSendQuickBillBtn: 'Quick Bill ge Kalisi',
  readerSaveDiaryBtn: 'Farm Diary nalli Ulisi',
  readerSpeakBtn: 'Reading Keli',
};

const TE_IN: VaaniHubStrings = {
  ...EN_IN,
  tabLabel: 'వాణి హబ్',
  hubTitle: 'వాణి హబ్',
  hubSubtitle: 'వాయిస్ ఖాతా వసూలు, సాయంత్రం లాభం నివేదిక, పంట-షాప్ డైరెక్ట్ మ్యాచ్, మండి పూల్ మరియు బిల్/తక్కెడ రీడర్.',
  voiceReadyBadge: 'మైక్ సిద్ధం',
  voiceListeningBadge: 'వింటోంది',
  voiceSpeakingBadge: 'మాట్లాడుతోంది',
  voiceStopBtn: 'ఆపు',
  voiceSpeakBtn: 'వినండి',
  voiceMicBtn: 'మాట్లాడి టైప్',
  voiceStopMicBtn: 'మైక్ ఆపు',
  syncCloudBadge: 'క్లౌడ్ + లోకల్',
  syncLocalBadge: 'లోకల్ సిద్ధం',
  refreshBtn: 'రిఫ్రెష్',
  copiedToast: 'క్లిప్‌బోర్డ్‌కు కాపీ చేయబడింది.',

  featureTabs: {
    khata_recovery: 'ఖాతా + UPI QR',
    profit_brief: 'లాభం నివేదిక',
    harvest_match: 'పంట మ్యాచ్',
    mandi_pool: 'మండి పూల్',
    bill_scale: 'బిల్ & తక్కెడ',
  },

  khataTitle: 'ఖాతా వసూలు + ప్రీ-ఫిల్డ్ UPI QR',
  khataSubtitle: 'బాకీ రోజుల వారీగా ఖాతా ఫిల్టర్ చేసి, పూర్తి లేదా పాక్షిక UPI QR మరియు WhatsApp రిమైండర్ పంపండి.',
  khataBuckets: { all: 'అన్నీ', '7d': '7రో+', '15d': '15రో+', '30d': '30రో+' },
  khataPendingSummary: '{count} బాకీ · {total}',
  khataDaysOverdue: '{days} రోజులు బాకీ',
  khataNoPending: 'ఈ విభాగంలో బాకీ ఖాతాలు లేవు.',
  khataPayAmountLabel: 'UPI QR మొత్తం (పూర్తి / పాక్షిక ₹)',
  khataFullBtn: 'పూర్తి',
  khataShowQrBtn: 'UPI QR చూపు',
  khataHideQrBtn: 'QR దాచు',
  khataSendWaBtn: 'WhatsApp రిమైండర్',
  khataSpeakReminderBtn: 'రిమైండర్ వినండి',
  khataWaSentToast: 'ఖాతా WhatsApp రిమైండర్ తెరవబడింది.',
  khataSpeechReminder: 'నమస్తే {name}. {shop} వద్ద మీ బాకీ ఖాతా {balance} రూపాయలు ఉంది. దయచేసి UPI QR ద్వారా {amount} రూపాయలు చెల్లించండి.',

  profitTitle: 'సాయంత్రం 30-సెకన్ల లాభం నివేదిక',
  profitSubtitle: 'నేటి అమ్మకాలు, నగదు vs UPI, కొనుగోలు ఖర్చు, కొత్త అప్పు మరియు అంచనా నికర లాభం.',
  profitTotalSales: 'నేటి అమ్మకాలు',
  profitCashSales: 'నగదు వసూలు',
  profitUpiSales: 'UPI వసూలు',
  profitPurchaseCost: 'కొనుగోలు ఖర్చు',
  profitNewUdhaar: 'కొత్త అప్పు',
  profitEstNet: 'అంచనా నికర లాభం',
  profitBillsCount: 'ఈరోజు {count} బిల్లులు',
  profitSpeakBtn: 'లాభం నివేదిక వినండి',
  profitStopBtn: 'ఆపండి',
  profitSpeechScript:
    '{shop} సాయంత్రం నివేదిక. ఈరోజు {bills} బిల్లులలో మొత్తం అమ్మకాలు {sales} రూపాయలు. నగదు {cash} రూపాయలు మరియు UPI {upi} రూపాయలు వచ్చాయి. కొనుగోలు ఖర్చు {cost} రూపాయలు. కొత్త అప్పు {udhaar} రూపాయలు. అంచనా నికర లాభం {profit} రూపాయలు.',
  profitSpeechZero: '{shop} లో ఈరోజు ఇంకా అమ్మకాలు లేదా ఖర్చులు నమోదు కాలేదు.',

  harvestTitle: 'పంట-షాప్ డైరెక్ట్ మ్యాచ్',
  harvestSubtitle: 'రైతులు వాయిస్‌తో పంట పోస్ట్ చేయవచ్చు; సమీప షాపులు నేరుగా క్రేట్లు రిజర్వ్ చేయవచ్చు.',
  harvestPostBtn: 'పంట పోస్ట్ చేయి',
  harvestReserveBtn: 'క్రేట్లు రిజర్వ్ చేయి',

  poolTitle: 'గ్రూప్-బై / మండి పూల్',
  poolSubtitle: 'బల్క్ బస్తా/క్రేట్ పూల్‌లో చేరి మీ వాటా కోసం తక్షణ UPI QR పొందండి.',
  poolCreateBtn: 'మండి పూల్ ప్రారంభించు',
  poolJoinBtn: 'పూల్‌లో చేరు',
  poolShowShareQrBtn: 'వాటా UPI QR',
  poolSpeakSummaryBtn: 'పూల్ వినండి',

  readerTitle: 'కెమెరా బిల్ & తక్కెడ రీడర్',
  readerSubtitle: 'బిల్ లేదా తక్కెడ ఫోటో తీసి, వాయిస్‌తో టైప్ చేసి Quick Bill లేదా Farm Diary కి పంపండి.',
  readerCapturePhotoBtn: 'కెమెరా ఫోటో',
  readerPickImageBtn: 'ఫోటో ఎంచుకో',
  readerSpeakBtn: 'రీడింగ్ వినండి',
  readerSendQuickBillBtn: 'Quick Bill కు పంపు',
  readerSaveDiaryBtn: 'Farm Diary లో సేవ్ చేయి',
};

const TA_IN: VaaniHubStrings = {
  ...EN_IN,
  tabLabel: 'வாணி ஹப்',
  hubTitle: 'வாணி ஹப்',
  hubSubtitle: 'குரல் கடன் வசூல், மாலை லாப சுருக்கம், அறுவடை-கடை நேரடி இணைப்பு, மண்டி பூல் மற்றும் பில்/எடை வாசிப்பான்.',
  voiceReadyBadge: 'மைக் தயார்',
  voiceListeningBadge: 'கேட்கிறது',
  voiceSpeakingBadge: 'பேசுகிறது',
  voiceStopBtn: 'நிறுத்து',
  voiceSpeakBtn: 'கேளுங்கள்',
  voiceMicBtn: 'பேசி தட்டச்சு',
  voiceStopMicBtn: 'மைக் நிறுத்து',
  syncCloudBadge: 'கிளவுட் + உள்ளூர்',
  syncLocalBadge: 'உள்ளூர் தயார்',
  refreshBtn: 'புதுப்பி',
  copiedToast: 'கிளிப்போர்டில் நகலெடுக்கப்பட்டது.',

  featureTabs: {
    khata_recovery: 'கடன் + UPI QR',
    profit_brief: 'லாப சுருக்கம்',
    harvest_match: 'அறுவடை மேட்ச்',
    mandi_pool: 'மண்டி பூல்',
    bill_scale: 'பில் & எடை',
  },

  khataTitle: 'கடன் வசூல் + முன்பதிவு UPI QR',
  khataSubtitle: 'நிலுவை நாட்களின்படி பிரித்து முழு அல்லது பகுதி UPI QR மற்றும் WhatsApp நினைவூட்டல் அனுப்பவும்.',
  khataBuckets: { all: 'அனைத்தும்', '7d': '7நா+', '15d': '15நா+', '30d': '30நா+' },
  khataPendingSummary: '{count} நிலுவை · {total}',
  khataDaysOverdue: '{days} நாள் நிலுவை',
  khataNoPending: 'இந்த பிரிவில் நிலுவை கடன் இல்லை.',
  khataFullBtn: 'முழு',
  khataShowQrBtn: 'UPI QR காட்டு',
  khataHideQrBtn: 'QR மறை',
  khataSendWaBtn: 'WhatsApp நினைவூட்டல்',
  khataSpeakReminderBtn: 'நினைவூட்டல் கேள்',
  khataWaSentToast: 'WhatsApp கடன் நினைவூட்டல் திறக்கப்பட்டது.',
  khataSpeechReminder: 'வணக்கம் {name}. {shop} கடையில் உங்கள் நிலுவை {balance} ரூபாய் உள்ளது. தயவுசெய்து UPI QR மூலம் {amount} ரூபாய் செலுத்தவும்.',

  profitTitle: 'மாலை 30-வினாடி லாப சுருக்கம்',
  profitSubtitle: 'இன்றைய விற்பனை, ரொக்கம் vs UPI, கொள்முதல் செலவு, புதிய கடன் மற்றும் நிகர லாபம்.',
  profitTotalSales: 'இன்றைய விற்பனை',
  profitCashSales: 'ரொக்க வசூல்',
  profitUpiSales: 'UPI வசூல்',
  profitPurchaseCost: 'கொள்முதல் செலவு',
  profitNewUdhaar: 'புதிய கடன்',
  profitEstNet: 'மதிப்பிடப்பட்ட லாபம்',
  profitBillsCount: 'இன்று {count} பில்கள்',
  profitSpeakBtn: 'லாப சுருக்கம் கேள்',
  profitStopBtn: 'நிறுத்து',
  profitSpeechScript:
    '{shop} மாலை சுருக்கம். இன்று {bills} பில்களில் மொத்த விற்பனை {sales} ரூபாய். ரொக்கம் {cash} ரூபாய் மற்றும் UPI {upi} ரூபாய் வசூலானது. கொள்முதல் செலவு {cost} ரூபாய். புதிய கடன் {udhaar} ரூபாய். மதிப்பிடப்பட்ட நிகர லாபம் {profit} ரூபாய்.',
  profitSpeechZero: '{shop}-ல் இன்று இன்னும் விற்பனை அல்லது செலவு பதிவு செய்யப்படவில்லை.',

  harvestTitle: 'அறுவடை-கடை நேரடி இணைப்பு',
  harvestSubtitle: 'விவசாயிகள் குரலில் அறுவடையை வெளியிடலாம்; அருகிலுள்ள கடைகள் கிரேட்களை முன்பதிவு செய்யலாம்.',
  harvestPostBtn: 'அறுவடை வெளியிடு',
  harvestReserveBtn: 'கிரேட் முன்பதிவு',

  poolTitle: 'குழு-கொள்முதல் / மண்டி பூல்',
  poolSubtitle: 'மொத்த மூட்டை/கிரேட் பூலில் இணைந்து உங்கள் பங்கிற்கு உடனடி UPI QR பெறுங்கள்.',
  poolCreateBtn: 'மண்டி பூல் தொடங்கு',
  poolJoinBtn: 'பூலில் சேர்',
  poolShowShareQrBtn: 'பங்கு UPI QR',
  poolSpeakSummaryBtn: 'பூல் கேள்',

  readerTitle: 'கேமரா பில் & எடை வாசிப்பான்',
  readerSubtitle: 'பில் அல்லது எடை இயந்திர புகைப்படம் எடுத்து குரலில் வாசித்து Quick Bill அல்லது Farm Diary-க்கு அனுப்பவும்.',
  readerCapturePhotoBtn: 'கேமரா புகைப்படம்',
  readerPickImageBtn: 'புகைப்படம் தேர்வு',
  readerSpeakBtn: 'வாசிப்பு கேள்',
  readerSendQuickBillBtn: 'Quick Bill-க்கு அனுப்பு',
  readerSaveDiaryBtn: 'Farm Diary-ல் சேமி',
};

const ML_IN: VaaniHubStrings = {
  ...EN_IN,
  tabLabel: 'വാണി ഹബ്',
  hubTitle: 'വാണി ഹബ്',
  hubSubtitle: 'വോയ്സ് ഖാത വസൂൽ, വൈകുന്നേര ലാഭ സംഗ്രഹം, വിളവെടുപ്പ്-കട നേരിട്ടുള്ള മാച്ച്, മണ്ടി പൂൾ, ബിൽ/തൂക്ക റീഡർ.',
  voiceReadyBadge: 'മൈക്ക് തയ്യാർ',
  voiceListeningBadge: 'കേൾക്കുന്നു',
  voiceSpeakingBadge: 'സംസാരിക്കുന്നു',
  voiceStopBtn: 'നിർത്തുക',
  voiceSpeakBtn: 'കേൾക്കുക',
  voiceMicBtn: 'സംസാരിച്ച് ടൈപ്പ്',
  voiceStopMicBtn: 'മൈക്ക് നിർത്തുക',
  syncCloudBadge: 'ക്ലൗഡ് + ലോക്കൽ',
  syncLocalBadge: 'ലോക്കൽ തയ്യാർ',
  refreshBtn: 'റിഫ്രഷ്',
  copiedToast: 'ക്ലിപ്പ്ബോർഡിലേക്ക് കോപ്പി ചെയ്തു.',

  featureTabs: {
    khata_recovery: 'ഖാത + UPI QR',
    profit_brief: 'ലാഭ സംഗ്രഹം',
    harvest_match: 'വിളവ് മാച്ച്',
    mandi_pool: 'മണ്ടി പൂൾ',
    bill_scale: 'ബിൽ & തൂക്കം',
  },

  khataTitle: 'ഖാത വസൂൽ + പ്രീ-ഫിൽഡ് UPI QR',
  khataSubtitle: 'കുടിശ്ശിക ദിവസങ്ങൾ അനുസരിച്ച് ഫിൽട്ടർ ചെയ്ത് പൂർണ്ണ/ഭാഗിക UPI QR ഉം WhatsApp ഓർമ്മപ്പെടുത്തലും അയയ്ക്കുക.',
  khataBuckets: { all: 'എല്ലാം', '7d': '7ദി+', '15d': '15ദി+', '30d': '30ദി+' },
  khataPendingSummary: '{count} ബാക്കി · {total}',
  khataDaysOverdue: '{days} ദിവസം ബാക്കി',
  khataNoPending: 'ഈ വിഭാഗത്തിൽ കുടിശ്ശിക ഖാതയില്ല.',
  khataFullBtn: 'പൂർണ്ണം',
  khataShowQrBtn: 'UPI QR കാണിക്കുക',
  khataHideQrBtn: 'QR മറയ്ക്കുക',
  khataSendWaBtn: 'WhatsApp ഓർമ്മപ്പെടുത്തൽ',
  khataSpeakReminderBtn: 'ഓർമ്മപ്പെടുത്തൽ കേൾക്കുക',
  khataWaSentToast: 'WhatsApp ഖാത ഓർമ്മപ്പെടുത്തൽ തുറന്നു.',
  khataSpeechReminder: 'നമസ്കാരം {name}. {shop} കടയിൽ നിങ്ങളുടെ ബാക്കി ഖാത {balance} രൂപയാണ്. ദയവായി UPI QR വഴി {amount} രൂപ അടയ്ക്കുക.',

  profitTitle: 'വൈകുന്നേര 30-സെക്കൻഡ് ലാഭ സംഗ്രഹം',
  profitSubtitle: 'ഇന്നത്തെ വിൽപ്പന, ക്യാഷ് vs UPI, വാങ്ങൽ ചെലവ്, പുതിയ കടം, ഏകദേശ ലാഭം.',
  profitTotalSales: 'ഇന്നത്തെ വിൽപ്പന',
  profitCashSales: 'ക്യാഷ് ശേഖരണം',
  profitUpiSales: 'UPI ശേഖരണം',
  profitPurchaseCost: 'വാങ്ങൽ ചെലവ്',
  profitNewUdhaar: 'പുതിയ കടം',
  profitEstNet: 'ഏകദേശ ലാഭം',
  profitBillsCount: 'ഇന്ന് {count} ബില്ലുകൾ',
  profitSpeakBtn: 'ലാഭ സംഗ്രഹം കേൾക്കുക',
  profitStopBtn: 'നിർത്തുക',
  profitSpeechScript:
    '{shop} വൈകുന്നേര സംഗ്രഹം. ഇന്ന് {bills} ബില്ലുകളിലായി ആകെ വിൽപ്പന {sales} രൂപ. ക്യാഷ് {cash} രൂപയും UPI {upi} രൂപയും ലഭിച്ചു. വാങ്ങൽ ചെലവ് {cost} രൂപ. പുതിയ കടം {udhaar} രൂപ. ഏകദേശ അറ്റാദായം {profit} രൂപ.',
  profitSpeechZero: '{shop}-ൽ ഇന്ന് ഇതുവരെ വിൽപ്പനയോ ചെലവോ രേഖപ്പെടുത്തിയിട്ടില്ല.',

  harvestTitle: 'വിളവെടുപ്പ്-കട നേരിട്ടുള്ള മാച്ച്',
  harvestSubtitle: 'കർഷകർക്ക് വോയ്സ് വഴി വിളവ് പോസ്റ്റ് ചെയ്യാം; അടുത്തുള്ള കടകൾക്ക് ക്രേറ്റ് റിസർവ് ചെയ്യാം.',
  harvestPostBtn: 'വിളവ് പോസ്റ്റ് ചെയ്യുക',
  harvestReserveBtn: 'ക്രേറ്റ് റിസർവ് ചെയ്യുക',

  poolTitle: 'ഗ്രൂപ്പ്-ബൈ / മണ്ടി പൂൾ',
  poolSubtitle: 'ബൾക്ക് ചാക്ക്/ക്രേറ്റ് പൂളിൽ ചേർന്ന് നിങ്ങളുടെ വിഹിതത്തിന് ഉടൻ UPI QR നേടുക.',
  poolCreateBtn: 'മണ്ടി പൂൾ തുടങ്ങുക',
  poolJoinBtn: 'പൂളിൽ ചേരുക',
  poolShowShareQrBtn: 'വിഹിത UPI QR',
  poolSpeakSummaryBtn: 'പൂൾ കേൾക്കുക',

  readerTitle: 'ക്യാമറ ബിൽ & തൂക്ക റീഡർ',
  readerSubtitle: 'ബിൽ അല്ലെങ്കിൽ തൂക്ക മെഷീൻ ഫോട്ടോ എടുത്ത് വോയ്സ് ടൈപ്പ് ചെയ്ത് Quick Bill അല്ലെങ്കിൽ Farm Diary-ലേക്ക് അയയ്ക്കുക.',
  readerCapturePhotoBtn: 'ക്യാമറ ഫോട്ടോ',
  readerPickImageBtn: 'ഫോട്ടോ തിരഞ്ഞെടുക്കുക',
  readerSpeakBtn: 'റീഡിംഗ് കേൾക്കുക',
  readerSendQuickBillBtn: 'Quick Bill-ലേക്ക് അയയ്ക്കുക',
  readerSaveDiaryBtn: 'Farm Diary-ൽ സേവ് ചെയ്യുക',
};

const HI_IN: VaaniHubStrings = {
  ...EN_IN,
  tabLabel: 'वाणी हब',
  hubTitle: 'वाणी हब',
  hubSubtitle: 'वॉइस खाता वसूली, शाम की 30-सेकंड लाभ रिपोर्ट, फसल-दुकान डायरेक्ट मैच, मंडी पूल और बिल/कांटा रीडर।',
  voiceReadyBadge: 'माइक तैयार',
  voiceListeningBadge: 'सुन रहा है',
  voiceSpeakingBadge: 'बोल रहा है',
  voiceStopBtn: 'रोकें',
  voiceSpeakBtn: 'सुनें',
  voiceMicBtn: 'बोलकर टाइप करें',
  voiceStopMicBtn: 'माइक रोकें',
  syncCloudBadge: 'क्लाउड + लोकल',
  syncLocalBadge: 'लोकल तैयार',
  refreshBtn: 'रिफ्रेश',
  copiedToast: 'क्लिपबोर्ड पर कॉपी हो गया।',

  featureTabs: {
    khata_recovery: 'खाता + UPI QR',
    profit_brief: 'लाभ रिपोर्ट',
    harvest_match: 'फसल मैच',
    mandi_pool: 'मंडी पूल',
    bill_scale: 'बिल व कांटा',
  },

  khataTitle: 'खाता वसूली + प्री-फिल्ड UPI QR',
  khataSubtitle: 'बकाया दिनों के अनुसार खाता छांटें, पूरा या आंशिक UPI QR बनाएं और WhatsApp रिमाइंडर भेजें।',
  khataBuckets: { all: 'सभी बकाया', '7d': '7दिन+', '15d': '15दिन+', '30d': '30दिन+' },
  khataPendingSummary: '{count} बकाया · {total}',
  khataDaysOverdue: '{days} दिन बकाया',
  khataNoPending: 'इस अवधि में कोई बकाया खाता नहीं है।',
  khataPayAmountLabel: 'UPI QR राशि (पूरा / आंशिक ₹)',
  khataFullBtn: 'पूरा',
  khataShowQrBtn: 'UPI QR दिखाएं',
  khataHideQrBtn: 'QR छिपाएं',
  khataSendWaBtn: 'WhatsApp रिमाइंडर',
  khataSpeakReminderBtn: 'रिमाइंडर सुनें',
  khataUpiMissingWarn: 'डायनामिक UPI QR बनाने के लिए Quick Bill या Account में दुकान का UPI ID सेट करें।',
  khataQrCaption: '₹{amount} भुगतान के लिए किसी भी UPI ऐप से स्कैन करें',
  khataWaHeading: 'खाता भुगतान रिमाइंडर',
  khataWaBody: 'नमस्ते {name}, {shop} में आपका बकाया खाता ₹{balance} ({days} दिन बकाया) है। भुगतान राशि: ₹{amount}।',
  khataWaPayLinkLine: 'UPI से सीधे भुगतान करें: {uri}',
  khataSpeechReminder: 'नमस्ते {name}। {shop} में आपका बकाया खाता {balance} रुपये है। कृपया UPI QR से {amount} रुपये का भुगतान करें।',
  khataWaSentToast: 'खाता WhatsApp रिमाइंडर खुल गया।',

  profitTitle: 'शाम की 30-सेकंड लाभ रिपोर्ट',
  profitSubtitle: 'आज की कुल बिक्री, नकद बनाम UPI, खरीद लागत, नया उधार और अनुमानित शुद्ध लाभ।',
  profitTotalSales: 'आज की बिक्री',
  profitCashSales: 'नकद वसूली',
  profitUpiSales: 'UPI वसूली',
  profitPurchaseCost: 'खरीद / लागत',
  profitNewUdhaar: 'नया उधार',
  profitEstNet: 'अनुमानित शुद्ध लाभ',
  profitBillsCount: 'आज {count} बिल',
  profitSpeakBtn: 'लाभ रिपोर्ट सुनें',
  profitStopBtn: 'बोलना रोकें',
  profitRefreshedToast: 'आज की लाभ रिपोर्ट रिफ्रेश हो गई।',
  profitSpeechScript:
    '{shop} की शाम की रिपोर्ट। आज {bills} बिलों में कुल बिक्री {sales} रुपये रही। नकद {cash} रुपये और UPI {upi} रुपये मिले। खरीद और माल की लागत {cost} रुपये रही। नया उधार {udhaar} रुपये दिया गया। अनुमानित शुद्ध लाभ {profit} रुपये है।',
  profitSpeechZero: '{shop} में आज अभी तक कोई बिक्री या खर्च दर्ज नहीं हुआ है।',

  harvestTitle: 'फसल-दुकान डायरेक्ट मैच',
  harvestSubtitle: 'किसान बोलकर फसल लॉट पोस्ट करें; पास के दुकानदार सीधे क्रेट बुक करें।',
  harvestPostHeading: 'उपलब्ध फसल लॉट पोस्ट करें',
  harvestVoiceHint: 'माइक दबाकर बोलें: "टमाटर 30 क्रेट 26 रुपये चिकबल्लापुर मंडी"',
  harvestCropLabel: 'फसल / सब्ज़ी',
  harvestCropPlaceholder: 'उदा: टमाटर, केला, बीन्स',
  harvestQtyLabel: 'मात्रा',
  harvestQtyPlaceholder: 'उदा: 30',
  harvestUnitLabel: 'इकाई',
  harvestPriceLabel: 'अपेक्षित भाव (₹)',
  harvestPricePlaceholder: 'उदा: 26',
  harvestNoteLabel: 'गांव / मंडी नोट',
  harvestNotePlaceholder: 'उदा: सुबह 6 बजे लोड',
  harvestPhoneLabel: 'किसान फोन (वैकल्पिक)',
  harvestPhonePlaceholder: '10 अंकों का WhatsApp नंबर',
  harvestPostBtn: 'फसल लॉट पोस्ट करें',
  harvestPostedToast: 'पास की दुकानों के लिए फसल लॉट पोस्ट हो गया।',
  harvestValidationErr: 'फसल का नाम, मात्रा और अपेक्षित भाव दर्ज करें।',
  harvestListHeading: 'उपलब्ध किसान फसल लॉट',
  harvestEmpty: 'अभी कोई फसल लॉट पोस्ट नहीं है।',
  harvestRemainingLine: '{total} में से {rem} {unit} उपलब्ध · ₹{price}/{unit}',
  harvestReserveQtyPlaceholder: 'मात्रा',
  harvestReserveBtn: 'क्रेट बुक करें',
  harvestReservedToast: '{crop} के {qty} {unit} बुक हो गए।',
  harvestReserveErr: 'उपलब्ध मात्रा के भीतर सही संख्या दर्ज करें।',
  harvestDeleteBtn: 'हटाएं',
  harvestWaReserveMsg: 'नमस्ते {farmer}, {shop} ने BhoomiShakti Harvest Match पर ₹{price}/{unit} पर {qty} {unit} {crop} बुक किया है।',

  poolTitle: 'ग्रुप-बाय / मंडी पूल',
  poolSubtitle: 'थोक बोरी/क्रेट पूल में जुड़ें और अपने हिस्से का तुरंत डायनामिक UPI QR पाएं।',
  poolCreateHeading: 'बल्क मंडी पूल शुरू करें',
  poolVoiceHint: 'माइक दबाकर बोलें: "प्याज 50 बोरी 24 रुपये यशवंतपुर मंडी"',
  poolItemLabel: 'थोक आइटम का नाम',
  poolItemPlaceholder: 'उदा: प्याज, आलू, तूर दाल',
  poolTargetQtyLabel: 'लक्ष्य मात्रा',
  poolTargetQtyPlaceholder: 'उदा: 50',
  poolUnitRateLabel: 'थोक दर (₹)',
  poolUnitRatePlaceholder: 'उदा: 24',
  poolMandiNoteLabel: 'मंडी / पिकअप नोट',
  poolMandiNotePlaceholder: 'उदा: सुबह 6 बजे मंडी लोड',
  poolUpiLabel: 'पूल आयोजक UPI ID',
  poolUpiPlaceholder: 'organizer@upi',
  poolCreateBtn: 'मंडी पूल शुरू करें',
  poolCreatedToast: 'मंडी ग्रुप-बाय पूल बन गया।',
  poolValidationErr: 'आइटम का नाम, लक्ष्य मात्रा और थोक दर दर्ज करें।',
  poolListHeading: 'सक्रिय थोक पूल',
  poolEmpty: 'अभी कोई सक्रिय थोक पूल नहीं है।',
  poolProgressLine: '{claimed}/{target} {unit} बुक · {rem} बाकी · ₹{rate}/{unit}',
  poolJoinNamePlaceholder: 'आपका नाम / दुकान',
  poolJoinQtyPlaceholder: 'हिस्सा मात्रा',
  poolShareCostPreview: 'आपका हिस्सा: ₹{cost}',
  poolJoinBtn: 'पूल में जुड़ें',
  poolJoinedToast: 'पूल में जुड़ गए! आपका हिस्सा ₹{cost} है।',
  poolJoinErr: 'अपना नाम और बची मात्रा के भीतर सही संख्या दर्ज करें।',
  poolShowShareQrBtn: 'हिस्सा UPI QR',
  poolSpeakSummaryBtn: 'पूल सुनें',
  poolSpeechSummary: '{item} थोक पूल {rate} रुपये प्रति {unit}। {target} में से {claimed} {unit} बुक हो चुके हैं, {rem} {unit} बाकी हैं।',
  poolFullBadge: 'पूल पूरा',

  readerTitle: 'कैमरा बिल व कांटा रीडर',
  readerSubtitle: 'बिल या तौल कांटे की फोटो लें, बोलकर टाइप करें और सीधे Quick Bill या Farm Diary में भेजें।',
  readerCapturePhotoBtn: 'कैमरा फोटो',
  readerPickImageBtn: 'गैलरी फोटो',
  readerImageReadyBadge: 'फोटो संलग्न',
  readerClearImageBtn: 'फोटो हटाएं',
  readerCameraDeniedErr: 'कैमरा या फोटो अनुमति रद्द हो गई या उपलब्ध नहीं है।',
  readerInputLabel: 'स्कैन बिल / कांटा रीडिंग टेक्स्ट',
  readerInputPlaceholder: 'उदा: Scale 42.5 kg Tomato @ 28, Onion 15 kg @ 34, Total ₹1700',
  readerVoiceHint: 'फोटो के साथ 7 भाषाओं में बोलकर बिल आइटम या कांटे का वजन ऑटो-टाइप करें।',
  readerDetectedWeight: 'कांटे का वजन',
  readerDetectedTotal: 'कुल राशि',
  readerParsedItemsHeading: 'पहचाने गए आइटम',
  readerNoParsedItems: 'ऊपर बिल आइटम या वजन बोलें या टाइप करें।',
  readerSpeakBtn: 'रीडिंग सुनें',
  readerSendQuickBillBtn: 'Quick Bill में भेजें',
  readerSaveDiaryBtn: 'Farm Diary में सेव करें',
  readerDiarySavedToast: 'रीडिंग Farm Diary में सेव हो गई।',
  readerTransferErr: 'पहले कम से कम एक बिल आइटम या कांटा रीडिंग दर्ज करें।',
  readerSpeechIntro: 'पहचानी गई बिल और कांटा रीडिंग।',
  readerSpeechWeight: 'कांटे का वजन {weight} किलोग्राम।',
  readerSpeechTotal: '{count} आइटम की कुल राशि {total} रुपये।',
  readerSpeechEmpty: 'अभी कोई बिल आइटम या वजन नहीं मिला।',
};

const HUB_STRINGS: Record<VaaniLang, VaaniHubStrings> = {
  'en-IN': EN_IN,
  'kn-IN': KN_IN,
  'kn-en': KN_EN,
  'te-IN': TE_IN,
  'ta-IN': TA_IN,
  'ml-IN': ML_IN,
  'hi-IN': HI_IN,
};

export function getVaaniHubStrings(lang: VaaniLang): VaaniHubStrings {
  return HUB_STRINGS[lang] || EN_IN;
}

export function getVaaniHubTabLabel(lang: VaaniLang): string {
  return (HUB_STRINGS[lang] || EN_IN).tabLabel;
}
