import type { VaaniLang } from './types';

export type WholesaleRateUnitKey = 'kg' | 'crate' | 'bag' | 'quintal' | 'L' | 'pcs';

export interface WholesaleBridgeStrings {
  // Galla Segmented Switcher & Role Entry
  gallaTabSummary: string;
  gallaTabB2bRates: string;
  roleEntryPillBtn: string;

  // Mode Switcher
  modeWholesalerTitle: string;
  modeWholesalerShort: string;
  modeRetailerTitle: string;
  modeRetailerShort: string;
  b2bIsolationNote: string;

  // Sync & Identity
  wholesalerCodeLabel: string;
  copyCodeBtn: string;
  copiedToast: string;
  syncStatusCloud: string;
  syncStatusLocal: string;
  syncNowBtn: string;
  lastUpdatedPrefix: string;
  neverUpdated: string;

  // Unit labels
  unitLabels: Record<WholesaleRateUnitKey, string>;

  // Wholesaler Publisher
  publisherHeading: string;
  publisherSubtitle: string;
  manageRetailersBtn: string;
  activeRetailersBadge: string;
  voiceUpdateTitle: string;
  voiceUpdateHint: string;
  voiceListeningLabel: string;
  voiceStartBtn: string;
  voiceStopBtn: string;
  voiceApplyBtn: string;
  voicePlaceholder: string;
  voiceUpdatedToast: string;
  voiceNoItemsToast: string;
  addRateHeading: string;
  editRateHeading: string;
  itemNameLabel: string;
  itemNamePlaceholder: string;
  priceLabel: string;
  pricePlaceholder: string;
  unitLabel: string;
  saveRateBtn: string;
  updateRateBtn: string;
  cancelEditBtn: string;
  publishedRatesHeading: string;
  noRatesYetTitle: string;
  noRatesYetSubtitle: string;
  yesterdayLabel: string;
  deltaNewLabel: string;
  deltaSameLabel: string;
  rateSavedToast: string;
  rateDeletedToast: string;
  rateValidationErr: string;
  shopPhoneLabel: string;
  shopPhonePlaceholder: string;
  saveShopMetaBtn: string;
  shopMetaSavedToast: string;

  // Verified Retailers Pass Manager
  passManagerTitle: string;
  passManagerSubtitle: string;
  addRetailerHeading: string;
  retailerNameLabel: string;
  retailerNamePlaceholder: string;
  retailerShopLabel: string;
  retailerShopPlaceholder: string;
  retailerPhoneLabel: string;
  retailerPhonePlaceholder: string;
  retailerPinLabel: string;
  retailerPinPlaceholder: string;
  autoPinBtn: string;
  retailerEmailLabel: string;
  retailerEmailPlaceholder: string;
  saveRetailerBtn: string;
  retailerSavedToast: string;
  retailerValidationErr: string;
  verifiedRetailersListTitle: string;
  noRetailersYet: string;
  statusActive: string;
  statusRevoked: string;
  copyPassBtn: string;
  shareInviteWaBtn: string;
  revokeAccessBtn: string;
  restoreAccessBtn: string;
  removeRetailerBtn: string;
  accessRevokedToast: string;
  accessRestoredToast: string;
  inviteSharedToast: string;
  invitePrivacyNote: string;

  // Retailer Auth Gate (PIN Protected)
  lockCardBadge: string;
  lockCardTitle: string;
  lockCardSubtitle: string;
  enterCodeLabel: string;
  enterCodePlaceholder: string;
  enterPhoneLabel: string;
  enterPhonePlaceholder: string;
  enterPinLabel: string;
  enterPinPlaceholder: string;
  unlockFeedBtn: string;
  unlockWithAccountBtn: string;
  unlockCheckingLabel: string;
  authErrInvalidFields: string;
  authErrNotFound: string;
  authErrInvalidPin: string;
  authErrRevoked: string;
  authErrAccountMismatch: string;

  // Authenticated Retailer Viewer
  verifiedSessionBadge: string;
  lockRateBoardBtn: string;
  lockedToast: string;
  speakRatesBtn: string;
  stopSpeakingBtn: string;
  refreshFeedBtn: string;
  feedRefreshedToast: string;
  noLiveRatesYet: string;
  orderQtyLabel: string;
  morningOrderHeading: string;
  morningOrderSelectedLine: string;
  morningOrderTotalLabel: string;
  buildOrderWaBtn: string;
  saveOrderDraftBtn: string;
  clearSelectionBtn: string;
  orderEmptyErr: string;
  orderDraftSavedToast: string;
  orderWaSentToast: string;
  recentDraftsHeading: string;

  // WhatsApp & Speech Templates
  waInviteHeading: string;
  waInviteBodyLine: string;
  waInviteStepsLine: string;
  waInviteCodeLine: string;
  waInvitePhoneLine: string;
  waInviteNoPricesFooter: string;
  waOrderHeading: string;
  waOrderFromLine: string;
  waOrderCodeLine: string;
  waOrderTotalLine: string;
  speechIntroPrefix: string;
  speechItemPhrase: string;
  speechUpPhrase: string;
  speechDownPhrase: string;
  speechSamePhrase: string;
  speechNoRates: string;
}

const EN_IN: WholesaleBridgeStrings = {
  gallaTabSummary: "Today's Galla",
  gallaTabB2bRates: 'B2B Wholesale Rates',
  roleEntryPillBtn: 'B2B Rates',

  modeWholesalerTitle: "Publish Today's Wholesale Rates",
  modeWholesalerShort: 'Wholesaler Publisher',
  modeRetailerTitle: 'Live Wholesale Bridge — PIN Protected',
  modeRetailerShort: 'Retailer Bridge (PIN)',
  b2bIsolationNote: 'Private B2B bridge — never shown on walk-in customer baskets or public receipts.',

  wholesalerCodeLabel: 'Wholesaler Code',
  copyCodeBtn: 'Copy Code',
  copiedToast: 'Copied to clipboard.',
  syncStatusCloud: 'Cloud + Local Sync',
  syncStatusLocal: 'Offline Local Ready',
  syncNowBtn: 'Sync',
  lastUpdatedPrefix: 'Updated',
  neverUpdated: 'Not updated yet',

  unitLabels: {
    kg: 'kg',
    crate: 'crate',
    bag: 'bag',
    quintal: 'quintal',
    L: 'L',
    pcs: 'pcs',
  },

  publisherHeading: "Publish Today's Wholesale Rates",
  publisherSubtitle: 'Update morning wholesale rates once; only your PIN-verified retailers can view them.',
  manageRetailersBtn: 'Verified Retailers Pass',
  activeRetailersBadge: '{count} active',
  voiceUpdateTitle: 'Voice Rate Update',
  voiceUpdateHint: 'Say e.g. "Tomato 28, Onion 32, Banana 450 crate" to update or add items.',
  voiceListeningLabel: 'Listening for wholesale rates...',
  voiceStartBtn: 'Speak Rates',
  voiceStopBtn: 'Stop & Apply',
  voiceApplyBtn: 'Apply Text',
  voicePlaceholder: 'e.g. Tomato 28, Onion 32, Potato 26 bag',
  voiceUpdatedToast: 'Updated {count} wholesale rate(s).',
  voiceNoItemsToast: 'No item-price pairs detected. Try "Tomato 28, Onion 32".',
  addRateHeading: 'Add / Quick-Update Wholesale Rate',
  editRateHeading: 'Edit Wholesale Rate',
  itemNameLabel: 'Item Name',
  itemNamePlaceholder: 'e.g. Tomato, Onion, Coriander',
  priceLabel: 'Today Rate (₹)',
  pricePlaceholder: 'e.g. 28',
  unitLabel: 'Unit',
  saveRateBtn: 'Publish Rate',
  updateRateBtn: 'Update Rate',
  cancelEditBtn: 'Cancel',
  publishedRatesHeading: 'Published Wholesale Board',
  noRatesYetTitle: 'No wholesale rates published yet',
  noRatesYetSubtitle: 'Add items above or use Voice Rate Update to publish today’s wholesale sheet.',
  yesterdayLabel: 'Prev',
  deltaNewLabel: 'NEW',
  deltaSameLabel: '=',
  rateSavedToast: 'Wholesale rate published.',
  rateDeletedToast: 'Wholesale rate removed.',
  rateValidationErr: 'Enter an item name and a valid positive wholesale price.',
  shopPhoneLabel: 'Wholesaler WhatsApp Phone',
  shopPhonePlaceholder: '10-digit WhatsApp number for orders',
  saveShopMetaBtn: 'Save Contact',
  shopMetaSavedToast: 'Wholesaler contact saved.',

  passManagerTitle: 'Verified Retailers Pass Manager',
  passManagerSubtitle: 'Approve daily retailer buyers with a 4-digit PIN and revoke access anytime.',
  addRetailerHeading: 'Add Approved Retailer Buyer',
  retailerNameLabel: 'Retailer Name',
  retailerNamePlaceholder: 'e.g. Ramesh Kumar',
  retailerShopLabel: 'Retailer Shop Name',
  retailerShopPlaceholder: 'e.g. Sri Lakshmi Fresh Mart',
  retailerPhoneLabel: 'Registered Mobile (10-digit)',
  retailerPhonePlaceholder: '98XXXXXXXX',
  retailerPinLabel: '4-Digit Access PIN',
  retailerPinPlaceholder: '4 digits',
  autoPinBtn: 'Auto PIN',
  retailerEmailLabel: 'Optional Account Email (Auto-Verify)',
  retailerEmailPlaceholder: 'retailer@email.com (optional)',
  saveRetailerBtn: 'Add Verified Retailer',
  retailerSavedToast: 'Verified retailer pass saved.',
  retailerValidationErr: 'Enter retailer name, shop name, valid 10-digit phone, and 4-digit PIN.',
  verifiedRetailersListTitle: 'Approved Retailers Allowlist',
  noRetailersYet: 'No verified retailers added yet. Add your daily buyers above.',
  statusActive: 'Active',
  statusRevoked: 'Revoked',
  copyPassBtn: 'Copy Pass',
  shareInviteWaBtn: 'WhatsApp Invite',
  revokeAccessBtn: 'Revoke',
  restoreAccessBtn: 'Restore',
  removeRetailerBtn: 'Remove',
  accessRevokedToast: 'Retailer access revoked immediately.',
  accessRestoredToast: 'Retailer access restored.',
  inviteSharedToast: 'Secure invite ready to share.',
  invitePrivacyNote: 'WhatsApp invites never include raw wholesale prices — retailers must unlock with PIN inside the app.',

  lockCardBadge: 'AUTHORIZED RETAILERS ONLY',
  lockCardTitle: 'Wholesale Rate Bridge Locked',
  lockCardSubtitle: 'Enter your Wholesaler Code, registered phone number, and 4-digit PIN to view live wholesale prices.',
  enterCodeLabel: 'Wholesaler Code',
  enterCodePlaceholder: 'e.g. BSW-4829',
  enterPhoneLabel: 'Registered Retailer Phone',
  enterPhonePlaceholder: '10-digit mobile number',
  enterPinLabel: '4-Digit Access PIN',
  enterPinPlaceholder: '••••',
  unlockFeedBtn: 'Unlock Live Wholesale Rates',
  unlockWithAccountBtn: 'Unlock with Signed-In Account',
  unlockCheckingLabel: 'Verifying retailer pass...',
  authErrInvalidFields: 'Enter Wholesaler Code, 10-digit phone, and 4-digit PIN.',
  authErrNotFound: 'No wholesale rate board found for this Wholesaler Code.',
  authErrInvalidPin: 'Phone number or 4-digit PIN did not match an approved pass.',
  authErrRevoked: 'Access has been revoked by the wholesaler. Contact your supplier.',
  authErrAccountMismatch: 'Signed-in account is not linked to an active retailer pass for this code.',

  verifiedSessionBadge: 'Verified Retailer Pass',
  lockRateBoardBtn: 'Lock Rate Board',
  lockedToast: 'Wholesale Rate Board locked.',
  speakRatesBtn: "Speak Today's Wholesale Rates",
  stopSpeakingBtn: 'Stop Speaking',
  refreshFeedBtn: 'Refresh',
  feedRefreshedToast: 'Live wholesale rates refreshed.',
  noLiveRatesYet: 'Wholesaler has not published any items yet today.',
  orderQtyLabel: 'Order Qty',
  morningOrderHeading: 'Build Morning Order',
  morningOrderSelectedLine: '{count} item(s) selected',
  morningOrderTotalLabel: 'Est. Wholesale Total',
  buildOrderWaBtn: 'Send Morning Order (WhatsApp)',
  saveOrderDraftBtn: 'Save Procurement Draft',
  clearSelectionBtn: 'Clear',
  orderEmptyErr: 'Select at least one item quantity above to build a morning order.',
  orderDraftSavedToast: 'Morning procurement draft saved.',
  orderWaSentToast: 'Morning order opened for WhatsApp.',
  recentDraftsHeading: 'Saved Procurement Drafts',

  waInviteHeading: 'BhoomiShakti Private Wholesale Rate Pass',
  waInviteBodyLine: '{shop} has approved your retailer access to live daily wholesale rates.',
  waInviteStepsLine: 'Open BhoomiShakti -> Galla -> B2B Wholesale Rates -> Retailer Bridge and enter your registered phone + 4-digit PIN.',
  waInviteCodeLine: 'Wholesaler Code: {code}',
  waInvitePhoneLine: 'Registered Phone: {phone}',
  waInviteNoPricesFooter: 'For B2B privacy, raw wholesale prices are never sent in public messages — PIN unlock inside the app is required.',
  waOrderHeading: 'Morning Wholesale Procurement Order',
  waOrderFromLine: 'Retailer: {retailer} ({shop}) · {phone}',
  waOrderCodeLine: 'Wholesaler Code: {code}',
  waOrderTotalLine: 'Estimated Wholesale Total: ₹{total}',
  speechIntroPrefix: 'Today wholesale rates from {shop}.',
  speechItemPhrase: '{name}, {price} rupees per {unit}',
  speechUpPhrase: 'up by {diff} rupees',
  speechDownPhrase: 'down by {diff} rupees',
  speechSamePhrase: 'unchanged from yesterday',
  speechNoRates: 'No wholesale rates are published yet.',
};

const KN_IN: WholesaleBridgeStrings = {
  ...EN_IN,
  gallaTabSummary: 'ಇಂದಿನ ಗಲ್ಲಾ',
  gallaTabB2bRates: 'B2B ಹೋಲ್‌ಸೇಲ್ ದರಗಳು',
  roleEntryPillBtn: 'B2B ದರಗಳು',

  modeWholesalerTitle: 'ಇಂದಿನ ಹೋಲ್‌ಸೇಲ್ ದರ ಪ್ರಕಟಿಸಿ',
  modeWholesalerShort: 'ಹೋಲ್‌ಸೇಲ್ ಪ್ರಕಟಣೆ',
  modeRetailerTitle: 'ಲೈವ್ ಹೋಲ್‌ಸೇಲ್ ಬ್ರಿಡ್ಜ್ — PIN ಸುರಕ್ಷಿತ',
  modeRetailerShort: 'ರೀಟೇಲರ್ ಬ್ರಿಡ್ಜ್ (PIN)',
  b2bIsolationNote: 'ಖಾಸಗಿ B2B ಸೇತುವೆ — ಸಾಮಾನ್ಯ ಗ್ರಾಹಕರ ಬುಟ್ಟಿ ಅಥವಾ ಸಾರ್ವಜನಿಕ ರಶೀದಿಯಲ್ಲಿ ಎಂದಿಗೂ ಕಾಣಿಸುವುದಿಲ್ಲ.',

  wholesalerCodeLabel: 'ಹೋಲ್‌ಸೇಲರ್ ಕೋಡ್',
  copyCodeBtn: 'ಕೋಡ್ ಕಾಪಿ',
  copiedToast: 'ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ಕಾಪಿ ಮಾಡಲಾಗಿದೆ.',
  syncStatusCloud: 'ಕ್ಲೌಡ್ + ಸ್ಥಳೀಯ ಸಿಂಕ್',
  syncStatusLocal: 'ಆಫ್‌ಲೈನ್ ಸ್ಥಳೀಯ ಸಿದ್ಧ',
  syncNowBtn: 'ಸಿಂಕ್',
  lastUpdatedPrefix: 'ನವೀಕರಣ',
  neverUpdated: 'ಇನ್ನೂ ನವೀಕರಿಸಿಲ್ಲ',

  unitLabels: {
    kg: 'ಕೆಜಿ',
    crate: 'ಕ್ರೇಟ್',
    bag: 'ಚೀಲ',
    quintal: 'ಕ್ವಿಂಟಾಲ್',
    L: 'ಲೀಟರ್',
    pcs: 'ನಗ',
  },

  publisherHeading: 'ಇಂದಿನ ಹೋಲ್‌ಸೇಲ್ ದರ ಪ್ರಕಟಿಸಿ',
  publisherSubtitle: 'ಬೆಳಗಿನ ಹೋಲ್‌ಸೇಲ್ ದರ ಒಮ್ಮೆ ನವೀಕರಿಸಿ; ನಿಮ್ಮ PIN ದೃಢೀಕೃತ ರೀಟೇಲರ್‌ಗಳಿಗೆ ಮಾತ್ರ ಕಾಣಿಸುತ್ತದೆ.',
  manageRetailersBtn: 'ದೃಢೀಕೃತ ರೀಟೇಲರ್ ಪಾಸ್',
  activeRetailersBadge: '{count} ಸಕ್ರಿಯ',
  voiceUpdateTitle: 'ಧ್ವನಿ ದರ ನವೀಕರಣ',
  voiceUpdateHint: 'ಉದಾ: "ಟೊಮೆಟೊ 28, ಈರುಳ್ಳಿ 32, ಬಾಳೆಹಣ್ಣು 450 ಕ್ರೇಟ್" ಎಂದು ಹೇಳಿ ದರ ನವೀಕರಿಸಿ.',
  voiceListeningLabel: 'ಹೋಲ್‌ಸೇಲ್ ದರ ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ...',
  voiceStartBtn: 'ದರ ಹೇಳಿ',
  voiceStopBtn: 'ನಿಲ್ಲಿಸಿ ಅನ್ವಯಿಸಿ',
  voiceApplyBtn: 'ಅನ್ವಯಿಸಿ',
  voicePlaceholder: 'ಉದಾ: ಟೊಮೆಟೊ 28, ಈರುಳ್ಳಿ 32, ಆಲೂಗಡ್ಡೆ 26 ಚೀಲ',
  voiceUpdatedToast: '{count} ಹೋಲ್‌ಸೇಲ್ ದರ(ಗಳನ್ನು) ನವೀಕರಿಸಲಾಗಿದೆ.',
  voiceNoItemsToast: 'ವಸ್ತು-ದರ ಗುರುತಿಸಲಾಗಲಿಲ್ಲ. "Tomato 28, Onion 32" ಪ್ರಯತ್ನಿಸಿ.',
  addRateHeading: 'ಹೋಲ್‌ಸೇಲ್ ದರ ಸೇರಿಸಿ / ನವೀಕರಿಸಿ',
  editRateHeading: 'ಹೋಲ್‌ಸೇಲ್ ದರ ತಿದ್ದುಪಡಿ',
  itemNameLabel: 'ವಸ್ತುವಿನ ಹೆಸರು',
  itemNamePlaceholder: 'ಉದಾ: ಟೊಮೆಟೊ, ಈರುಳ್ಳಿ, ಕೊತ್ತಂಬರಿ',
  priceLabel: 'ಇಂದಿನ ದರ (₹)',
  pricePlaceholder: 'ಉದಾ: 28',
  unitLabel: 'ಘಟಕ',
  saveRateBtn: 'ದರ ಪ್ರಕಟಿಸಿ',
  updateRateBtn: 'ದರ ನವೀಕರಿಸಿ',
  cancelEditBtn: 'ರದ್ದು',
  publishedRatesHeading: 'ಪ್ರಕಟಿಸಿದ ಹೋಲ್‌ಸೇಲ್ ದರ ಪಟ್ಟಿ',
  noRatesYetTitle: 'ಇನ್ನೂ ಹೋಲ್‌ಸೇಲ್ ದರ ಪ್ರಕಟಿಸಿಲ್ಲ',
  noRatesYetSubtitle: 'ಮೇಲೆ ವಸ್ತುಗಳನ್ನು ಸೇರಿಸಿ ಅಥವಾ ಧ್ವನಿ ದರ ನವೀಕರಣ ಬಳಸಿ.',
  yesterdayLabel: 'ನಿನ್ನೆ',
  deltaNewLabel: 'ಹೊಸ',
  deltaSameLabel: '=',
  rateSavedToast: 'ಹೋಲ್‌ಸೇಲ್ ದರ ಪ್ರಕಟಿಸಲಾಗಿದೆ.',
  rateDeletedToast: 'ಹೋಲ್‌ಸೇಲ್ ದರ ಅಳಿಸಲಾಗಿದೆ.',
  rateValidationErr: 'ವಸ್ತುವಿನ ಹೆಸರು ಮತ್ತು ಸರಿಯಾದ ದರ ನಮೂದಿಸಿ.',
  shopPhoneLabel: 'ಹೋಲ್‌ಸೇಲರ್ WhatsApp ಫೋನ್',
  shopPhonePlaceholder: 'ಆರ್ಡರ್‌ಗಳಿಗೆ 10 ಅಂಕಿಯ WhatsApp ಸಂಖ್ಯೆ',
  saveShopMetaBtn: 'ಸಂಪರ್ಕ ಉಳಿಸಿ',
  shopMetaSavedToast: 'ಹೋಲ್‌ಸೇಲರ್ ಸಂಪರ್ಕ ಉಳಿಸಲಾಗಿದೆ.',

  passManagerTitle: 'ದೃಢೀಕೃತ ರೀಟೇಲರ್ ಪಾಸ್ ನಿರ್ವಹಣೆ',
  passManagerSubtitle: 'ದೈನಂದಿನ ರೀಟೇಲರ್ ಖರೀದಿದಾರರಿಗೆ 4 ಅಂಕಿಯ PIN ನೀಡಿ ಮತ್ತು ಯಾವಾಗ ಬೇಕಾದರೂ ರದ್ದುಗೊಳಿಸಿ.',
  addRetailerHeading: 'ಅನುಮೋದಿತ ರೀಟೇಲರ್ ಸೇರಿಸಿ',
  retailerNameLabel: 'ರೀಟೇಲರ್ ಹೆಸರು',
  retailerNamePlaceholder: 'ಉದಾ: ರಮೇಶ್ ಕುಮಾರ್',
  retailerShopLabel: 'ರೀಟೇಲರ್ ಅಂಗಡಿ ಹೆಸರು',
  retailerShopPlaceholder: 'ಉದಾ: ಶ್ರೀ ಲಕ್ಷ್ಮಿ ಫ್ರೆಶ್ ಮಾರ್ಟ್',
  retailerPhoneLabel: 'ನೋಂದಾಯಿತ ಮೊಬೈಲ್ (10 ಅಂಕಿ)',
  retailerPhonePlaceholder: '98XXXXXXXX',
  retailerPinLabel: '4 ಅಂಕಿಯ PIN',
  retailerPinPlaceholder: '4 ಅಂಕಿ',
  autoPinBtn: 'ಆಟೋ PIN',
  retailerEmailLabel: 'ಐಚ್ಛಿಕ ಖಾತೆ ಇಮೇಲ್',
  retailerEmailPlaceholder: 'retailer@email.com (ಐಚ್ಛಿಕ)',
  saveRetailerBtn: 'ರೀಟೇಲರ್ ಪಾಸ್ ಉಳಿಸಿ',
  retailerSavedToast: 'ದೃಢೀಕೃತ ರೀಟೇಲರ್ ಪಾಸ್ ಉಳಿಸಲಾಗಿದೆ.',
  retailerValidationErr: 'ರೀಟೇಲರ್ ಹೆಸರು, ಅಂಗಡಿ, 10 ಅಂಕಿಯ ಫೋನ್ ಮತ್ತು 4 ಅಂಕಿಯ PIN ನಮೂದಿಸಿ.',
  verifiedRetailersListTitle: 'ಅನುಮೋದಿತ ರೀಟೇಲರ್ ಪಟ್ಟಿ',
  noRetailersYet: 'ಇನ್ನೂ ಯಾವುದೇ ರೀಟೇಲರ್ ಸೇರಿಸಿಲ್ಲ.',
  statusActive: 'ಸಕ್ರಿಯ',
  statusRevoked: 'ರದ್ದಾಗಿದೆ',
  copyPassBtn: 'ಪಾಸ್ ಕಾಪಿ',
  shareInviteWaBtn: 'WhatsApp ಆಹ್ವಾನ',
  revokeAccessBtn: 'ರದ್ದುಗೊಳಿಸಿ',
  restoreAccessBtn: 'ಮರುಸ್ಥಾಪಿಸಿ',
  removeRetailerBtn: 'ತೆಗೆಯಿರಿ',
  accessRevokedToast: 'ರೀಟೇಲರ್ ಪ್ರವೇಶ ತಕ್ಷಣ ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ.',
  accessRestoredToast: 'ರೀಟೇಲರ್ ಪ್ರವೇಶ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ.',
  inviteSharedToast: 'ಸುರಕ್ಷಿತ ಆಹ್ವಾನ ಹಂಚಲು ಸಿದ್ಧವಾಗಿದೆ.',
  invitePrivacyNote: 'WhatsApp ಆಹ್ವಾನದಲ್ಲಿ ಹೋಲ್‌ಸೇಲ್ ದರ ಇರುವುದಿಲ್ಲ — ಆ್ಯಪ್ ಒಳಗೆ PIN ಹಾಕಿ ತೆರೆಯಬೇಕು.',

  lockCardBadge: 'ಅಧಿಕೃತ ರೀಟೇಲರ್‌ಗಳಿಗೆ ಮಾತ್ರ',
  lockCardTitle: 'ಹೋಲ್‌ಸೇಲ್ ದರ ಬೋರ್ಡ್ ಲಾಕ್ ಆಗಿದೆ',
  lockCardSubtitle: 'ಲೈವ್ ಹೋಲ್‌ಸೇಲ್ ದರ ನೋಡಲು ಹೋಲ್‌ಸೇಲರ್ ಕೋಡ್, ನೋಂದಾಯಿತ ಫೋನ್ ಮತ್ತು 4 ಅಂಕಿಯ PIN ನಮೂದಿಸಿ.',
  enterCodeLabel: 'ಹೋಲ್‌ಸೇಲರ್ ಕೋಡ್',
  enterCodePlaceholder: 'ಉದಾ: BSW-4829',
  enterPhoneLabel: 'ನೋಂದಾಯಿತ ರೀಟೇಲರ್ ಫೋನ್',
  enterPhonePlaceholder: '10 ಅಂಕಿಯ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ',
  enterPinLabel: '4 ಅಂಕಿಯ PIN',
  enterPinPlaceholder: '••••',
  unlockFeedBtn: 'ಲೈವ್ ಹೋಲ್‌ಸೇಲ್ ದರ ತೆರೆಯಿರಿ',
  unlockWithAccountBtn: 'ಸೈನ್-ಇನ್ ಖಾತೆಯಿಂದ ತೆರೆಯಿರಿ',
  unlockCheckingLabel: 'ರೀಟೇಲರ್ ಪಾಸ್ ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...',
  authErrInvalidFields: 'ಹೋಲ್‌ಸೇಲರ್ ಕೋಡ್, 10 ಅಂಕಿಯ ಫೋನ್ ಮತ್ತು 4 ಅಂಕಿಯ PIN ನಮೂದಿಸಿ.',
  authErrNotFound: 'ಈ ಹೋಲ್‌ಸೇಲರ್ ಕೋಡ್‌ಗೆ ಯಾವುದೇ ದರ ಪಟ್ಟಿ ಸಿಗಲಿಲ್ಲ.',
  authErrInvalidPin: 'ಫೋನ್ ಸಂಖ್ಯೆ ಅಥವಾ 4 ಅಂಕಿಯ PIN ಹೊಂದಿಕೆಯಾಗಲಿಲ್ಲ.',
  authErrRevoked: 'ಹೋಲ್‌ಸೇಲರ್ ನಿಮ್ಮ ಪ್ರವೇಶವನ್ನು ರದ್ದುಗೊಳಿಸಿದ್ದಾರೆ.',
  authErrAccountMismatch: 'ಈ ಸೈನ್-ಇನ್ ಖಾತೆಗೆ ಸಕ್ರಿಯ ರೀಟೇಲರ್ ಪಾಸ್ ಲಿಂಕ್ ಆಗಿಲ್ಲ.',

  verifiedSessionBadge: 'ದೃಢೀಕೃತ ರೀಟೇಲರ್ ಪಾಸ್',
  lockRateBoardBtn: 'ದರ ಬೋರ್ಡ್ ಲಾಕ್ ಮಾಡಿ',
  lockedToast: 'ಹೋಲ್‌ಸೇಲ್ ದರ ಬೋರ್ಡ್ ಲಾಕ್ ಆಗಿದೆ.',
  speakRatesBtn: 'ಇಂದಿನ ಹೋಲ್‌ಸೇಲ್ ದರ ಕೇಳಿ',
  stopSpeakingBtn: 'ಮಾತು ನಿಲ್ಲಿಸಿ',
  refreshFeedBtn: 'ರಿಫ್ರೆಶ್',
  feedRefreshedToast: 'ಲೈವ್ ಹೋಲ್‌ಸೇಲ್ ದರ ನವೀಕರಿಸಲಾಗಿದೆ.',
  noLiveRatesYet: 'ಹೋಲ್‌ಸೇಲರ್ ಇಂದು ಇನ್ನೂ ಯಾವುದೇ ದರ ಪ್ರಕಟಿಸಿಲ್ಲ.',
  orderQtyLabel: 'ಆರ್ಡರ್ ಪ್ರಮಾಣ',
  morningOrderHeading: 'ಬೆಳಗಿನ ಆರ್ಡರ್ ತಯಾರಿಸಿ',
  morningOrderSelectedLine: '{count} ವಸ್ತು(ಗಳು) ಆಯ್ಕೆ',
  morningOrderTotalLabel: 'ಅಂದಾಜು ಹೋಲ್‌ಸೇಲ್ ಮೊತ್ತ',
  buildOrderWaBtn: 'ಬೆಳಗಿನ ಆರ್ಡರ್ ಕಳುಹಿಸಿ (WhatsApp)',
  saveOrderDraftBtn: 'ಖರೀದಿ ಡ್ರಾಫ್ಟ್ ಉಳಿಸಿ',
  clearSelectionBtn: 'ತೆರವು',
  orderEmptyErr: 'ಆರ್ಡರ್ ತಯಾರಿಸಲು ಕನಿಷ್ಠ ಒಂದು ವಸ್ತುವಿನ ಪ್ರಮಾಣ ಆಯ್ಕೆಮಾಡಿ.',
  orderDraftSavedToast: 'ಬೆಳಗಿನ ಖರೀದಿ ಡ್ರಾಫ್ಟ್ ಉಳಿಸಲಾಗಿದೆ.',
  orderWaSentToast: 'ಬೆಳಗಿನ ಆರ್ಡರ್ WhatsApp ನಲ್ಲಿ ತೆರೆಯಲಾಗಿದೆ.',
  recentDraftsHeading: 'ಉಳಿಸಿದ ಖರೀದಿ ಡ್ರಾಫ್ಟ್‌ಗಳು',

  waInviteHeading: 'ಭೂಮಿಶಕ್ತಿ ಖಾಸಗಿ ಹೋಲ್‌ಸೇಲ್ ದರ ಪಾಸ್',
  waInviteBodyLine: '{shop} ನಿಮ್ಮ ದೈನಂದಿನ ಹೋಲ್‌ಸೇಲ್ ದರ ಪ್ರವೇಶವನ್ನು ಅನುಮೋದಿಸಿದೆ.',
  waInviteStepsLine: 'BhoomiShakti -> ಗಲ್ಲಾ -> B2B ಹೋಲ್‌ಸೇಲ್ ದರಗಳು -> ರೀಟೇಲರ್ ಬ್ರಿಡ್ಜ್ ತೆರೆದು ನಿಮ್ಮ ಫೋನ್ + 4 ಅಂಕಿಯ PIN ನಮೂದಿಸಿ.',
  waInviteCodeLine: 'ಹೋಲ್‌ಸೇಲರ್ ಕೋಡ್: {code}',
  waInvitePhoneLine: 'ನೋಂದಾಯಿತ ಫೋನ್: {phone}',
  waInviteNoPricesFooter: 'B2B ಗೌಪ್ಯತೆಗಾಗಿ ದರಗಳನ್ನು ಸಾರ್ವಜನಿಕ ಸಂದೇಶದಲ್ಲಿ ಕಳುಹಿಸಲಾಗುವುದಿಲ್ಲ — ಆ್ಯಪ್ ಒಳಗೆ PIN ಅಗತ್ಯವಿದೆ.',
  waOrderHeading: 'ಬೆಳಗಿನ ಹೋಲ್‌ಸೇಲ್ ಖರೀದಿ ಆರ್ಡರ್',
  waOrderFromLine: 'ರೀಟೇಲರ್: {retailer} ({shop}) · {phone}',
  waOrderCodeLine: 'ಹೋಲ್‌ಸೇಲರ್ ಕೋಡ್: {code}',
  waOrderTotalLine: 'ಅಂದಾಜು ಹೋಲ್‌ಸೇಲ್ ಮೊತ್ತ: ₹{total}',
  speechIntroPrefix: '{shop} ನಿಂದ ಇಂದಿನ ಹೋಲ್‌ಸೇಲ್ ದರಗಳು.',
  speechItemPhrase: '{name}, ಪ್ರತಿ {unit} ಗೆ {price} ರೂಪಾಯಿ',
  speechUpPhrase: '{diff} ರೂಪಾಯಿ ಹೆಚ್ಚಾಗಿದೆ',
  speechDownPhrase: '{diff} ರೂಪಾಯಿ ಕಡಿಮೆಯಾಗಿದೆ',
  speechSamePhrase: 'ನಿನ್ನೆಯ ದರದಂತೆಯೇ ಇದೆ',
  speechNoRates: 'ಇನ್ನೂ ಯಾವುದೇ ಹೋಲ್‌ಸೇಲ್ ದರ ಪ್ರಕಟಿಸಿಲ್ಲ.',
};

const KN_EN: WholesaleBridgeStrings = {
  ...EN_IN,
  gallaTabSummary: 'Indina Galla',
  gallaTabB2bRates: 'B2B Wholesale Rates',
  roleEntryPillBtn: 'B2B Rates',

  modeWholesalerTitle: 'Indina Wholesale Rates Publish Maadi',
  modeWholesalerShort: 'Wholesaler Publisher',
  modeRetailerTitle: 'Live Wholesale Bridge — PIN Protected',
  modeRetailerShort: 'Retailer Bridge (PIN)',
  b2bIsolationNote: 'Private B2B bridge — walk-in customer basket athava public receipt nalli endu kanisalla.',

  wholesalerCodeLabel: 'Wholesaler Code',
  copyCodeBtn: 'Code Copy',
  copiedToast: 'Clipboard ge copy aayitu.',
  syncStatusCloud: 'Cloud + Local Sync',
  syncStatusLocal: 'Offline Local Ready',
  syncNowBtn: 'Sync',
  lastUpdatedPrefix: 'Update',
  neverUpdated: 'Innu update aagilla',

  unitLabels: {
    kg: 'kg',
    crate: 'crate',
    bag: 'bag',
    quintal: 'quintal',
    L: 'L',
    pcs: 'pcs',
  },

  publisherHeading: 'Indina Wholesale Rates Publish Maadi',
  publisherSubtitle: 'Belagina wholesale rates omme update maadi; PIN-verified retailers matra nodabahudu.',
  manageRetailersBtn: 'Verified Retailers Pass',
  activeRetailersBadge: '{count} active',
  voiceUpdateTitle: 'Voice Rate Update',
  voiceUpdateHint: 'Heege heli: "Tomato 28, Onion 32, Banana 450 crate" — rates auto update aagutte.',
  voiceListeningLabel: 'Wholesale rates kelisikolluttide...',
  voiceStartBtn: 'Rates Heli',
  voiceStopBtn: 'Stop & Apply',
  voiceApplyBtn: 'Apply Maadi',
  voicePlaceholder: 'e.g. Tomato 28, Onion 32, Potato 26 bag',
  voiceUpdatedToast: '{count} wholesale rate(s) update aayitu.',
  voiceNoItemsToast: 'Item-price sigalilla. "Tomato 28, Onion 32" try maadi.',
  addRateHeading: 'Wholesale Rate Serisi / Update Maadi',
  editRateHeading: 'Wholesale Rate Edit Maadi',
  itemNameLabel: 'Item Hesaru',
  itemNamePlaceholder: 'e.g. Tomato, Onion, Coriander',
  priceLabel: 'Indina Rate (₹)',
  pricePlaceholder: 'e.g. 28',
  unitLabel: 'Unit',
  saveRateBtn: 'Rate Publish Maadi',
  updateRateBtn: 'Rate Update Maadi',
  cancelEditBtn: 'Cancel',
  publishedRatesHeading: 'Published Wholesale Board',
  noRatesYetTitle: 'Innu wholesale rates publish aagilla',
  noRatesYetSubtitle: 'Mele items serisi athava Voice Rate Update use maadi.',
  yesterdayLabel: 'Ninne',
  deltaNewLabel: 'NEW',
  deltaSameLabel: '=',
  rateSavedToast: 'Wholesale rate publish aayitu.',
  rateDeletedToast: 'Wholesale rate delete aayitu.',
  rateValidationErr: 'Item hesaru mattu sariyaada wholesale price haaki.',
  shopPhoneLabel: 'Wholesaler WhatsApp Phone',
  shopPhonePlaceholder: 'Orders ge 10-digit WhatsApp number',
  saveShopMetaBtn: 'Contact Save',
  shopMetaSavedToast: 'Wholesaler contact save aayitu.',

  passManagerTitle: 'Verified Retailers Pass Manager',
  passManagerSubtitle: 'Daily retailer buyers ge 4-digit PIN kodi mattu yaavagalu revoke maadabahudu.',
  addRetailerHeading: 'Approved Retailer Serisi',
  retailerNameLabel: 'Retailer Hesaru',
  retailerNamePlaceholder: 'e.g. Ramesh Kumar',
  retailerShopLabel: 'Retailer Shop Hesaru',
  retailerShopPlaceholder: 'e.g. Sri Lakshmi Fresh Mart',
  retailerPhoneLabel: 'Registered Mobile (10-digit)',
  retailerPhonePlaceholder: '98XXXXXXXX',
  retailerPinLabel: '4-Digit Access PIN',
  retailerPinPlaceholder: '4 digits',
  autoPinBtn: 'Auto PIN',
  retailerEmailLabel: 'Optional Account Email',
  retailerEmailPlaceholder: 'retailer@email.com (optional)',
  saveRetailerBtn: 'Retailer Pass Save Maadi',
  retailerSavedToast: 'Verified retailer pass save aayitu.',
  retailerValidationErr: 'Retailer hesaru, shop, 10-digit phone mattu 4-digit PIN haaki.',
  verifiedRetailersListTitle: 'Approved Retailers List',
  noRetailersYet: 'Innu yaaru verified retailers serisilla.',
  statusActive: 'Active',
  statusRevoked: 'Revoked',
  copyPassBtn: 'Pass Copy',
  shareInviteWaBtn: 'WhatsApp Invite',
  revokeAccessBtn: 'Revoke',
  restoreAccessBtn: 'Restore',
  removeRetailerBtn: 'Remove',
  accessRevokedToast: 'Retailer access takshana revoke aayitu.',
  accessRestoredToast: 'Retailer access matte active aayitu.',
  inviteSharedToast: 'Secure invite share maadakke ready ide.',
  invitePrivacyNote: 'WhatsApp invite nalli raw wholesale price iralla — app olage PIN unlock beku.',

  lockCardBadge: 'AUTHORIZED RETAILERS ONLY',
  lockCardTitle: 'Wholesale Rate Bridge Lock Aagide',
  lockCardSubtitle: 'Live wholesale rates nodakke Wholesaler Code, registered phone mattu 4-digit PIN haaki.',
  enterCodeLabel: 'Wholesaler Code',
  enterCodePlaceholder: 'e.g. BSW-4829',
  enterPhoneLabel: 'Registered Retailer Phone',
  enterPhonePlaceholder: '10-digit mobile number',
  enterPinLabel: '4-Digit Access PIN',
  enterPinPlaceholder: '••••',
  unlockFeedBtn: 'Live Wholesale Rates Unlock Maadi',
  unlockWithAccountBtn: 'Signed-In Account Ninda Unlock Maadi',
  unlockCheckingLabel: 'Retailer pass check aaguttide...',
  authErrInvalidFields: 'Wholesaler Code, 10-digit phone mattu 4-digit PIN haaki.',
  authErrNotFound: 'Ee Wholesaler Code ge rate board sigalilla.',
  authErrInvalidPin: 'Phone athava 4-digit PIN match aagalilla.',
  authErrRevoked: 'Wholesaler nimma access revoke maadiddare.',
  authErrAccountMismatch: 'Ee signed-in account ge active retailer pass link aagilla.',

  verifiedSessionBadge: 'Verified Retailer Pass',
  lockRateBoardBtn: 'Rate Board Lock Maadi',
  lockedToast: 'Wholesale Rate Board lock aayitu.',
  speakRatesBtn: 'Indina Wholesale Rates Keli',
  stopSpeakingBtn: 'Stop Speaking',
  refreshFeedBtn: 'Refresh',
  feedRefreshedToast: 'Live wholesale rates refresh aayitu.',
  noLiveRatesYet: 'Wholesaler ivattu innu items publish maadilla.',
  orderQtyLabel: 'Order Qty',
  morningOrderHeading: 'Morning Order Ready Maadi',
  morningOrderSelectedLine: '{count} item(s) select aagide',
  morningOrderTotalLabel: 'Est. Wholesale Total',
  buildOrderWaBtn: 'Morning Order Kalisiri (WhatsApp)',
  saveOrderDraftBtn: 'Procurement Draft Save Maadi',
  clearSelectionBtn: 'Clear',
  orderEmptyErr: 'Morning order maadakke kanishta ondu item quantity select maadi.',
  orderDraftSavedToast: 'Morning procurement draft save aayitu.',
  orderWaSentToast: 'Morning order WhatsApp nalli open aayitu.',
  recentDraftsHeading: 'Saved Procurement Drafts',

  waInviteHeading: 'BhoomiShakti Private Wholesale Rate Pass',
  waInviteBodyLine: '{shop} nimma daily wholesale rate access approve maadide.',
  waInviteStepsLine: 'BhoomiShakti -> Galla -> B2B Wholesale Rates -> Retailer Bridge open maadi nimma phone + 4-digit PIN haaki.',
  waInviteCodeLine: 'Wholesaler Code: {code}',
  waInvitePhoneLine: 'Registered Phone: {phone}',
  waInviteNoPricesFooter: 'B2B privacy gaagi raw wholesale prices message nalli kalisalla — app olage PIN unlock beku.',
  waOrderHeading: 'Morning Wholesale Procurement Order',
  waOrderFromLine: 'Retailer: {retailer} ({shop}) · {phone}',
  waOrderCodeLine: 'Wholesaler Code: {code}',
  waOrderTotalLine: 'Estimated Wholesale Total: ₹{total}',
  speechIntroPrefix: '{shop} inda indina wholesale rates.',
  speechItemPhrase: '{name}, {unit} ge {price} rupaayi',
  speechUpPhrase: '{diff} rupaayi hecchagide',
  speechDownPhrase: '{diff} rupaayi kadimeyagide',
  speechSamePhrase: 'ninne rate tarene ide',
  speechNoRates: 'Innu wholesale rates publish aagilla.',
};

const TE_IN: WholesaleBridgeStrings = {
  ...EN_IN,
  gallaTabSummary: 'నేటి గల్లా',
  gallaTabB2bRates: 'B2B హోల్‌సేల్ ధరలు',
  roleEntryPillBtn: 'B2B ధరలు',

  modeWholesalerTitle: 'నేటి హోల్‌సేల్ ధరలు ప్రచురించండి',
  modeWholesalerShort: 'హోల్‌సేల్ ప్రచురణ',
  modeRetailerTitle: 'లైవ్ హోల్‌సేల్ బ్రిడ్జ్ — PIN రక్షితం',
  modeRetailerShort: 'రిటైలర్ బ్రిడ్జ్ (PIN)',
  b2bIsolationNote: 'ప్రైవేట్ B2B బ్రిడ్జ్ — సాధారణ కస్టమర్ బాస్కెట్ లేదా పబ్లిక్ రసీదులో ఎప్పుడూ కనిపించదు.',

  wholesalerCodeLabel: 'హోల్‌సేలర్ కోడ్',
  copyCodeBtn: 'కోడ్ కాపీ',
  copiedToast: 'క్లిప్‌బోర్డ్‌కు కాపీ చేయబడింది.',
  syncStatusCloud: 'క్లౌడ్ + లోకల్ సింక్',
  syncStatusLocal: 'ఆఫ్‌లైన్ లోకల్ సిద్ధం',
  syncNowBtn: 'సింక్',
  lastUpdatedPrefix: 'అప్‌డేట్',
  neverUpdated: 'ఇంకా అప్‌డేట్ కాలేదు',

  unitLabels: {
    kg: 'కిలో',
    crate: 'క్రేట్',
    bag: 'బస్తా',
    quintal: 'క్వింటాల్',
    L: 'లీటర్',
    pcs: 'నగ',
  },

  publisherHeading: 'నేటి హోల్‌సేల్ ధరలు ప్రచురించండి',
  publisherSubtitle: 'ఉదయం హోల్‌సేల్ ధరలను ఒకసారి అప్‌డేట్ చేయండి; మీ PIN ధృవీకరించిన రిటైలర్లు మాత్రమే చూడగలరు.',
  manageRetailersBtn: 'ధృవీకరించిన రిటైలర్ పాస్',
  activeRetailersBadge: '{count} యాక్టివ్',
  voiceUpdateTitle: 'వాయిస్ రేట్ అప్‌డేట్',
  voiceUpdateHint: 'ఉదా: "టమాటా 28, ఉల్లిపాయ 32, అరటి 450 క్రేట్" అని చెప్పండి.',
  voiceListeningLabel: 'హోల్‌సేల్ ధరలు వింటోంది...',
  voiceStartBtn: 'ధరలు చెప్పండి',
  voiceStopBtn: 'ఆపి వర్తించు',
  voiceApplyBtn: 'వర్తించు',
  voicePlaceholder: 'ఉదా: టమాటా 28, ఉల్లిపాయ 32, బంగాళాదుంప 26 బస్తా',
  voiceUpdatedToast: '{count} హోల్‌సేల్ ధర(లు) అప్‌డేట్ అయ్యాయి.',
  voiceNoItemsToast: 'వస్తువు-ధర గుర్తించబడలేదు. "Tomato 28, Onion 32" ప్రయత్నించండి.',
  addRateHeading: 'హోల్‌సేల్ ధర జోడించు / అప్‌డేట్',
  editRateHeading: 'హోల్‌సేల్ ధర సవరించు',
  itemNameLabel: 'వస్తువు పేరు',
  itemNamePlaceholder: 'ఉదా: టమాటా, ఉల్లిపాయ, కొత్తిమీర',
  priceLabel: 'నేటి ధర (₹)',
  pricePlaceholder: 'ఉదా: 28',
  unitLabel: 'యూనిట్',
  saveRateBtn: 'ధర ప్రచురించు',
  updateRateBtn: 'ధర అప్‌డేట్ చేయి',
  cancelEditBtn: 'రద్దు',
  publishedRatesHeading: 'ప్రచురించిన హోల్‌సేల్ బోర్డ్',
  noRatesYetTitle: 'ఇంకా హోల్‌సేల్ ధరలు ప్రచురించలేదు',
  noRatesYetSubtitle: 'పైన వస్తువులను జోడించండి లేదా వాయిస్ రేట్ అప్‌డేట్ వాడండి.',
  yesterdayLabel: 'నిన్న',
  deltaNewLabel: 'కొత్త',
  deltaSameLabel: '=',
  rateSavedToast: 'హోల్‌సేల్ ధర ప్రచురించబడింది.',
  rateDeletedToast: 'హోల్‌సేల్ ధర తొలగించబడింది.',
  rateValidationErr: 'వస్తువు పేరు మరియు సరైన ధర నమోదు చేయండి.',
  shopPhoneLabel: 'హోల్‌సేలర్ WhatsApp ఫోన్',
  shopPhonePlaceholder: 'ఆర్డర్ల కోసం 10 అంకెల WhatsApp నంబర్',
  saveShopMetaBtn: 'కాంటాక్ట్ సేవ్',
  shopMetaSavedToast: 'హోల్‌సేలర్ కాంటాక్ట్ సేవ్ చేయబడింది.',

  passManagerTitle: 'ధృవీకరించిన రిటైలర్ పాస్ మేనేజర్',
  passManagerSubtitle: 'రోజువారీ రిటైలర్ కొనుగోలుదారులకు 4 అంకెల PIN ఇవ్వండి, ఎప్పుడైనా రద్దు చేయండి.',
  addRetailerHeading: 'ఆమోదించిన రిటైలర్‌ను జోడించు',
  retailerNameLabel: 'రిటైలర్ పేరు',
  retailerNamePlaceholder: 'ఉదా: రమేష్ కుమార్',
  retailerShopLabel: 'రిటైలర్ షాప్ పేరు',
  retailerShopPlaceholder: 'ఉదా: శ్రీ లక్ష్మి ఫ్రెష్ మార్ట్',
  retailerPhoneLabel: 'నమోదిత మొబైల్ (10 అంకెలు)',
  retailerPhonePlaceholder: '98XXXXXXXX',
  retailerPinLabel: '4 అంకెల యాక్సెస్ PIN',
  retailerPinPlaceholder: '4 అంకెలు',
  autoPinBtn: 'ఆటో PIN',
  retailerEmailLabel: 'ఐచ్ఛిక ఖాతా ఇమెయిల్',
  retailerEmailPlaceholder: 'retailer@email.com (ఐచ్ఛికం)',
  saveRetailerBtn: 'రిటైలర్ పాస్ సేవ్ చేయి',
  retailerSavedToast: 'రిటైలర్ పాస్ సేవ్ చేయబడింది.',
  retailerValidationErr: 'రిటైలర్ పేరు, షాప్, 10 అంకెల ఫోన్ మరియు 4 అంకెల PIN నమోదు చేయండి.',
  verifiedRetailersListTitle: 'ఆమోదించిన రిటైలర్ల జాబితా',
  noRetailersYet: 'ఇంకా రిటైలర్లను జోడించలేదు.',
  statusActive: 'యాక్టివ్',
  statusRevoked: 'రద్దు చేయబడింది',
  copyPassBtn: 'పాస్ కాపీ',
  shareInviteWaBtn: 'WhatsApp ఆహ్వానం',
  revokeAccessBtn: 'రద్దు చేయి',
  restoreAccessBtn: 'పునరుద్ధరించు',
  removeRetailerBtn: 'తొలగించు',
  accessRevokedToast: 'రిటైలర్ యాక్సెస్ వెంటనే రద్దు చేయబడింది.',
  accessRestoredToast: 'రిటైలర్ యాక్సెస్ పునరుద్ధరించబడింది.',
  inviteSharedToast: 'సురక్షిత ఆహ్వానం సిద్ధంగా ఉంది.',
  invitePrivacyNote: 'WhatsApp ఆహ్వానంలో హోల్‌సేల్ ధరలు ఉండవు — యాప్‌లో PIN అన్‌లాక్ అవసరం.',

  lockCardBadge: 'అధీకృత రిటైలర్లకు మాత్రమే',
  lockCardTitle: 'హోల్‌సేల్ రేట్ బ్రిడ్జ్ లాక్ చేయబడింది',
  lockCardSubtitle: 'లైవ్ హోల్‌సేల్ ధరలు చూడటానికి హోల్‌సేలర్ కోడ్, ఫోన్ మరియు 4 అంకెల PIN నమోదు చేయండి.',
  enterCodeLabel: 'హోల్‌సేలర్ కోడ్',
  enterCodePlaceholder: 'ఉదా: BSW-4829',
  enterPhoneLabel: 'నమోదిత రిటైలర్ ఫోన్',
  enterPhonePlaceholder: '10 అంకెల మొబైల్ నంబర్',
  enterPinLabel: '4 అంకెల యాక్సెస్ PIN',
  enterPinPlaceholder: '••••',
  unlockFeedBtn: 'లైవ్ హోల్‌సేల్ ధరలు అన్‌లాక్ చేయి',
  unlockWithAccountBtn: 'సైన్-ఇన్ ఖాతాతో అన్‌లాక్ చేయి',
  unlockCheckingLabel: 'రిటైలర్ పాస్ తనిఖీ చేస్తోంది...',
  authErrInvalidFields: 'హోల్‌సేలర్ కోడ్, 10 అంకెల ఫోన్ మరియు 4 అంకెల PIN నమోదు చేయండి.',
  authErrNotFound: 'ఈ హోల్‌సేలర్ కోడ్‌కు రేట్ బోర్డ్ కనబడలేదు.',
  authErrInvalidPin: 'ఫోన్ లేదా 4 అంకెల PIN సరిపోలలేదు.',
  authErrRevoked: 'హోల్‌సేలర్ మీ యాక్సెస్‌ను రద్దు చేశారు.',
  authErrAccountMismatch: 'ఈ సైన్-ఇన్ ఖాతాకు యాక్టివ్ రిటైలర్ పాస్ లింక్ కాలేదు.',

  verifiedSessionBadge: 'ధృవీకరించిన రిటైలర్ పాస్',
  lockRateBoardBtn: 'రేట్ బోర్డ్ లాక్ చేయి',
  lockedToast: 'హోల్‌సేల్ రేట్ బోర్డ్ లాక్ చేయబడింది.',
  speakRatesBtn: 'నేటి హోల్‌సేల్ ధరలు వినండి',
  stopSpeakingBtn: 'ఆపండి',
  refreshFeedBtn: 'రిఫ్రెష్',
  feedRefreshedToast: 'లైవ్ హోల్‌సేల్ ధరలు రిఫ్రెష్ అయ్యాయి.',
  noLiveRatesYet: 'హోల్‌సేలర్ ఈరోజు ఇంకా ధరలు ప్రచురించలేదు.',
  orderQtyLabel: 'ఆర్డర్ పరిమాణం',
  morningOrderHeading: 'ఉదయం ఆర్డర్ తయారు చేయి',
  morningOrderSelectedLine: '{count} వస్తువు(లు) ఎంచుకున్నారు',
  morningOrderTotalLabel: 'అంచనా హోల్‌సేల్ మొత్తం',
  buildOrderWaBtn: 'ఉదయం ఆర్డర్ పంపు (WhatsApp)',
  saveOrderDraftBtn: 'కొనుగోలు డ్రాఫ్ట్ సేవ్ చేయి',
  clearSelectionBtn: 'క్లియర్',
  orderEmptyErr: 'ఆర్డర్ తయారు చేయడానికి కనీసం ఒక వస్తువు పరిమాణం ఎంచుకోండి.',
  orderDraftSavedToast: 'ఉదయం కొనుగోలు డ్రాఫ్ట్ సేవ్ చేయబడింది.',
  orderWaSentToast: 'ఉదయం ఆర్డర్ WhatsApp లో తెరవబడింది.',
  recentDraftsHeading: 'సేవ్ చేసిన కొనుగోలు డ్రాఫ్ట్‌లు',

  waInviteHeading: 'భూమిశక్తి ప్రైవేట్ హోల్‌సేల్ రేట్ పాస్',
  waInviteBodyLine: '{shop} మీ రోజువారీ హోల్‌సేల్ ధరల యాక్సెస్‌ను ఆమోదించింది.',
  waInviteStepsLine: 'BhoomiShakti -> గల్లా -> B2B హోల్‌సేల్ ధరలు -> రిటైలర్ బ్రిడ్జ్ తెరిచి మీ ఫోన్ + 4 అంకెల PIN నమోదు చేయండి.',
  waInviteCodeLine: 'హోల్‌సేలర్ కోడ్: {code}',
  waInvitePhoneLine: 'నమోదిత ఫోన్: {phone}',
  waInviteNoPricesFooter: 'B2B గోప్యత కోసం ధరలు సందేశంలో పంపబడవు — యాప్‌లో PIN అన్‌లాక్ అవసరం.',
  waOrderHeading: 'ఉదయం హోల్‌సేల్ కొనుగోలు ఆర్డర్',
  waOrderFromLine: 'రిటైలర్: {retailer} ({shop}) · {phone}',
  waOrderCodeLine: 'హోల్‌సేలర్ కోడ్: {code}',
  waOrderTotalLine: 'అంచనా హోల్‌సేల్ మొత్తం: ₹{total}',
  speechIntroPrefix: '{shop} నుండి నేటి హోల్‌సేల్ ధరలు.',
  speechItemPhrase: '{name}, {unit} కు {price} రూపాయలు',
  speechUpPhrase: '{diff} రూపాయలు పెరిగింది',
  speechDownPhrase: '{diff} రూపాయలు తగ్గింది',
  speechSamePhrase: 'నిన్నటి ధరగానే ఉంది',
  speechNoRates: 'ఇంకా హోల్‌సేల్ ధరలు ప్రచురించబడలేదు.',
};

const TA_IN: WholesaleBridgeStrings = {
  ...EN_IN,
  gallaTabSummary: 'இன்றைய கல்லா',
  gallaTabB2bRates: 'B2B மொத்த விலைகள்',
  roleEntryPillBtn: 'B2B விலைகள்',

  modeWholesalerTitle: 'இன்றைய மொத்த விலைகளை வெளியிடுங்கள்',
  modeWholesalerShort: 'மொத்த வியாபாரி',
  modeRetailerTitle: 'நேரடி மொத்த விலை பாலம் — PIN பாதுகாப்பு',
  modeRetailerShort: 'சில்லறை பாலம் (PIN)',
  b2bIsolationNote: 'தனியார் B2B பாலம் — சாதாரண வாடிக்கையாளர் கூடை அல்லது பொது ரசீதில் ஒருபோதும் காட்டப்படாது.',

  wholesalerCodeLabel: 'மொத்த வியாபாரி குறியீடு',
  copyCodeBtn: 'குறியீடு நகல்',
  copiedToast: 'கிளிப்போர்டில் நகலெடுக்கப்பட்டது.',
  syncStatusCloud: 'கிளவுட் + உள்ளூர் ஒத்திசைவு',
  syncStatusLocal: 'ஆஃப்லைன் உள்ளூர் தயார்',
  syncNowBtn: 'ஒத்திசைவு',
  lastUpdatedPrefix: 'புதுப்பிப்பு',
  neverUpdated: 'இன்னும் புதுப்பிக்கப்படவில்லை',

  unitLabels: {
    kg: 'கிலோ',
    crate: 'கிரேட்',
    bag: 'மூட்டை',
    quintal: 'குவிண்டால்',
    L: 'லிட்டர்',
    pcs: 'எண்',
  },

  publisherHeading: 'இன்றைய மொத்த விலைகளை வெளியிடுங்கள்',
  publisherSubtitle: 'காலை மொத்த விலைகளை ஒருமுறை புதுப்பிக்கவும்; PIN அங்கீகரிக்கப்பட்ட சில்லறை வியாபாரிகள் மட்டுமே பார்க்க முடியும்.',
  manageRetailersBtn: 'அங்கீகரிக்கப்பட்ட சில்லறை பாஸ்',
  activeRetailersBadge: '{count} செயலில்',
  voiceUpdateTitle: 'குரல் விலை புதுப்பிப்பு',
  voiceUpdateHint: 'எ.கா: "தக்காளி 28, வெங்காயம் 32, வாழைப்பழம் 450 கிரேட்" என்று சொல்லவும்.',
  voiceListeningLabel: 'மொத்த விலைகளைக் கேட்கிறது...',
  voiceStartBtn: 'விலை சொல்லுங்கள்',
  voiceStopBtn: 'நிறுத்தி சேர்',
  voiceApplyBtn: 'பயன்படுத்து',
  voicePlaceholder: 'எ.கா: தக்காளி 28, வெங்காயம் 32, உருளைக்கிழங்கு 26 மூட்டை',
  voiceUpdatedToast: '{count} மொத்த விலை(கள்) புதுப்பிக்கப்பட்டன.',
  voiceNoItemsToast: 'பொருள்-விலை கண்டறியப்படவில்லை. "Tomato 28, Onion 32" முயற்சிக்கவும்.',
  addRateHeading: 'மொத்த விலை சேர் / புதுப்பி',
  editRateHeading: 'மொத்த விலை திருத்து',
  itemNameLabel: 'பொருளின் பெயர்',
  itemNamePlaceholder: 'எ.கா: தக்காளி, வெங்காயம், கொத்தமல்லி',
  priceLabel: 'இன்றைய விலை (₹)',
  pricePlaceholder: 'எ.கா: 28',
  unitLabel: 'அலகு',
  saveRateBtn: 'விலை வெளியிடு',
  updateRateBtn: 'விலை புதுப்பி',
  cancelEditBtn: 'ரத்து',
  publishedRatesHeading: 'வெளியிடப்பட்ட மொத்த விலை பலகை',
  noRatesYetTitle: 'இன்னும் மொத்த விலைகள் வெளியிடப்படவில்லை',
  noRatesYetSubtitle: 'மேலே பொருட்களைச் சேர்க்கவும் அல்லது குரல் புதுப்பிப்பைப் பயன்படுத்தவும்.',
  yesterdayLabel: 'நேற்று',
  deltaNewLabel: 'புதிய',
  deltaSameLabel: '=',
  rateSavedToast: 'மொத்த விலை வெளியிடப்பட்டது.',
  rateDeletedToast: 'மொத்த விலை நீக்கப்பட்டது.',
  rateValidationErr: 'பொருளின் பெயர் மற்றும் சரியான விலையை உள்ளிடவும்.',
  shopPhoneLabel: 'மொத்த வியாபாரி WhatsApp எண்',
  shopPhonePlaceholder: 'ஆர்டர்களுக்கு 10 இலக்க WhatsApp எண்',
  saveShopMetaBtn: 'தொடர்பு சேமி',
  shopMetaSavedToast: 'தொடர்பு சேமிக்கப்பட்டது.',

  passManagerTitle: 'அங்கீகரிக்கப்பட்ட சில்லறை பாஸ் நிர்வாகி',
  passManagerSubtitle: 'தினசரி சில்லறை வாங்குபவர்களுக்கு 4 இலக்க PIN வழங்கவும், எப்போது வேண்டுமானாலும் ரத்து செய்யவும்.',
  addRetailerHeading: 'அங்கீகரிக்கப்பட்ட சில்லறை வியாபாரியைச் சேர்',
  retailerNameLabel: 'வியாபாரி பெயர்',
  retailerNamePlaceholder: 'எ.கா: ரமேஷ் குமார்',
  retailerShopLabel: 'கடை பெயர்',
  retailerShopPlaceholder: 'எ.கா: ஸ்ரீ லட்சுமி பிரெஷ் மார்ட்',
  retailerPhoneLabel: 'பதிவு மொபைல் (10 இலக்கம்)',
  retailerPhonePlaceholder: '98XXXXXXXX',
  retailerPinLabel: '4 இலக்க அணுகல் PIN',
  retailerPinPlaceholder: '4 இலக்கம்',
  autoPinBtn: 'ஆட்டோ PIN',
  retailerEmailLabel: 'விருப்ப கணக்கு மின்னஞ்சல்',
  retailerEmailPlaceholder: 'retailer@email.com (விருப்பம்)',
  saveRetailerBtn: 'சில்லறை பாஸ் சேமி',
  retailerSavedToast: 'சில்லறை பாஸ் சேமிக்கப்பட்டது.',
  retailerValidationErr: 'பெயர், கடை, 10 இலக்க எண் மற்றும் 4 இலக்க PIN உள்ளிடவும்.',
  verifiedRetailersListTitle: 'அங்கீகரிக்கப்பட்ட சில்லறை பட்டியல்',
  noRetailersYet: 'இன்னும் சில்லறை வியாபாரிகள் சேர்க்கப்படவில்லை.',
  statusActive: 'செயலில்',
  statusRevoked: 'ரத்து செய்யப்பட்டது',
  copyPassBtn: 'பாஸ் நகல்',
  shareInviteWaBtn: 'WhatsApp அழைப்பு',
  revokeAccessBtn: 'ரத்து செய்',
  restoreAccessBtn: 'மீட்டெடு',
  removeRetailerBtn: 'நீக்கு',
  accessRevokedToast: 'சில்லறை அணுகல் உடனடியாக ரத்து செய்யப்பட்டது.',
  accessRestoredToast: 'சில்லறை அணுகல் மீட்டெடுக்கப்பட்டது.',
  inviteSharedToast: 'பாதுகாப்பான அழைப்பு தயார்.',
  invitePrivacyNote: 'WhatsApp அழைப்பில் மொத்த விலைகள் இருக்காது — ஆப்பில் PIN திறப்பு அவசியம்.',

  lockCardBadge: 'அங்கீகரிக்கப்பட்ட சில்லறை வியாபாரிகளுக்கு மட்டும்',
  lockCardTitle: 'மொத்த விலை பாலம் பூட்டப்பட்டுள்ளது',
  lockCardSubtitle: 'நேரடி மொத்த விலைகளைப் பார்க்க குறியீடு, பதிவு எண் மற்றும் 4 இலக்க PIN உள்ளிடவும்.',
  enterCodeLabel: 'மொத்த வியாபாரி குறியீடு',
  enterCodePlaceholder: 'எ.கா: BSW-4829',
  enterPhoneLabel: 'பதிவு சில்லறை எண்',
  enterPhonePlaceholder: '10 இலக்க மொபைல் எண்',
  enterPinLabel: '4 இலக்க அணுகல் PIN',
  enterPinPlaceholder: '••••',
  unlockFeedBtn: 'நேரடி மொத்த விலைகளைத் திற',
  unlockWithAccountBtn: 'உள்நுழைந்த கணக்கால் திற',
  unlockCheckingLabel: 'சில்லறை பாஸ் சரிபார்க்கப்படுகிறது...',
  authErrInvalidFields: 'குறியீடு, 10 இலக்க எண் மற்றும் 4 இலக்க PIN உள்ளிடவும்.',
  authErrNotFound: 'இந்த குறியீட்டிற்கு மொத்த விலை பலகை இல்லை.',
  authErrInvalidPin: 'எண் அல்லது 4 இலக்க PIN பொருந்தவில்லை.',
  authErrRevoked: 'மொத்த வியாபாரி உங்கள் அணுகலை ரத்து செய்துள்ளார்.',
  authErrAccountMismatch: 'இந்த கணக்கிற்கு செயலில் உள்ள சில்லறை பாஸ் இணைக்கப்படவில்லை.',

  verifiedSessionBadge: 'அங்கீகரிக்கப்பட்ட சில்லறை பாஸ்',
  lockRateBoardBtn: 'பலகையைப் பூட்டு',
  lockedToast: 'மொத்த விலை பலகை பூட்டப்பட்டது.',
  speakRatesBtn: 'இன்றைய மொத்த விலைகளைக் கேளுங்கள்',
  stopSpeakingBtn: 'நிறுத்து',
  refreshFeedBtn: 'புதுப்பி',
  feedRefreshedToast: 'நேரடி மொத்த விலைகள் புதுப்பிக்கப்பட்டன.',
  noLiveRatesYet: 'மொத்த வியாபாரி இன்று இன்னும் விலைகளை வெளியிடவில்லை.',
  orderQtyLabel: 'ஆர்டர் அளவு',
  morningOrderHeading: 'காலை ஆர்டர் உருவாக்கு',
  morningOrderSelectedLine: '{count} பொருள்(கள்) தேர்வு',
  morningOrderTotalLabel: 'மதிப்பிடப்பட்ட மொத்த தொகை',
  buildOrderWaBtn: 'காலை ஆர்டர் அனுப்பு (WhatsApp)',
  saveOrderDraftBtn: 'கொள்முதல் வரைவு சேமி',
  clearSelectionBtn: 'அழி',
  orderEmptyErr: 'ஆர்டர் உருவாக்க குறைந்தது ஒரு பொருளின் அளவைத் தேர்ந்தெடுக்கவும்.',
  orderDraftSavedToast: 'காலை கொள்முதல் வரைவு சேமிக்கப்பட்டது.',
  orderWaSentToast: 'காலை ஆர்டர் WhatsApp-ல் திறக்கப்பட்டது.',
  recentDraftsHeading: 'சேமித்த கொள்முதல் வரைவுகள்',

  waInviteHeading: 'பூமிசக்தி தனியார் மொத்த விலை பாஸ்',
  waInviteBodyLine: '{shop} உங்கள் தினசரி மொத்த விலை அணுகலை அங்கீகரித்துள்ளது.',
  waInviteStepsLine: 'BhoomiShakti -> கல்லா -> B2B மொத்த விலைகள் -> சில்லறை பாலம் திறந்து உங்கள் எண் + 4 இலக்க PIN உள்ளிடவும்.',
  waInviteCodeLine: 'மொத்த வியாபாரி குறியீடு: {code}',
  waInvitePhoneLine: 'பதிவு எண்: {phone}',
  waInviteNoPricesFooter: 'B2B தனியுரிமைக்காக விலைகள் பொது செய்தியில் அனுப்பப்படாது — ஆப்பில் PIN அவசியம்.',
  waOrderHeading: 'காலை மொத்த கொள்முதல் ஆர்டர்',
  waOrderFromLine: 'சில்லறை: {retailer} ({shop}) · {phone}',
  waOrderCodeLine: 'மொத்த வியாபாரி குறியீடு: {code}',
  waOrderTotalLine: 'மதிப்பிடப்பட்ட மொத்த தொகை: ₹{total}',
  speechIntroPrefix: '{shop} வழங்கும் இன்றைய மொத்த விலைகள்.',
  speechItemPhrase: '{name}, ஒரு {unit} {price} ரூபாய்',
  speechUpPhrase: '{diff} ரூபாய் உயர்வு',
  speechDownPhrase: '{diff} ரூபாய் குறைவு',
  speechSamePhrase: 'நேற்றைய விலையே தொடர்கிறது',
  speechNoRates: 'இன்னும் மொத்த விலைகள் வெளியிடப்படவில்லை.',
};

const ML_IN: WholesaleBridgeStrings = {
  ...EN_IN,
  gallaTabSummary: 'ഇന്നത്തെ ഗല്ല',
  gallaTabB2bRates: 'B2B ഹോൾസെയിൽ നിരക്കുകൾ',
  roleEntryPillBtn: 'B2B നിരക്കുകൾ',

  modeWholesalerTitle: 'ഇന്നത്തെ ഹോൾസെയിൽ നിരക്കുകൾ പ്രസിദ്ധീകരിക്കുക',
  modeWholesalerShort: 'ഹോൾസെയിൽ പ്രസാധകൻ',
  modeRetailerTitle: 'ലൈവ് ഹോൾസെയിൽ ബ്രിഡ്ജ് — PIN സുരക്ഷിതം',
  modeRetailerShort: 'റീട്ടെയിലർ ബ്രിഡ്ജ് (PIN)',
  b2bIsolationNote: 'സ്വകാര്യ B2B ബ്രിഡ്ജ് — സാധാരണ ഉപഭോക്തൃ ബാസ്കറ്റിലോ പൊതു രസീതിലോ ഒരിക്കലും കാണിക്കില്ല.',

  wholesalerCodeLabel: 'ഹോൾസെയിലർ കോഡ്',
  copyCodeBtn: 'കോഡ് കോപ്പി',
  copiedToast: 'ക്ലിപ്പ്ബോർഡിലേക്ക് കോപ്പി ചെയ്തു.',
  syncStatusCloud: 'ക്ലൗഡ് + ലോക്കൽ സിങ്ക്',
  syncStatusLocal: 'ഓഫ്‌ലൈൻ ലോക്കൽ തയ്യാർ',
  syncNowBtn: 'സിങ്ക്',
  lastUpdatedPrefix: 'പുതുക്കിയത്',
  neverUpdated: 'ഇതുവരെ പുതുക്കിയിട്ടില്ല',

  unitLabels: {
    kg: 'കിലോ',
    crate: 'ക്രേറ്റ്',
    bag: 'ചാക്ക്',
    quintal: 'ക്വിന്റൽ',
    L: 'ലിറ്റർ',
    pcs: 'എണ്ണം',
  },

  publisherHeading: 'ഇന്നത്തെ ഹോൾസെയിൽ നിരക്കുകൾ പ്രസിദ്ധീകരിക്കുക',
  publisherSubtitle: 'രാവിലത്തെ നിരക്കുകൾ ഒരിക്കൽ പുതുക്കുക; നിങ്ങളുടെ PIN അംഗീകൃത റീട്ടെയിലർമാർക്ക് മാത്രം കാണാം.',
  manageRetailersBtn: 'അംഗീകൃത റീട്ടെയിലർ പാസ്',
  activeRetailersBadge: '{count} സജീവം',
  voiceUpdateTitle: 'വോയ്സ് നിരക്ക് അപ്ഡേറ്റ്',
  voiceUpdateHint: 'ഉദാ: "തക്കാളി 28, ഉള്ളി 32, വാഴപ്പഴം 450 ക്രേറ്റ്" എന്ന് പറയുക.',
  voiceListeningLabel: 'ഹോൾസെയിൽ നിരക്കുകൾ കേൾക്കുന്നു...',
  voiceStartBtn: 'നിരക്ക് പറയുക',
  voiceStopBtn: 'നിർത്തി ചേർക്കുക',
  voiceApplyBtn: 'ചേർക്കുക',
  voicePlaceholder: 'ഉദാ: തക്കാളി 28, ഉള്ളി 32, ഉരുളക്കിഴങ്ങ് 26 ചാക്ക്',
  voiceUpdatedToast: '{count} ഹോൾസെയിൽ നിരക്ക്(കൾ) പുതുക്കി.',
  voiceNoItemsToast: 'ഇനവും വിലയും തിരിച്ചറിഞ്ഞില്ല. "Tomato 28, Onion 32" ശ്രമിക്കുക.',
  addRateHeading: 'ഹോൾസെയിൽ നിരക്ക് ചേർക്കുക / പുതുക്കുക',
  editRateHeading: 'ഹോൾസെയിൽ നിരക്ക് തിരുത്തുക',
  itemNameLabel: 'ഇനത്തിന്റെ പേര്',
  itemNamePlaceholder: 'ഉദാ: തക്കാളി, ഉള്ളി, മല്ലിയില',
  priceLabel: 'ഇന്നത്തെ നിരക്ക് (₹)',
  pricePlaceholder: 'ഉദാ: 28',
  unitLabel: 'യൂണിറ്റ്',
  saveRateBtn: 'നിരക്ക് പ്രസിദ്ധീകരിക്കുക',
  updateRateBtn: 'നിരക്ക് പുതുക്കുക',
  cancelEditBtn: 'റദ്ദാക്കുക',
  publishedRatesHeading: 'പ്രസിദ്ധീകരിച്ച ഹോൾസെയിൽ ബോർഡ്',
  noRatesYetTitle: 'ഇതുവരെ നിരക്കുകൾ പ്രസിദ്ധീകരിച്ചിട്ടില്ല',
  noRatesYetSubtitle: 'മുകളിൽ ഇനങ്ങൾ ചേർക്കുക അല്ലെങ്കിൽ വോയ്സ് അപ്ഡേറ്റ് ഉപയോഗിക്കുക.',
  yesterdayLabel: 'ഇന്നലെ',
  deltaNewLabel: 'പുതിയ',
  deltaSameLabel: '=',
  rateSavedToast: 'ഹോൾസെയിൽ നിരക്ക് പ്രസിദ്ധീകരിച്ചു.',
  rateDeletedToast: 'ഹോൾസെയിൽ നിരക്ക് നീക്കം ചെയ്തു.',
  rateValidationErr: 'ഇനത്തിന്റെ പേരും ശരിയായ വിലയും നൽകുക.',
  shopPhoneLabel: 'ഹോൾസെയിലർ WhatsApp ഫോൺ',
  shopPhonePlaceholder: 'ഓർഡറുകൾക്ക് 10 അക്ക WhatsApp നമ്പർ',
  saveShopMetaBtn: 'കോൺടാക്റ്റ് സേവ്',
  shopMetaSavedToast: 'ഹോൾസെയിലർ കോൺടാക്റ്റ് സേവ് ചെയ്തു.',

  passManagerTitle: 'അംഗീകൃത റീട്ടെയിലർ പാസ് മാനേജർ',
  passManagerSubtitle: 'ദൈനംദിന റീട്ടെയിലർമാർക്ക് 4 അക്ക PIN നൽകുകയും എപ്പോൾ വേണമെങ്കിലും റദ്ദാക്കുകയും ചെയ്യാം.',
  addRetailerHeading: 'അംഗീകൃത റീട്ടെയിലറെ ചേർക്കുക',
  retailerNameLabel: 'റീട്ടെയിലർ പേര്',
  retailerNamePlaceholder: 'ഉദാ: രമേശ് കുമാർ',
  retailerShopLabel: 'കടയുടെ പേര്',
  retailerShopPlaceholder: 'ഉദാ: ശ്രീ ലക്ഷ്മി ഫ്രഷ് മാർട്ട്',
  retailerPhoneLabel: 'രജിസ്റ്റർ ചെയ്ത മൊബൈൽ (10 അക്കം)',
  retailerPhonePlaceholder: '98XXXXXXXX',
  retailerPinLabel: '4 അക്ക ആക്സസ് PIN',
  retailerPinPlaceholder: '4 അക്കം',
  autoPinBtn: 'ഓട്ടോ PIN',
  retailerEmailLabel: 'ഐച്ഛിക അക്കൗണ്ട് ഇമെയിൽ',
  retailerEmailPlaceholder: 'retailer@email.com (ഐച്ഛികം)',
  saveRetailerBtn: 'റീട്ടെയിലർ പാസ് സേവ് ചെയ്യുക',
  retailerSavedToast: 'റീട്ടെയിലർ പാസ് സേവ് ചെയ്തു.',
  retailerValidationErr: 'പേര്, കട, 10 അക്ക ഫോൺ, 4 അക്ക PIN എന്നിവ നൽകുക.',
  verifiedRetailersListTitle: 'അംഗീകൃത റീട്ടെയിലർ പട്ടിക',
  noRetailersYet: 'ഇതുവരെ റീട്ടെയിലർമാരെ ചേർത്തിട്ടില്ല.',
  statusActive: 'സജീവം',
  statusRevoked: 'റദ്ദാക്കി',
  copyPassBtn: 'പാസ് കോപ്പി',
  shareInviteWaBtn: 'WhatsApp ക്ഷണം',
  revokeAccessBtn: 'റദ്ദാക്കുക',
  restoreAccessBtn: 'പുനഃസ്ഥാപിക്കുക',
  removeRetailerBtn: 'നീക്കുക',
  accessRevokedToast: 'റീട്ടെയിലർ ആക്സസ് ഉടൻ റദ്ദാക്കി.',
  accessRestoredToast: 'റീട്ടെയിലർ ആക്സസ് പുനഃസ്ഥാപിച്ചു.',
  inviteSharedToast: 'സുരക്ഷിത ക്ഷണം തയ്യാറാണ്.',
  invitePrivacyNote: 'WhatsApp ക്ഷണത്തിൽ ഹോൾസെയിൽ വിലകൾ ഉണ്ടാകില്ല — ആപ്പിൽ PIN അൺലോക്ക് ആവശ്യമാണ്.',

  lockCardBadge: 'അംഗീകൃത റീട്ടെയിലർമാർക്ക് മാത്രം',
  lockCardTitle: 'ഹോൾസെയിൽ റേറ്റ് ബ്രിഡ്ജ് ലോക്കാണ്',
  lockCardSubtitle: 'ലൈവ് നിരക്കുകൾ കാണാൻ ഹോൾസെയിലർ കോഡ്, ഫോൺ, 4 അക്ക PIN നൽകുക.',
  enterCodeLabel: 'ഹോൾസെയിലർ കോഡ്',
  enterCodePlaceholder: 'ഉദാ: BSW-4829',
  enterPhoneLabel: 'രജിസ്റ്റർ ചെയ്ത റീട്ടെയിലർ ഫോൺ',
  enterPhonePlaceholder: '10 അക്ക മൊബൈൽ നമ്പർ',
  enterPinLabel: '4 അക്ക ആക്സസ് PIN',
  enterPinPlaceholder: '••••',
  unlockFeedBtn: 'ലൈവ് ഹോൾസെയിൽ നിരക്കുകൾ തുറക്കുക',
  unlockWithAccountBtn: 'സൈൻ-ഇൻ അക്കൗണ്ട് ഉപയോഗിച്ച് തുറക്കുക',
  unlockCheckingLabel: 'റീട്ടെയിലർ പാസ് പരിശോധിക്കുന്നു...',
  authErrInvalidFields: 'കോഡ്, 10 അക്ക ഫോൺ, 4 അക്ക PIN എന്നിവ നൽകുക.',
  authErrNotFound: 'ഈ കോഡിനായി നിരക്ക് ബോർഡ് കണ്ടെത്തിയില്ല.',
  authErrInvalidPin: 'ഫോൺ അല്ലെങ്കിൽ 4 അക്ക PIN പൊരുത്തപ്പെടുന്നില്ല.',
  authErrRevoked: 'ഹോൾസെയിലർ നിങ്ങളുടെ ആക്സസ് റദ്ദാക്കിയിരിക്കുന്നു.',
  authErrAccountMismatch: 'ഈ അക്കൗണ്ടുമായി സജീവ റീട്ടെയിലർ പാസ് ബന്ധിപ്പിച്ചിട്ടില്ല.',

  verifiedSessionBadge: 'അംഗീകൃത റീട്ടെയിലർ പാസ്',
  lockRateBoardBtn: 'ബോർഡ് ലോക്ക് ചെയ്യുക',
  lockedToast: 'ഹോൾസെയിൽ ബോർഡ് ലോക്ക് ചെയ്തു.',
  speakRatesBtn: 'ഇന്നത്തെ ഹോൾസെയിൽ നിരക്കുകൾ കേൾക്കുക',
  stopSpeakingBtn: 'നിർത്തുക',
  refreshFeedBtn: 'റിഫ്രഷ്',
  feedRefreshedToast: 'ലൈവ് നിരക്കുകൾ പുതുക്കി.',
  noLiveRatesYet: 'ഹോൾസെയിലർ ഇന്ന് ഇതുവരെ നിരക്കുകൾ പ്രസിദ്ധീകരിച്ചിട്ടില്ല.',
  orderQtyLabel: 'ഓർഡർ അളവ്',
  morningOrderHeading: 'രാവിലത്തെ ഓർഡർ തയ്യാറാക്കുക',
  morningOrderSelectedLine: '{count} ഇനം(ങ്ങൾ) തിരഞ്ഞെടുത്തു',
  morningOrderTotalLabel: 'ഏകദേശ ഹോൾസെയിൽ തുക',
  buildOrderWaBtn: 'രാവിലത്തെ ഓർഡർ അയയ്ക്കുക (WhatsApp)',
  saveOrderDraftBtn: 'പർച്ചേസ് ഡ്രാഫ്റ്റ് സേവ് ചെയ്യുക',
  clearSelectionBtn: 'ക്ലിയർ',
  orderEmptyErr: 'ഓർഡർ തയ്യാറാക്കാൻ കുറഞ്ഞത് ഒരു ഇനത്തിന്റെ അളവ് തിരഞ്ഞെടുക്കുക.',
  orderDraftSavedToast: 'രാവിലത്തെ പർച്ചേസ് ഡ്രാഫ്റ്റ് സേവ് ചെയ്തു.',
  orderWaSentToast: 'രാവിലത്തെ ഓർഡർ WhatsApp-ൽ തുറന്നു.',
  recentDraftsHeading: 'സേവ് ചെയ്ത പർച്ചേസ് ഡ്രാഫ്റ്റുകൾ',

  waInviteHeading: 'ഭൂമിശക്തി സ്വകാര്യ ഹോൾസെയിൽ റേറ്റ് പാസ്',
  waInviteBodyLine: '{shop} നിങ്ങളുടെ ദൈനംദിന ഹോൾസെയിൽ നിരക്ക് ആക്സസ് അംഗീകരിച്ചു.',
  waInviteStepsLine: 'BhoomiShakti -> ഗല്ല -> B2B ഹോൾസെയിൽ നിരക്കുകൾ -> റീട്ടെയിലർ ബ്രിഡ്ജ് തുറന്ന് ഫോൺ + 4 അക്ക PIN നൽകുക.',
  waInviteCodeLine: 'ഹോൾസെയിലർ കോഡ്: {code}',
  waInvitePhoneLine: 'രജിസ്റ്റർ ചെയ്ത ഫോൺ: {phone}',
  waInviteNoPricesFooter: 'B2B സ്വകാര്യതയ്ക്കായി വിലകൾ സന്ദേശത്തിൽ അയക്കില്ല — ആപ്പിൽ PIN അൺലോക്ക് ആവശ്യമാണ്.',
  waOrderHeading: 'രാവിലത്തെ ഹോൾസെയിൽ പർച്ചേസ് ഓർഡർ',
  waOrderFromLine: 'റീട്ടെയിലർ: {retailer} ({shop}) · {phone}',
  waOrderCodeLine: 'ഹോൾസെയിലർ കോഡ്: {code}',
  waOrderTotalLine: 'ഏകദേശ ഹോൾസെയിൽ തുക: ₹{total}',
  speechIntroPrefix: '{shop} നൽകുന്ന ഇന്നത്തെ ഹോൾസെയിൽ നിരക്കുകൾ.',
  speechItemPhrase: '{name}, ഒരു {unit} {price} രൂപ',
  speechUpPhrase: '{diff} രൂപ കൂടി',
  speechDownPhrase: '{diff} രൂപ കുറഞ്ഞു',
  speechSamePhrase: 'ഇന്നലത്തെ അതേ നിരക്കാണ്',
  speechNoRates: 'ഇതുവരെ ഹോൾസെയിൽ നിരക്കുകൾ പ്രസിദ്ധീകരിച്ചിട്ടില്ല.',
};

const HI_IN: WholesaleBridgeStrings = {
  ...EN_IN,
  gallaTabSummary: 'आज का गल्ला',
  gallaTabB2bRates: 'B2B थोक भाव',
  roleEntryPillBtn: 'B2B भाव',

  modeWholesalerTitle: 'आज के थोक भाव प्रकाशित करें',
  modeWholesalerShort: 'थोक विक्रेता',
  modeRetailerTitle: 'लाइव थोक ब्रिज — PIN सुरक्षित',
  modeRetailerShort: 'रिटेलर ब्रिज (PIN)',
  b2bIsolationNote: 'निजी B2B ब्रिज — आम ग्राहकों की टोकरी या सार्वजनिक रसीद पर कभी नहीं दिखता।',

  wholesalerCodeLabel: 'होलसेलर कोड',
  copyCodeBtn: 'कोड कॉपी',
  copiedToast: 'क्लिपबोर्ड पर कॉपी हो गया।',
  syncStatusCloud: 'क्लाउड + लोकल सिंक',
  syncStatusLocal: 'ऑफलाइन लोकल तैयार',
  syncNowBtn: 'सिंक',
  lastUpdatedPrefix: 'अपडेट',
  neverUpdated: 'अभी अपडेट नहीं',

  unitLabels: {
    kg: 'किलो',
    crate: 'क्रेट',
    bag: 'बोरी',
    quintal: 'क्विंटल',
    L: 'लीटर',
    pcs: 'पीस',
  },

  publisherHeading: 'आज के थोक भाव प्रकाशित करें',
  publisherSubtitle: 'सुबह के थोक भाव एक बार अपडेट करें; केवल आपके PIN सत्यापित रिटेलर ही देख सकते हैं।',
  manageRetailersBtn: 'सत्यापित रिटेलर पास',
  activeRetailersBadge: '{count} सक्रिय',
  voiceUpdateTitle: 'वॉइस भाव अपडेट',
  voiceUpdateHint: 'उदा: "टमाटर 28, प्याज 32, केला 450 क्रेट" बोलकर तुरंत भाव जोड़ें या बदलें।',
  voiceListeningLabel: 'थोक भाव सुन रहा है...',
  voiceStartBtn: 'भाव बोलें',
  voiceStopBtn: 'रोकें और लागू करें',
  voiceApplyBtn: 'लागू करें',
  voicePlaceholder: 'उदा: टमाटर 28, प्याज 32, आलू 26 बोरी',
  voiceUpdatedToast: '{count} थोक भाव अपडेट किए गए।',
  voiceNoItemsToast: 'कोई आइटम-भाव नहीं मिला। "Tomato 28, Onion 32" बोलें।',
  addRateHeading: 'थोक भाव जोड़ें / अपडेट करें',
  editRateHeading: 'थोक भाव संपादित करें',
  itemNameLabel: 'आइटम का नाम',
  itemNamePlaceholder: 'उदा: टमाटर, प्याज, धनिया',
  priceLabel: 'आज का भाव (₹)',
  pricePlaceholder: 'उदा: 28',
  unitLabel: 'इकाई',
  saveRateBtn: 'भाव प्रकाशित करें',
  updateRateBtn: 'भाव अपडेट करें',
  cancelEditBtn: 'रद्द करें',
  publishedRatesHeading: 'प्रकाशित थोक भाव बोर्ड',
  noRatesYetTitle: 'अभी कोई थोक भाव प्रकाशित नहीं',
  noRatesYetSubtitle: 'ऊपर आइटम जोड़ें या वॉइस भाव अपडेट का उपयोग करें।',
  yesterdayLabel: 'कल',
  deltaNewLabel: 'नया',
  deltaSameLabel: '=',
  rateSavedToast: 'थोक भाव प्रकाशित हो गया।',
  rateDeletedToast: 'थोक भाव हटाया गया।',
  rateValidationErr: 'आइटम का नाम और सही थोक भाव दर्ज करें।',
  shopPhoneLabel: 'होलसेलर WhatsApp फोन',
  shopPhonePlaceholder: 'ऑर्डर के लिए 10 अंकों का WhatsApp नंबर',
  saveShopMetaBtn: 'संपर्क सेव करें',
  shopMetaSavedToast: 'होलसेलर संपर्क सेव हो गया।',

  passManagerTitle: 'सत्यापित रिटेलर पास मैनेजर',
  passManagerSubtitle: 'दैनिक रिटेलर खरीदारों को 4 अंकों का PIN दें और कभी भी एक्सेस बंद करें।',
  addRetailerHeading: 'स्वीकृत रिटेलर जोड़ें',
  retailerNameLabel: 'रिटेलर का नाम',
  retailerNamePlaceholder: 'उदा: रमेश कुमार',
  retailerShopLabel: 'दुकान का नाम',
  retailerShopPlaceholder: 'उदा: श्री लक्ष्मी फ्रेश मार्ट',
  retailerPhoneLabel: 'पंजीकृत मोबाइल (10 अंक)',
  retailerPhonePlaceholder: '98XXXXXXXX',
  retailerPinLabel: '4 अंकों का एक्सेस PIN',
  retailerPinPlaceholder: '4 अंक',
  autoPinBtn: 'ऑटो PIN',
  retailerEmailLabel: 'वैकल्पिक अकाउंट ईमेल',
  retailerEmailPlaceholder: 'retailer@email.com (वैकल्पिक)',
  saveRetailerBtn: 'रिटेलर पास सेव करें',
  retailerSavedToast: 'सत्यापित रिटेलर पास सेव हो गया।',
  retailerValidationErr: 'रिटेलर का नाम, दुकान, 10 अंकों का फोन और 4 अंकों का PIN दर्ज करें।',
  verifiedRetailersListTitle: 'स्वीकृत रिटेलर सूची',
  noRetailersYet: 'अभी कोई सत्यापित रिटेलर नहीं जोड़ा गया है।',
  statusActive: 'सक्रिय',
  statusRevoked: 'बंद किया गया',
  copyPassBtn: 'पास कॉपी',
  shareInviteWaBtn: 'WhatsApp निमंत्रण',
  revokeAccessBtn: 'बंद करें',
  restoreAccessBtn: 'बहाल करें',
  removeRetailerBtn: 'हटाएं',
  accessRevokedToast: 'रिटेलर एक्सेस तुरंत बंद कर दिया गया।',
  accessRestoredToast: 'रिटेलर एक्सेस बहाल कर दिया गया।',
  inviteSharedToast: 'सुरक्षित निमंत्रण शेयर करने के लिए तैयार है।',
  invitePrivacyNote: 'WhatsApp निमंत्रण में थोक भाव नहीं भेजे जाते — ऐप के अंदर PIN से खोलना अनिवार्य है।',

  lockCardBadge: 'केवल अधिकृत रिटेलर के लिए',
  lockCardTitle: 'थोक भाव ब्रिज लॉक है',
  lockCardSubtitle: 'लाइव थोक भाव देखने के लिए होलसेलर कोड, पंजीकृत फोन और 4 अंकों का PIN दर्ज करें।',
  enterCodeLabel: 'होलसेलर कोड',
  enterCodePlaceholder: 'उदा: BSW-4829',
  enterPhoneLabel: 'पंजीकृत रिटेलर फोन',
  enterPhonePlaceholder: '10 अंकों का मोबाइल नंबर',
  enterPinLabel: '4 अंकों का एक्सेस PIN',
  enterPinPlaceholder: '••••',
  unlockFeedBtn: 'लाइव थोक भाव खोलें',
  unlockWithAccountBtn: 'साइन-इन अकाउंट से खोलें',
  unlockCheckingLabel: 'रिटेलर पास सत्यापित हो रहा है...',
  authErrInvalidFields: 'होलसेलर कोड, 10 अंकों का फोन और 4 अंकों का PIN दर्ज करें।',
  authErrNotFound: 'इस होलसेलर कोड के लिए कोई भाव बोर्ड नहीं मिला।',
  authErrInvalidPin: 'फोन नंबर या 4 अंकों का PIN मेल नहीं खाया।',
  authErrRevoked: 'होलसेलर ने आपका एक्सेस बंद कर दिया है।',
  authErrAccountMismatch: 'इस साइन-इन अकाउंट से कोई सक्रिय रिटेलर पास जुड़ा नहीं है।',

  verifiedSessionBadge: 'सत्यापित रिटेलर पास',
  lockRateBoardBtn: 'रेट बोर्ड लॉक करें',
  lockedToast: 'थोक भाव बोर्ड लॉक हो गया।',
  speakRatesBtn: 'आज के थोक भाव सुनें',
  stopSpeakingBtn: 'बोलना रोकें',
  refreshFeedBtn: 'रिफ्रेश',
  feedRefreshedToast: 'लाइव थोक भाव रिफ्रेश हो गए।',
  noLiveRatesYet: 'होलसेलर ने आज अभी कोई भाव प्रकाशित नहीं किया है।',
  orderQtyLabel: 'ऑर्डर मात्रा',
  morningOrderHeading: 'सुबह का ऑर्डर बनाएं',
  morningOrderSelectedLine: '{count} आइटम चुने गए',
  morningOrderTotalLabel: 'अनुमानित थोक कुल',
  buildOrderWaBtn: 'सुबह का ऑर्डर भेजें (WhatsApp)',
  saveOrderDraftBtn: 'खरीद ड्राफ्ट सेव करें',
  clearSelectionBtn: 'साफ करें',
  orderEmptyErr: 'ऑर्डर बनाने के लिए कम से कम एक आइटम की मात्रा चुनें।',
  orderDraftSavedToast: 'सुबह का खरीद ड्राफ्ट सेव हो गया।',
  orderWaSentToast: 'सुबह का ऑर्डर WhatsApp में खुल गया।',
  recentDraftsHeading: 'सेव किए गए खरीद ड्राफ्ट',

  waInviteHeading: 'भूमि शक्ति निजी थोक भाव पास',
  waInviteBodyLine: '{shop} ने आपको दैनिक लाइव थोक भाव देखने की अनुमति दी है।',
  waInviteStepsLine: 'BhoomiShakti -> गल्ला -> B2B थोक भाव -> रिटेलर ब्रिज खोलें और अपना फोन + 4 अंकों का PIN दर्ज करें।',
  waInviteCodeLine: 'होलसेलर कोड: {code}',
  waInvitePhoneLine: 'पंजीकृत फोन: {phone}',
  waInviteNoPricesFooter: 'B2B गोपनीयता के लिए थोक भाव संदेश में नहीं भेजे जाते — ऐप में PIN अनलॉक आवश्यक है।',
  waOrderHeading: 'सुबह का थोक खरीद ऑर्डर',
  waOrderFromLine: 'रिटेलर: {retailer} ({shop}) · {phone}',
  waOrderCodeLine: 'होलसेलर कोड: {code}',
  waOrderTotalLine: 'अनुमानित थोक कुल: ₹{total}',
  speechIntroPrefix: '{shop} से आज के थोक भाव।',
  speechItemPhrase: '{name}, {price} रुपये प्रति {unit}',
  speechUpPhrase: '{diff} रुपये बढ़े हैं',
  speechDownPhrase: '{diff} रुपये घटे हैं',
  speechSamePhrase: 'कल के भाव के बराबर है',
  speechNoRates: 'अभी कोई थोक भाव प्रकाशित नहीं हुए हैं।',
};

const BRIDGE_STRINGS: Record<VaaniLang, WholesaleBridgeStrings> = {
  'en-IN': EN_IN,
  'kn-IN': KN_IN,
  'kn-en': KN_EN,
  'te-IN': TE_IN,
  'ta-IN': TA_IN,
  'ml-IN': ML_IN,
  'hi-IN': HI_IN,
};

export function getWholesaleBridgeStrings(lang: VaaniLang): WholesaleBridgeStrings {
  return BRIDGE_STRINGS[lang] || EN_IN;
}
