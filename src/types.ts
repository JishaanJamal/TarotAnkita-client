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
  symbolism: string;
  ankitaCommentary: string;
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

export interface ReadingRequest {
  spreadType: SpreadType;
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

export interface User {
  id: string;
  name: string;
  email: string;
  isLoggedIn: boolean;
  memberSince?: string;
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
  createdAt: string;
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
  question?: string;
  drawnCards: ReadingHistoryCard[];
  readingResponse?: ReadingResponse;
  dailyInterpretation?: string;
}

