export type ArcanaType = 'major' | 'minor';
export type SuitType = 'wands' | 'cups' | 'swords' | 'pentacles';

export interface TarotCard {
  id: string;
  name: string;
  number: number;
  arcana: ArcanaType;
  suit?: SuitType;
  element?: string;
  keywords: string[];
  uprightMeaning: string;
  reversedMeaning: string;
  symbolism?: string;
  ankitaCommentary?: string;
  image: string;
}

export type SpreadType = 'single' | 'three' | 'elemental' | 'chakra';

export interface SpreadPosition {
  title: string;
  description: string;
}

export interface SpreadConfig {
  id: SpreadType;
  name: string;
  cardCount: number;
  description: string;
  positions: SpreadPosition[];
}

export interface DrawnCard {
  card: TarotCard;
  isReversed: boolean;
  positionTitle: string;
  positionDescription: string;
}

export const READING_MOODS = [
  'Seeking Clarity',
  'Reflective',
  'Anxious',
  'Hopeful',
  'Overwhelmed',
  'Grateful',
  'Grounded',
  'Curious',
] as const;

export type ReadingMood = (typeof READING_MOODS)[number];

export interface ReadingRequest {
  spreadType: SpreadType;
  mood?: string;
  question?: string;
  drawnCards: {
    cardId: string;
    cardName: string;
    isReversed: boolean;
    positionTitle: string;
  }[];
}

export interface ReadingResponse {
  reading: string;
  keyThemes: string[];
  ankitaBlessing: string;
}

export interface DeckEdition {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
  description: string;
  includes: string[];
  popular?: boolean;
}

export interface CartItem {
  edition: DeckEdition;
  quantity: number;
}

export type StaffRoleType = 'owner' | 'admin';

export type AuthProviderKind = 'google' | 'facebook' | 'instagram' | 'github' | 'password';

export interface User {
  id: string;
  name: string;
  email: string;
  isLoggedIn: boolean;
  emailVerified?: boolean;
  role?: StaffRoleType | 'seeker';
  memberSince?: string;
  authProvider?: AuthProviderKind;
  hasPasswordProvider?: boolean;
  username?: string;
}

export interface AppointmentService {
  id: string;
  name: string;
  durationMinutes: number;
  price: number;
  description: string;
}

export interface Appointment {
  id: string;
  serviceId: string;
  serviceName: string;
  durationMinutes: number;
  price: number;
  date: string;
  timeSlot: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  notes?: string;
  status: 'confirmed' | 'pending' | 'cancelled';
  paymentStatus?: 'paid' | 'pending' | 'failed';
  paymentAmount?: number;
  paymentMethod?: string;
  paymentReference?: string;
  nonRefundableAcknowledged?: boolean;
  paidAt?: string;
  createdAt: string;
}

export interface ShippingAddress {
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface OrderLineItem {
  editionId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  items: OrderLineItem[];
  subtotal: number;
  shipping: number;
  total: number;
  currency: 'USD';
  customerName: string;
  customerEmail: string;
  shippingAddress: ShippingAddress;
  giftNote?: string;
  status: 'confirmed' | 'processing' | 'shipped';
  paymentStatus: 'paid';
  paymentMethod: string;
  paymentReference: string;
  gatewayMode: 'stripe' | 'direct_gateway';
  paidAt: string;
  createdAt: string;
}

export interface PaymentGatewayConfig {
  stripeConfigured: boolean;
  stripeWebhookConfigured?: boolean;
  currency: string;
  freeShippingThreshold: number;
  standardShippingFee: number;
  supportedMethods: ('card' | 'upi' | 'stripe')[];
}

export interface SearchCitation {
  title: string;
  url: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: string;
  citations?: SearchCitation[];
}

export interface CardSearchResponse {
  analysis: string;
  historicalContext: string;
  symbolicMeaning: string;
  webSources?: SearchCitation[];
}

export interface DailyCardDraw {
  date: string; // YYYY-MM-DD local date
  cardId: string;
  isReversed: boolean;
  interpretation: string;
  drawnAt: string; // ISO timestamp
  mood?: string;
}

export interface ReadingHistoryCard {
  cardId: string;
  cardName: string;
  isReversed: boolean;
  positionTitle: string;
  image: string;
  arcana?: ArcanaType;
  suit?: SuitType;
  element?: string;
}

export interface ReadingHistoryEntry {
  id: string;
  timestamp: string; // ISO timestamp
  spreadType: SpreadType | 'daily';
  spreadName: string;
  mood?: string;
  question?: string;
  tags?: string[];
  drawnCards: ReadingHistoryCard[];
  readingResponse?: ReadingResponse;
  dailyInterpretation?: string;
}

export interface ReadingInsightMotif {
  motif: string;
  detail: string;
}

export interface ReadingHistoryInsights {
  journeySummary: string;
  recurringMotifs: ReadingInsightMotif[];
  emotionalArc: string;
  nextChapterGuidance: string;
  analyzedCount: number;
  dateRangeLabel: string;
  topCards: { name: string; count: number }[];
  dominantElement: string;
  topMood: string | null;
  uprightPercentage: number;
  generatedAt: string;
}

export type UiThemeMode = 'stone' | 'celestial';

export interface CardBackTheme {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  image: string;
}

export interface PrivilegedCardLore {
  cardId: string;
  cardName: string;
  completeInfo: string;
  symbolism: string;
  ankitaCommentary: string;
  resembles: string;
  astrologicalCorrespondence: string;
  cardBackCipher: string;
  customVisualUrl?: string;
  customVisualPrompt?: string;
  customVisualStyle?: string;
  isCustomEntry?: boolean;
}

export interface ReadingPattern {
  id: string;
  title: string;
  category: string;
  spreadFocus: string;
  patternMechanism: string;
  cardSignals: string;
  resemblanceGuidance: string;
}

export interface StaffGrant {
  id: string;
  email: string;
  displayName: string;
  role: StaffRoleType;
  active: boolean;
}

export interface JournalPromptSuggestion {
  id: string;
  focusLabel: string;
  title: string;
  question: string;
  emotionalCue: string;
  cardId?: string;
  cardName?: string;
  isReversed?: boolean;
  source?: 'curated' | 'ai';
}

export interface JournalEntry {
  id: string;
  dateKey: string;
  promptId?: string;
  promptTitle: string;
  promptQuestion: string;
  responseText: string;
  emotion?: string;
  cardIds: string[];
  cardNames: string[];
  updatedAt: string;
}
