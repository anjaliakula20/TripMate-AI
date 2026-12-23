export type AgentId =
  | 'parser'
  | 'flights'
  | 'hotels'
  | 'itinerary'
  | 'budget'
  | 'advisor';

export type AgentStatus = 'idle' | 'running' | 'completed' | 'error';

export type WorkspaceTab = 'planner' | 'workflow' | 'curriculum' | 'validation';

export interface TravelRequest {
  naturalPrompt: string;
  origin?: string;
  destination?: string;
  startDate?: string;
  endDate?: string;
  days?: number;
  travelers?: number;
  budgetUsd?: number;
  travelStyle?: 'relaxed' | 'balanced' | 'packed' | 'luxury' | 'budget';
  interests?: string[];
}

export interface ParsedTripProfile {
  origin: string;
  destination: string;
  country: string;
  startDate: string;
  endDate: string;
  days: number;
  travelers: number;
  budgetUsd: number;
  travelStyle: string;
  interests: string[];
  summary: string;
  assumptions: string[];
}

export interface FlightOption {
  id: string;
  airline: string;
  flightNumber: string;
  departureAirport: string;
  arrivalAirport: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  stops: string;
  cabin: string;
  pricePerTravelerUsd: number;
  totalPriceUsd: number;
  notes: string;
  sourceUrl?: string;
}

export interface HotelOption {
  id: string;
  name: string;
  neighborhood: string;
  tier: string;
  rating: number;
  nightlyRateUsd: number;
  totalStayUsd: number;
  highlights: string[];
  rationale: string;
  sourceUrl?: string;
}

export interface ItineraryActivity {
  time: string;
  title: string;
  neighborhood: string;
  category: 'sightseeing' | 'dining' | 'transit' | 'culture' | 'leisure';
  duration: string;
  estimatedCostUsd: number;
  description: string;
  tip?: string;
}

export interface ItineraryDay {
  dayNumber: number;
  dateLabel: string;
  theme: string;
  summary: string;
  dailyBudgetUsd: number;
  activities: ItineraryActivity[];
}

export interface ExpenseLineItem {
  category: 'Flights' | 'Accommodation' | 'Dining' | 'Activities' | 'Local Transit' | 'Contingency';
  amountUsd: number;
  sharePercent: number;
  notes: string;
}

export interface BudgetBreakdown {
  totalEstimatedUsd: number;
  userBudgetUsd: number;
  varianceUsd: number;
  perTravelerUsd: number;
  perDayUsd: number;
  withinBudget: boolean;
  lineItems: ExpenseLineItem[];
  savingsSuggestions: string[];
}

export interface FinalRecommendation {
  executiveSummary: string;
  recommendedFlightId: string;
  recommendedHotelId: string;
  bestFor: string;
  practicalTips: string[];
  packingReminders: string[];
  etiquetteAndSafety: string[];
  aiEthicsNote: string;
}

export interface GroundedSource {
  title: string;
  url: string;
  agentId: AgentId;
}

export interface AgentNodeState {
  id: AgentId;
  name: string;
  role: string;
  curriculumStack: string;
  status: AgentStatus;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  summary?: string;
  error?: string;
}

export interface TravelPlan {
  profile: ParsedTripProfile;
  flights: FlightOption[];
  hotels: HotelOption[];
  itinerary: ItineraryDay[];
  budget: BudgetBreakdown;
  recommendation: FinalRecommendation;
  sources: GroundedSource[];
}

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  checkpointId?: string;
}

export interface CheckpointSnapshot {
  checkpointId: string;
  stepNumber: number;
  nodeName: string;
  timestamp: string;
  note: string;
  profileSummary?: string;
  flightCount?: number;
  hotelCount?: number;
  dayCount?: number;
  estimatedTotalUsd?: number;
}

export interface TravelThread {
  threadId: string;
  title: string;
  destination?: string;
  createdAt: string;
  updatedAt: string;
  request: TravelRequest;
  plan?: TravelPlan;
  agents: AgentNodeState[];
  messages: ConversationMessage[];
  checkpoints: CheckpointSnapshot[];
  status: 'draft' | 'running' | 'completed' | 'error';
  errorMessage?: string;
}

export interface ValidationCheckResult {
  id: string;
  category: 'validation' | 'api' | 'checkpoint' | 'workflow' | 'error-handling';
  name: string;
  description: string;
  status: 'passed' | 'failed';
  durationMs: number;
  details: string;
}
