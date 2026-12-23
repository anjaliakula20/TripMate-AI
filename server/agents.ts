import { z } from 'zod';
import {
  generateGroundedResearch,
  generateStructuredJson,
  type CitationLink,
} from './gemini.ts';
import type {
  AgentId,
  AgentNodeState,
  BudgetBreakdown,
  FinalRecommendation,
  FlightOption,
  GroundedSource,
  HotelOption,
  ItineraryDay,
  ParsedTripProfile,
  TravelPlan,
  TravelRequest,
} from '../src/types/travel.ts';

export const TravelRequestSchema = z
  .object({
    naturalPrompt: z
      .string()
      .trim()
      .min(10, 'Please enter at least 10 characters describing your trip.')
      .max(2000, 'Travel request must be under 2,000 characters.'),
    origin: z.string().trim().max(80).optional(),
    destination: z.string().trim().max(80).optional(),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be formatted as YYYY-MM-DD.')
      .optional()
      .or(z.literal('')),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be formatted as YYYY-MM-DD.')
      .optional()
      .or(z.literal('')),
    days: z.number().int().min(1).max(21).optional(),
    travelers: z.number().int().min(1).max(12).optional(),
    budgetUsd: z.number().min(200).max(250000).optional(),
    travelStyle: z.enum(['relaxed', 'balanced', 'packed', 'luxury', 'budget']).optional(),
    interests: z.array(z.string().trim().max(40)).max(10).optional(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return data.endDate >= data.startDate;
      }
      return true;
    },
    { message: 'Return date must be on or after the departure date.', path: ['endDate'] }
  );

export const RefinementRequestSchema = z.object({
  instruction: z
    .string()
    .trim()
    .min(5, 'Please describe how you want to refine the trip.')
    .max(1200, 'Refinement note must be under 1,200 characters.'),
});

export function createInitialAgents(): AgentNodeState[] {
  return [
    {
      id: 'parser',
      name: 'Request Parser',
      role: 'Extracts structured dates, budget, travelers, and constraints from natural language.',
      curriculumStack: 'FastAPI · Pydantic · NLP',
      status: 'idle',
    },
    {
      id: 'flights',
      name: 'Flight Research',
      role: 'Searches realistic flight corridors, carriers, durations, and estimated fares.',
      curriculumStack: 'AviationStack · Search Grounding',
      status: 'idle',
    },
    {
      id: 'hotels',
      name: 'Hotel Research',
      role: 'Evaluates neighborhoods and accommodation tiers matching trip style and budget.',
      curriculumStack: 'Tavily · Search Grounding',
      status: 'idle',
    },
    {
      id: 'itinerary',
      name: 'Itinerary Planner',
      role: 'Sequences realistic day-by-day activities with transit pacing and dining ideas.',
      curriculumStack: 'LangGraph · Prompt Engineering',
      status: 'idle',
    },
    {
      id: 'budget',
      name: 'Budget Estimator',
      role: 'Balances flights, stays, dining, activities, transit, and contingency reserves.',
      curriculumStack: 'LangChain · Expense Modeling',
      status: 'idle',
    },
    {
      id: 'advisor',
      name: 'Final Advisor',
      role: 'Synthesizes recommended picks, practical tips, etiquette, and transparency notes.',
      curriculumStack: 'Synthesis · AI Ethics & Governance',
      status: 'idle',
    },
  ];
}

export async function runParserAgent(
  request: TravelRequest,
  refinementContext?: string
): Promise<ParsedTripProfile> {
  const hints = JSON.stringify({
    origin: request.origin || undefined,
    destination: request.destination || undefined,
    startDate: request.startDate || undefined,
    endDate: request.endDate || undefined,
    days: request.days || undefined,
    travelers: request.travelers || undefined,
    budgetUsd: request.budgetUsd || undefined,
    travelStyle: request.travelStyle || undefined,
    interests: request.interests?.length ? request.interests : undefined,
  });

  const today = new Date().toISOString().slice(0, 10);

  return generateStructuredJson<ParsedTripProfile>({
    systemInstruction: `You are the Request Parser Agent in TripMate AI.
Parse the user's natural-language travel request (and optional structured hints) into a normalized JSON trip profile.
Today's date is ${today}. If no dates are provided, choose sensible upcoming dates ~6 weeks from today matching the requested trip length (default 5 days, capped at 10 days for readable itineraries).
If origin is omitted, default to a major hub such as New York (JFK) or San Francisco (SFO) and note that assumption clearly.
If budget is omitted, estimate a realistic total budget in USD and record it in assumptions.
Return valid JSON strictly matching the schema.`,
    input: refinementContext
      ? `Original request: ${request.naturalPrompt}\nStructured hints: ${hints}\nFollow-up refinement: ${refinementContext}`
      : `Travel request: ${request.naturalPrompt}\nStructured hints: ${hints}`,
    schema: {
      type: 'object',
      properties: {
        origin: { type: 'string' },
        destination: { type: 'string' },
        country: { type: 'string' },
        startDate: { type: 'string', description: 'YYYY-MM-DD' },
        endDate: { type: 'string', description: 'YYYY-MM-DD' },
        days: { type: 'integer' },
        travelers: { type: 'integer' },
        budgetUsd: { type: 'number' },
        travelStyle: { type: 'string' },
        interests: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' },
        assumptions: { type: 'array', items: { type: 'string' } },
      },
      required: [
        'origin',
        'destination',
        'country',
        'startDate',
        'endDate',
        'days',
        'travelers',
        'budgetUsd',
        'travelStyle',
        'interests',
        'summary',
        'assumptions',
      ],
    },
  });
}

async function safeGroundedResearch(
  systemInstruction: string,
  input: string
): Promise<{ text: string; citations: CitationLink[] }> {
  try {
    return await generateGroundedResearch({ systemInstruction, input });
  } catch (err) {
    console.warn('Search grounding unavailable, continuing without external citations:', err);
    return { text: '', citations: [] };
  }
}

export async function runFlightsAgent(
  profile: ParsedTripProfile
): Promise<{ flights: FlightOption[]; sources: GroundedSource[] }> {
  const research = await safeGroundedResearch(
    'You are a Flight Research specialist. Use Google Search to identify real airlines, primary airport IATA codes, realistic flight durations, and typical round-trip economy/business fare ranges for this route. Keep your notes concise and factual.',
    `Find real airlines, airports, flight durations, and typical round-trip fares from ${profile.origin} to ${profile.destination}, ${profile.country} for ${profile.travelers} traveler(s) around ${profile.startDate} to ${profile.endDate} (total trip budget $${profile.budgetUsd} USD, style: ${profile.travelStyle}).`
  );

  const structured = await generateStructuredJson<{ flights: FlightOption[] }>({
    systemInstruction: `You are the Flight Research Agent in TripMate AI.
Generate exactly 3 distinct, realistic round-trip flight options (e.g., Best Value, Fastest Direct, Comfort / Flexible) using real airlines and IATA airport codes serving this route.
Compute totalPriceUsd = pricePerTravelerUsd * ${profile.travelers}.
Keep IDs short and stable: "flt_1", "flt_2", "flt_3".
Clearly note in "notes" that prices are estimated planning benchmarks and should be verified before booking.`,
    input: `Trip Profile:\n${JSON.stringify(profile)}\n\nLive Web Research Notes:\n${research.text || 'No live web snippets available; use realistic route knowledge.'}`,
    schema: {
      type: 'object',
      properties: {
        flights: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              airline: { type: 'string' },
              flightNumber: { type: 'string' },
              departureAirport: { type: 'string' },
              arrivalAirport: { type: 'string' },
              departureTime: { type: 'string' },
              arrivalTime: { type: 'string' },
              duration: { type: 'string' },
              stops: { type: 'string' },
              cabin: { type: 'string' },
              pricePerTravelerUsd: { type: 'number' },
              totalPriceUsd: { type: 'number' },
              notes: { type: 'string' },
            },
            required: [
              'id',
              'airline',
              'flightNumber',
              'departureAirport',
              'arrivalAirport',
              'departureTime',
              'arrivalTime',
              'duration',
              'stops',
              'cabin',
              'pricePerTravelerUsd',
              'totalPriceUsd',
              'notes',
            ],
          },
        },
      },
      required: ['flights'],
    },
  });

  const sources: GroundedSource[] = research.citations.map((c) => ({
    title: c.title,
    url: c.url,
    agentId: 'flights',
  }));

  const flights = structured.flights.slice(0, 3).map((flight, idx) => ({
    ...flight,
    id: flight.id || `flt_${idx + 1}`,
    sourceUrl: sources[idx]?.url ?? sources[0]?.url,
  }));

  return { flights, sources };
}

export async function runHotelsAgent(
  profile: ParsedTripProfile
): Promise<{ hotels: HotelOption[]; sources: GroundedSource[] }> {
  const nights = Math.max(1, profile.days - 1);
  const research = await safeGroundedResearch(
    'You are an Accommodation Research specialist. Use Google Search to identify well-regarded, real hotels or boutique stays in ideal neighborhoods for this destination along with realistic nightly rate estimates in USD. Keep notes concise.',
    `Find 3 real hotel or boutique stay recommendations in ${profile.destination}, ${profile.country} suited for a ${profile.travelStyle} trip (${profile.travelers} travelers, ${nights} nights, total trip budget $${profile.budgetUsd} USD, interests: ${profile.interests.join(', ')}).`
  );

  const structured = await generateStructuredJson<{ hotels: HotelOption[] }>({
    systemInstruction: `You are the Hotel Research Agent in TripMate AI.
Generate exactly 3 distinct, well-matched hotel options (e.g., Value Boutique, Balanced Core Pick, Elevated Stay) using real properties and accurate neighborhoods in ${profile.destination}.
Calculate totalStayUsd = nightlyRateUsd * ${nights} (assuming 1 room per 2 travelers).
Use IDs "htl_1", "htl_2", "htl_3". Keep nightly rates realistic for the total trip budget.`,
    input: `Trip Profile:\n${JSON.stringify(profile)}\nNights: ${nights}\n\nLive Web Research Notes:\n${research.text || 'No live web snippets available; use realistic destination knowledge.'}`,
    schema: {
      type: 'object',
      properties: {
        hotels: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              neighborhood: { type: 'string' },
              tier: { type: 'string' },
              rating: { type: 'number' },
              nightlyRateUsd: { type: 'number' },
              totalStayUsd: { type: 'number' },
              highlights: { type: 'array', items: { type: 'string' } },
              rationale: { type: 'string' },
            },
            required: [
              'id',
              'name',
              'neighborhood',
              'tier',
              'rating',
              'nightlyRateUsd',
              'totalStayUsd',
              'highlights',
              'rationale',
            ],
          },
        },
      },
      required: ['hotels'],
    },
  });

  const sources: GroundedSource[] = research.citations.map((c) => ({
    title: c.title,
    url: c.url,
    agentId: 'hotels',
  }));

  const hotels = structured.hotels.slice(0, 3).map((hotel, idx) => ({
    ...hotel,
    id: hotel.id || `htl_${idx + 1}`,
    sourceUrl: sources[idx]?.url ?? sources[0]?.url,
  }));

  return { hotels, sources };
}

export async function runItineraryAgent(
  profile: ParsedTripProfile,
  flights: FlightOption[],
  hotels: HotelOption[],
  refinementContext?: string
): Promise<ItineraryDay[]> {
  const daysToPlan = Math.min(Math.max(1, profile.days), 10);

  const result = await generateStructuredJson<{ itinerary: ItineraryDay[] }>({
    systemInstruction: `You are the Itinerary Planner Agent in TripMate AI.
Build a geographically sensible, realistic day-by-day itinerary with exactly ${daysToPlan} day(s).
Respect neighborhood clustering (no exhausting cross-city zigzags), pace matched to "${profile.travelStyle}", and realistic opening hours.
Each day should contain 3 to 5 crisp, memorable activities spanning sightseeing, dining, culture, transit, or leisure.
Include accurate estimatedCostUsd per activity for the entire group (${profile.travelers} travelers).`,
    input: `Profile: ${JSON.stringify(profile)}\nFlight summary: ${JSON.stringify(
      flights.map((f) => ({ id: f.id, airline: f.airline, arrival: f.arrivalTime, total: f.totalPriceUsd }))
    )}\nHotel summary: ${JSON.stringify(
      hotels.map((h) => ({ id: h.id, name: h.name, neighborhood: h.neighborhood, total: h.totalStayUsd }))
    )}${refinementContext ? `\nSpecial user refinement to honor: ${refinementContext}` : ''}`,
    schema: {
      type: 'object',
      properties: {
        itinerary: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              dayNumber: { type: 'integer' },
              dateLabel: { type: 'string' },
              theme: { type: 'string' },
              summary: { type: 'string' },
              dailyBudgetUsd: { type: 'number' },
              activities: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    time: { type: 'string' },
                    title: { type: 'string' },
                    neighborhood: { type: 'string' },
                    category: {
                      type: 'string',
                      enum: ['sightseeing', 'dining', 'transit', 'culture', 'leisure'],
                    },
                    duration: { type: 'string' },
                    estimatedCostUsd: { type: 'number' },
                    description: { type: 'string' },
                    tip: { type: 'string' },
                  },
                  required: [
                    'time',
                    'title',
                    'neighborhood',
                    'category',
                    'duration',
                    'estimatedCostUsd',
                    'description',
                  ],
                },
              },
            },
            required: ['dayNumber', 'dateLabel', 'theme', 'summary', 'dailyBudgetUsd', 'activities'],
          },
        },
      },
      required: ['itinerary'],
    },
  });

  return result.itinerary;
}

export async function runBudgetAgent(
  profile: ParsedTripProfile,
  flights: FlightOption[],
  hotels: HotelOption[],
  itinerary: ItineraryDay[]
): Promise<BudgetBreakdown> {
  const result = await generateStructuredJson<BudgetBreakdown>({
    systemInstruction: `You are the Budget Estimator Agent in TripMate AI.
Calculate a transparent, mathematically consistent total trip expense breakdown in USD for ${profile.travelers} traveler(s) over ${profile.days} day(s).
Base Flights and Accommodation on the best-value balanced option from the provided arrays.
Ensure lineItems sums cleanly to totalEstimatedUsd, sharePercent values sum close to 100, varianceUsd = userBudgetUsd - totalEstimatedUsd, perTravelerUsd = totalEstimatedUsd / ${profile.travelers}, perDayUsd = totalEstimatedUsd / ${profile.days}, and withinBudget = totalEstimatedUsd <= userBudgetUsd.
Provide 3 concrete, actionable savingsSuggestions.`,
    input: `User Budget: $${profile.budgetUsd} USD\nFlights: ${JSON.stringify(
      flights.map((f) => ({ id: f.id, airline: f.airline, totalPriceUsd: f.totalPriceUsd }))
    )}\nHotels: ${JSON.stringify(
      hotels.map((h) => ({ id: h.id, name: h.name, totalStayUsd: h.totalStayUsd }))
    )}\nItinerary daily budgets: ${JSON.stringify(
      itinerary.map((d) => ({ day: d.dayNumber, dailyBudgetUsd: d.dailyBudgetUsd }))
    )}`,
    schema: {
      type: 'object',
      properties: {
        totalEstimatedUsd: { type: 'number' },
        userBudgetUsd: { type: 'number' },
        varianceUsd: { type: 'number' },
        perTravelerUsd: { type: 'number' },
        perDayUsd: { type: 'number' },
        withinBudget: { type: 'boolean' },
        lineItems: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              category: {
                type: 'string',
                enum: [
                  'Flights',
                  'Accommodation',
                  'Dining',
                  'Activities',
                  'Local Transit',
                  'Contingency',
                ],
              },
              amountUsd: { type: 'number' },
              sharePercent: { type: 'number' },
              notes: { type: 'string' },
            },
            required: ['category', 'amountUsd', 'sharePercent', 'notes'],
          },
        },
        savingsSuggestions: { type: 'array', items: { type: 'string' } },
      },
      required: [
        'totalEstimatedUsd',
        'userBudgetUsd',
        'varianceUsd',
        'perTravelerUsd',
        'perDayUsd',
        'withinBudget',
        'lineItems',
        'savingsSuggestions',
      ],
    },
  });

  // Normalize arithmetic server-side for guaranteed numeric consistency
  const lineTotal = result.lineItems.reduce((sum, item) => sum + (Number(item.amountUsd) || 0), 0);
  const totalEstimatedUsd = Math.round(lineTotal > 0 ? lineTotal : result.totalEstimatedUsd);
  const userBudgetUsd = Math.round(profile.budgetUsd);
  const varianceUsd = userBudgetUsd - totalEstimatedUsd;
  const lineItems = result.lineItems.map((item) => ({
    ...item,
    amountUsd: Math.round(item.amountUsd),
    sharePercent: totalEstimatedUsd > 0 ? Math.round((item.amountUsd / totalEstimatedUsd) * 100) : 0,
  }));

  return {
    totalEstimatedUsd,
    userBudgetUsd,
    varianceUsd,
    perTravelerUsd: Math.round(totalEstimatedUsd / Math.max(1, profile.travelers)),
    perDayUsd: Math.round(totalEstimatedUsd / Math.max(1, profile.days)),
    withinBudget: totalEstimatedUsd <= userBudgetUsd,
    lineItems,
    savingsSuggestions: result.savingsSuggestions,
  };
}

export async function runAdvisorAgent(
  profile: ParsedTripProfile,
  flights: FlightOption[],
  hotels: HotelOption[],
  budget: BudgetBreakdown,
  refinementContext?: string
): Promise<FinalRecommendation> {
  const flightIds = flights.map((f) => f.id);
  const hotelIds = hotels.map((h) => h.id);

  const rec = await generateStructuredJson<FinalRecommendation>({
    systemInstruction: `You are the Final Travel Advisor Agent in TripMate AI.
Select exactly one recommendedFlightId from ${JSON.stringify(flightIds)} and one recommendedHotelId from ${JSON.stringify(hotelIds)}.
Write a concise, practical, human-sounding executiveSummary explaining why this combination fits the traveler's budget and interests.
Provide practicalTips, packingReminders, etiquetteAndSafety, and an explicit aiEthicsNote explaining that fares, schedules, and venue hours are AI-estimated planning guidance and must be verified with providers before booking.`,
    input: `Profile: ${JSON.stringify(profile)}\nBudget: ${JSON.stringify({
      total: budget.totalEstimatedUsd,
      target: budget.userBudgetUsd,
      withinBudget: budget.withinBudget,
    })}\nFlights: ${JSON.stringify(flights)}\nHotels: ${JSON.stringify(hotels)}${
      refinementContext ? `\nRefinement addressed: ${refinementContext}` : ''
    }`,
    schema: {
      type: 'object',
      properties: {
        executiveSummary: { type: 'string' },
        recommendedFlightId: { type: 'string' },
        recommendedHotelId: { type: 'string' },
        bestFor: { type: 'string' },
        practicalTips: { type: 'array', items: { type: 'string' } },
        packingReminders: { type: 'array', items: { type: 'string' } },
        etiquetteAndSafety: { type: 'array', items: { type: 'string' } },
        aiEthicsNote: { type: 'string' },
      },
      required: [
        'executiveSummary',
        'recommendedFlightId',
        'recommendedHotelId',
        'bestFor',
        'practicalTips',
        'packingReminders',
        'etiquetteAndSafety',
        'aiEthicsNote',
      ],
    },
  });

  return {
    ...rec,
    recommendedFlightId: flightIds.includes(rec.recommendedFlightId)
      ? rec.recommendedFlightId
      : flightIds[0] || 'flt_1',
    recommendedHotelId: hotelIds.includes(rec.recommendedHotelId)
      ? rec.recommendedHotelId
      : hotelIds[0] || 'htl_1',
  };
}

export interface PipelineCallbacks {
  onAgentStart: (agentId: AgentId) => void;
  onAgentComplete: (agentId: AgentId, summary: string, durationMs: number) => void;
  onAgentError: (agentId: AgentId, error: string) => void;
  onCheckpoint: (nodeName: string, note: string, meta?: Record<string, unknown>) => void;
}

export async function executeTravelPipeline(
  request: TravelRequest,
  callbacks: PipelineCallbacks,
  refinementContext?: string
): Promise<TravelPlan> {
  // Node 1: Request Parser
  const tParser = Date.now();
  callbacks.onAgentStart('parser');
  const profile = await runParserAgent(request, refinementContext);
  callbacks.onAgentComplete(
    'parser',
    `${profile.destination} · ${profile.days} days · ${profile.travelers} traveler(s) · $${profile.budgetUsd.toLocaleString()} target`,
    Date.now() - tParser
  );
  callbacks.onCheckpoint('parser', 'Normalized natural-language prompt into typed trip profile.', {
    profileSummary: profile.summary,
  });

  // Nodes 2 & 3 (Parallel fan-out): Flight Research + Hotel Research
  const tFlights = Date.now();
  const tHotels = Date.now();
  callbacks.onAgentStart('flights');
  callbacks.onAgentStart('hotels');

  const [flightResult, hotelResult] = await Promise.all([
    runFlightsAgent(profile).then((res) => {
      callbacks.onAgentComplete(
        'flights',
        `${res.flights.length} options retrieved · from $${Math.min(
          ...res.flights.map((f) => f.totalPriceUsd)
        ).toLocaleString()} total`,
        Date.now() - tFlights
      );
      return res;
    }),
    runHotelsAgent(profile).then((res) => {
      callbacks.onAgentComplete(
        'hotels',
        `${res.hotels.length} properties evaluated · from $${Math.min(
          ...res.hotels.map((h) => h.nightlyRateUsd)
        ).toLocaleString()}/night`,
        Date.now() - tHotels
      );
      return res;
    }),
  ]);

  callbacks.onCheckpoint(
    'research_fan_in',
    `Merged ${flightResult.flights.length} flight options and ${hotelResult.hotels.length} hotels into shared state.`,
    {
      flightCount: flightResult.flights.length,
      hotelCount: hotelResult.hotels.length,
    }
  );

  // Node 4: Itinerary Planner
  const tItinerary = Date.now();
  callbacks.onAgentStart('itinerary');
  const itinerary = await runItineraryAgent(
    profile,
    flightResult.flights,
    hotelResult.hotels,
    refinementContext
  );
  const activityCount = itinerary.reduce((sum, day) => sum + day.activities.length, 0);
  callbacks.onAgentComplete(
    'itinerary',
    `${itinerary.length} days sequenced · ${activityCount} activities planned`,
    Date.now() - tItinerary
  );
  callbacks.onCheckpoint('itinerary', 'Sequenced day-by-day activities and neighborhood clusters.', {
    dayCount: itinerary.length,
  });

  // Node 5: Budget Estimator
  const tBudget = Date.now();
  callbacks.onAgentStart('budget');
  const budget = await runBudgetAgent(profile, flightResult.flights, hotelResult.hotels, itinerary);
  callbacks.onAgentComplete(
    'budget',
    `Estimated $${budget.totalEstimatedUsd.toLocaleString()} (${
      budget.withinBudget ? 'within' : 'over'
    } $${budget.userBudgetUsd.toLocaleString()} target)`,
    Date.now() - tBudget
  );
  callbacks.onCheckpoint('budget', 'Completed expense breakdown and savings recommendations.', {
    estimatedTotalUsd: budget.totalEstimatedUsd,
  });

  // Node 6: Final Advisor
  const tAdvisor = Date.now();
  callbacks.onAgentStart('advisor');
  const recommendation = await runAdvisorAgent(
    profile,
    flightResult.flights,
    hotelResult.hotels,
    budget,
    refinementContext
  );
  callbacks.onAgentComplete(
    'advisor',
    'Prepared final picks, travel tips, and verification notes.',
    Date.now() - tAdvisor
  );
  callbacks.onCheckpoint('advisor', 'Finalized multi-agent travel plan and saved checkpoint.', {
    estimatedTotalUsd: budget.totalEstimatedUsd,
  });

  const combinedSources = [...flightResult.sources, ...hotelResult.sources];
  const uniqueSources: GroundedSource[] = [];
  const seenUrls = new Set<string>();
  for (const src of combinedSources) {
    if (!seenUrls.has(src.url)) {
      seenUrls.add(src.url);
      uniqueSources.push(src);
    }
  }

  return {
    profile,
    flights: flightResult.flights,
    hotels: hotelResult.hotels,
    itinerary,
    budget,
    recommendation,
    sources: uniqueSources.slice(0, 10),
  };
}
