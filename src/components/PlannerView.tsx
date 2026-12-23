import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Loader2,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import { INSPIRATION_PRESETS } from '../data/curriculum';
import type {
  AgentNodeState,
  TravelRequest,
  TravelThread,
} from '../types/travel';
import { formatCurrency, formatDurationMs } from '../utils/exportPlan';

type PlanSubTab = 'overview' | 'flights' | 'hotels' | 'itinerary' | 'budget' | 'sources';

interface PlannerViewProps {
  thread: TravelThread | null;
  isStreaming: boolean;
  error: string | null;
  onStartPlan: (request: TravelRequest) => void;
  onRefinePlan: (threadId: string, instruction: string) => void;
  onOpenWorkflow: () => void;
}

const PLAN_TABS: Array<{ id: PlanSubTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'flights', label: 'Flights' },
  { id: 'hotels', label: 'Hotels' },
  { id: 'itinerary', label: 'Itinerary' },
  { id: 'budget', label: 'Budget' },
  { id: 'sources', label: 'Sources' },
];

const QUICK_REFINEMENTS = [
  'Reduce total budget by 20%',
  'Switch to a slower, more relaxed pace',
  'Prioritize local food markets and dining',
  'Add a scenic day trip outside the city',
];

function PresetImage({ src, alt, title }: { src: string; alt: string; title: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-slate-200 via-slate-100 to-blue-50 flex items-end p-4">
        <span className="text-sm font-medium text-slate-700">{title}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
    />
  );
}

function AgentStepRow({ agent, index }: { agent: AgentNodeState; index: number }) {
  return (
    <div className="py-3.5 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div className="flex items-start gap-3 min-w-0">
        <span className="font-mono text-xs text-slate-400 tabular-nums mt-0.5 shrink-0">
          {String(index + 1).padStart(2, '0')}
        </span>
        <div className="min-w-0">
          <div className="text-sm font-medium text-slate-900">{agent.name}</div>
          <div className="text-xs text-slate-600 mt-0.5">
            {agent.error || agent.summary || agent.role}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-3 sm:shrink-0 pl-7 sm:pl-0">
        {agent.durationMs !== undefined && (
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {formatDurationMs(agent.durationMs)}
          </span>
        )}
        {agent.status === 'completed' ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            Done
          </span>
        ) : agent.status === 'running' ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 whitespace-nowrap">
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            Working
          </span>
        ) : agent.status === 'error' ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
            <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
            Error
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 whitespace-nowrap">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            Queued
          </span>
        )}
      </div>
    </div>
  );
}

export function PlannerView({
  thread,
  isStreaming,
  error,
  onStartPlan,
  onRefinePlan,
  onOpenWorkflow,
}: PlannerViewProps) {
  const [prompt, setPrompt] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [days, setDays] = useState('');
  const [travelers, setTravelers] = useState('2');
  const [budgetUsd, setBudgetUsd] = useState('');
  const [travelStyle, setTravelStyle] = useState<TravelRequest['travelStyle']>('balanced');

  const [subTab, setSubTab] = useState<PlanSubTab>('overview');
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [refineInput, setRefineInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [heroFailed, setHeroFailed] = useState(false);

  const handleSubmitNew = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmed = prompt.trim();
    if (trimmed.length < 10) {
      setFormError('Describe your trip in at least 10 characters so the agents can plan accurately.');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setFormError('Return date must be on or after the departure date.');
      return;
    }

    const request: TravelRequest = {
      naturalPrompt: trimmed,
      origin: origin.trim() || undefined,
      destination: destination.trim() || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      days: days ? Number(days) : undefined,
      travelers: travelers ? Number(travelers) : undefined,
      budgetUsd: budgetUsd ? Number(budgetUsd) : undefined,
      travelStyle,
    };

    setSelectedDayIdx(0);
    setSubTab('overview');
    onStartPlan(request);
  };

  const handleSelectPreset = (preset: (typeof INSPIRATION_PRESETS)[number]) => {
    setPrompt(preset.prompt);
    setOrigin(preset.origin);
    setDestination(preset.destination);
    setDays(String(preset.days));
    setTravelers(String(preset.travelers));
    setBudgetUsd(String(preset.budgetUsd));
    setTravelStyle(preset.travelStyle);
    setShowOptions(true);
    setFormError(null);
  };

  const handleRefineSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!thread) return;
    const trimmed = refineInput.trim();
    if (trimmed.length < 5) return;
    setRefineInput('');
    onRefinePlan(thread.threadId, trimmed);
  };

  // State 1: Empty / Composer View
  if (!thread) {
    return (
      <div className="max-w-6xl mx-auto px-6 lg:px-10 py-8 space-y-10">
        {/* Editorial Hero Banner */}
        <section className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900 min-h-[260px] flex items-end">
          {!heroFailed && (
            <img
              src="/src/assets/images/hero_kyoto_editorial_1798018526514.jpg"
              alt="Lantern-lined historic street in Kyoto leading toward a pagoda at golden hour"
              referrerPolicy="no-referrer"
              onError={() => setHeroFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-slate-950/15" />
          <div className="relative z-10 p-6 sm:p-10 max-w-2xl space-y-2.5">
            <p className="text-xs font-medium text-slate-200">
              Six-Agent Orchestration · Flights · Hotels · Itineraries · Budget
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white leading-tight">
              Plan your next journey in one conversation
            </h1>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl">
              Describe your destination, pace, and budget in plain language. Specialized agents
              coordinate routes, neighborhoods, daily schedules, and itemized cost estimates.
            </p>
          </div>
        </section>

        {/* Natural-Language Composer */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <form onSubmit={handleSubmitNew} className="space-y-4">
            <label htmlFor="trip-prompt" className="block text-sm font-semibold text-slate-900">
              Describe your trip
            </label>
            <textarea
              id="trip-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              placeholder="Example: Plan a 5-day balanced cultural trip to Kyoto for 2 travelers from San Francisco with a $3,400 budget. We love temples, neighborhood ramen, and staying near Higashiyama."
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 resize-y"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowOptions((prev) => !prev)}
                className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors py-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                Structured constraints
                {showOptions ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="submit"
                disabled={isStreaming}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                Generate Travel Plan
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {showOptions && (
              <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label htmlFor="origin" className="block text-xs font-medium text-slate-600 mb-1">
                    Departure city
                  </label>
                  <input
                    id="origin"
                    type="text"
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    placeholder="San Francisco"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="destination" className="block text-xs font-medium text-slate-600 mb-1">
                    Destination
                  </label>
                  <input
                    id="destination"
                    type="text"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="Kyoto, Japan"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="budgetUsd" className="block text-xs font-medium text-slate-600 mb-1">
                    Total budget (USD)
                  </label>
                  <input
                    id="budgetUsd"
                    type="number"
                    min={200}
                    step={50}
                    value={budgetUsd}
                    onChange={(e) => setBudgetUsd(e.target.value)}
                    placeholder="3400"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="travelStyle" className="block text-xs font-medium text-slate-600 mb-1">
                    Trip pace &amp; style
                  </label>
                  <select
                    id="travelStyle"
                    value={travelStyle}
                    onChange={(e) => setTravelStyle(e.target.value as TravelRequest['travelStyle'])}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                  >
                    <option value="relaxed">Relaxed</option>
                    <option value="balanced">Balanced</option>
                    <option value="packed">Packed</option>
                    <option value="budget">Budget-focused</option>
                    <option value="luxury">Luxury</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="startDate" className="block text-xs font-medium text-slate-600 mb-1">
                    Start date (optional)
                  </label>
                  <input
                    id="startDate"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="endDate" className="block text-xs font-medium text-slate-600 mb-1">
                    End date (optional)
                  </label>
                  <input
                    id="endDate"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="days" className="block text-xs font-medium text-slate-600 mb-1">
                    Duration (days)
                  </label>
                  <input
                    id="days"
                    type="number"
                    min={1}
                    max={14}
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                    placeholder="5"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="travelers" className="block text-xs font-medium text-slate-600 mb-1">
                    Travelers
                  </label>
                  <input
                    id="travelers"
                    type="number"
                    min={1}
                    max={12}
                    value={travelers}
                    onChange={(e) => setTravelers(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                  />
                </div>
              </div>
            )}

            {(formError || error) && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{formError || error}</span>
              </div>
            )}
          </form>
        </section>

        {/* Quick-Start Editorial Presets */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-semibold text-slate-900">Sample itineraries</h2>
            <span className="text-xs text-slate-500">Select one to pre-fill the composer</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            {INSPIRATION_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className="group text-left rounded-lg border border-slate-200 bg-white overflow-hidden hover:border-slate-300 transition-colors flex flex-col"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
                  <PresetImage src={preset.image} alt={preset.title} title={preset.title} />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-1.5">
                  <div className="text-sm font-semibold text-slate-900 leading-snug">
                    {preset.title}
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums">{preset.subtitle}</div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // State 2: Active Streaming / Running Pipeline
  const plan = thread.plan;
  const activeDay = plan?.itinerary[selectedDayIdx] ?? plan?.itinerary[0];
  const recommendedFlight = plan?.flights.find(
    (f) => f.id === plan.recommendation.recommendedFlightId
  );
  const recommendedHotel = plan?.hotels.find(
    (h) => h.id === plan.recommendation.recommendedHotelId
  );

  return (
    <div className="max-w-6xl mx-auto px-6 lg:px-10 py-8 space-y-8">
      {/* Active Thread Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono">{thread.threadId}</span>
            {plan && (
              <>
                <span aria-hidden="true">·</span>
                <span>{plan.profile.days} days</span>
                <span aria-hidden="true">·</span>
                <span>
                  {plan.profile.travelers}{' '}
                  {plan.profile.travelers === 1 ? 'traveler' : 'travelers'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{plan.profile.travelStyle}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {plan.profile.startDate} to {plan.profile.endDate}
                </span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            {plan ? `${plan.profile.destination}, ${plan.profile.country}` : thread.title}
          </h1>
          {plan && (
            <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
              {plan.profile.summary}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onOpenWorkflow}
          className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 self-start sm:self-end"
        >
          Inspect Workflow
        </button>
      </div>

      {/* Live Multi-Agent Progress Panel while streaming or on error */}
      {(isStreaming || !plan || thread.status === 'error') && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="text-sm font-semibold text-slate-900">
              {isStreaming
                ? 'Coordinating specialized travel agents'
                : thread.status === 'error'
                  ? 'Workflow interrupted'
                  : 'Agent execution summary'}
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {thread.checkpoints.length} checkpoints saved
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {thread.agents.map((agent, idx) => (
              <AgentStepRow key={agent.id} agent={agent} index={idx} />
            ))}
          </div>
        </section>
      )}

      {(error || thread.errorMessage) && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error || thread.errorMessage}</span>
        </div>
      )}

      {/* Completed Plan Content */}
      {plan && !isStreaming && (
        <div className="space-y-8">
          {/* Flat 4-Column Financial Summary Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-lg border border-slate-200 bg-white">
            <div className="p-5">
              <div className="text-xs text-slate-500">Estimated Total</div>
              <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(plan.budget.totalEstimatedUsd)}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                Target {formatCurrency(plan.budget.userBudgetUsd)}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Budget Variance</div>
              <div
                className={`mt-1 text-2xl font-semibold tabular-nums ${
                  plan.budget.withinBudget ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {plan.budget.varianceUsd >= 0 ? '+' : ''}
                {formatCurrency(plan.budget.varianceUsd)}
              </div>
              <div className="mt-1 text-xs text-slate-600">
                {plan.budget.withinBudget ? 'Under target budget' : 'Above target budget'}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Per Traveler</div>
              <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(plan.budget.perTravelerUsd)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {plan.profile.travelers} {plan.profile.travelers === 1 ? 'person' : 'people'}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Per Day Average</div>
              <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(plan.budget.perDayUsd)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {plan.itinerary.length} planned days
              </div>
            </div>
          </section>

          {/* Segmented Sub-Navigation */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto w-fit max-w-full">
            {PLAN_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  subTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
                {tab.id === 'sources' && plan.sources.length > 0
                  ? ` (${plan.sources.length})`
                  : ''}
              </button>
            ))}
          </div>

          {/* Sub-Tab: Overview */}
          {subTab === 'overview' && (
            <div className="space-y-8">
              <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-3">
                <div className="text-xs font-medium text-slate-500">
                  Final Advisor Recommendation · {plan.recommendation.bestFor}
                </div>
                <p className="text-sm sm:text-base text-slate-800 leading-relaxed max-w-4xl">
                  {plan.recommendation.executiveSummary}
                </p>
              </section>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                {recommendedFlight && (
                  <button
                    type="button"
                    onClick={() => setSubTab('flights')}
                    className="text-left rounded-lg border border-slate-200 bg-white p-6 hover:border-slate-300 transition-colors flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="text-xs text-blue-700 font-medium">Recommended Flight</div>
                      <h3 className="text-lg font-semibold text-slate-900">
                        {recommendedFlight.airline} {recommendedFlight.flightNumber}
                      </h3>
                      <p className="text-sm text-slate-600">
                        {recommendedFlight.departureAirport} to {recommendedFlight.arrivalAirport} ·{' '}
                        {recommendedFlight.duration} · {recommendedFlight.stops}
                      </p>
                    </div>
                    <div className="flex items-baseline justify-between pt-3 border-t border-slate-100">
                      <span className="text-xs text-slate-500">{recommendedFlight.cabin}</span>
                      <span className="text-base font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(recommendedFlight.totalPriceUsd)} total
                      </span>
                    </div>
                  </button>
                )}

                {recommendedHotel && (
                  <button
                    type="button"
                    onClick={() => setSubTab('hotels')}
                    className="text-left rounded-lg border border-slate-200 bg-white p-6 hover:border-slate-300 transition-colors flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="text-xs text-blue-700 font-medium">Recommended Stay</div>
                      <h3 className="text-lg font-semibold text-slate-900">
                        {recommendedHotel.name}
                      </h3>
                      <p className="text-sm text-slate-600">
                        {recommendedHotel.neighborhood} · {recommendedHotel.tier} ·{' '}
                        <span className="tabular-nums">{recommendedHotel.rating.toFixed(1)}</span>/5
                      </p>
                    </div>
                    <div className="flex items-baseline justify-between pt-3 border-t border-slate-100">
                      <span className="text-xs text-slate-500 tabular-nums">
                        {formatCurrency(recommendedHotel.nightlyRateUsd)}/night
                      </span>
                      <span className="text-base font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(recommendedHotel.totalStayUsd)} stay
                      </span>
                    </div>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-2 border-t border-slate-200">
                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-slate-900">Practical Planning Tips</h3>
                  <ul className="space-y-2 text-sm text-slate-600 leading-relaxed">
                    {plan.recommendation.practicalTips.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-slate-900">Packing Essentials</h3>
                  <ul className="space-y-2 text-sm text-slate-600 leading-relaxed">
                    {plan.recommendation.packingReminders.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-slate-900">Etiquette &amp; Safety</h3>
                  <ul className="space-y-2 text-sm text-slate-600 leading-relaxed">
                    {plan.recommendation.etiquetteAndSafety.map((note, i) => (
                      <li key={i}>{note}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {plan.profile.assumptions.length > 0 && (
                <div className="pt-4 border-t border-slate-200 space-y-1.5 text-xs text-slate-500">
                  <div className="font-medium text-slate-600">Planning assumptions &amp; transparency</div>
                  <p>{plan.profile.assumptions.join(' · ')}</p>
                  <p className="text-slate-600 pt-1">{plan.recommendation.aiEthicsNote}</p>
                </div>
              )}
            </div>
          )}

          {/* Sub-Tab: Flights */}
          {subTab === 'flights' && (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Airline &amp; Route</th>
                    <th className="py-3 px-4">Schedule</th>
                    <th className="py-3 px-4">Duration / Stops</th>
                    <th className="py-3 px-4 text-right">Per Traveler</th>
                    <th className="py-3 px-4 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {plan.flights.map((flt) => {
                    const isPick = flt.id === plan.recommendation.recommendedFlightId;
                    return (
                      <tr key={flt.id} className={isPick ? 'bg-blue-50/35' : 'hover:bg-slate-50/60'}>
                        <td className="py-4 px-4 align-top">
                          <div className="font-semibold text-slate-900">
                            {flt.airline} · {flt.flightNumber}
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">
                            {flt.departureAirport} to {flt.arrivalAirport} · {flt.cabin}
                            {isPick ? ' · Recommended pick' : ''}
                          </div>
                          <p className="text-xs text-slate-500 mt-1.5 max-w-md leading-relaxed">
                            {flt.notes}
                          </p>
                          {flt.sourceUrl && (
                            <a
                              href={flt.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 mt-1.5 text-xs text-blue-700 hover:underline"
                            >
                              Verify route source
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          )}
                        </td>
                        <td className="py-4 px-4 align-top text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          <div>Dep {flt.departureTime}</div>
                          <div className="text-slate-500 mt-0.5">Arr {flt.arrivalTime}</div>
                        </td>
                        <td className="py-4 px-4 align-top text-xs text-slate-700 whitespace-nowrap">
                          <div>{flt.duration}</div>
                          <div className="text-slate-500 mt-0.5">{flt.stops}</div>
                        </td>
                        <td className="py-4 px-4 align-top text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {formatCurrency(flt.pricePerTravelerUsd)}
                        </td>
                        <td className="py-4 px-4 align-top text-right font-mono text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatCurrency(flt.totalPriceUsd)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Sub-Tab: Hotels */}
          {subTab === 'hotels' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
              {plan.hotels.map((htl) => {
                const isPick = htl.id === plan.recommendation.recommendedHotelId;
                return (
                  <div
                    key={htl.id}
                    className={`rounded-lg border p-6 flex flex-col justify-between gap-5 ${
                      isPick ? 'border-blue-600 bg-white' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="space-y-3">
                      <div>
                        <div className="text-xs text-slate-500">
                          {htl.tier} · {htl.neighborhood}
                          {isPick ? ' · Recommended' : ''}
                        </div>
                        <h3 className="mt-1 text-lg font-semibold text-slate-900">{htl.name}</h3>
                        <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
                          Guest rating {htl.rating.toFixed(1)} / 5.0
                        </div>
                      </div>
                      <p className="text-sm text-slate-600 leading-relaxed">{htl.rationale}</p>
                      <div className="text-xs text-slate-500 leading-relaxed">
                        {htl.highlights.join(' · ')}
                      </div>
                    </div>
                    <div className="pt-4 border-t border-slate-100 space-y-2">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs text-slate-500 tabular-nums">
                          {formatCurrency(htl.nightlyRateUsd)} / night
                        </span>
                        <span className="text-base font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(htl.totalStayUsd)} stay
                        </span>
                      </div>
                      {htl.sourceUrl && (
                        <a
                          href={htl.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline"
                        >
                          Research source
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Sub-Tab: Itinerary */}
          {subTab === 'itinerary' && activeDay && (
            <div className="space-y-6">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {plan.itinerary.map((day, idx) => (
                  <button
                    key={day.dayNumber}
                    type="button"
                    onClick={() => setSelectedDayIdx(idx)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      idx === selectedDayIdx
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Day {day.dayNumber}
                  </button>
                ))}
              </div>

              <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      Day {activeDay.dayNumber} · {activeDay.dateLabel}
                    </div>
                    <h3 className="mt-1 text-xl font-semibold text-slate-900">{activeDay.theme}</h3>
                    <p className="mt-1.5 text-sm text-slate-600">{activeDay.summary}</p>
                  </div>
                  <div className="text-sm font-mono font-medium text-slate-800 tabular-nums shrink-0">
                    Est. {formatCurrency(activeDay.dailyBudgetUsd)}
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {activeDay.activities.map((act, idx) => (
                    <div
                      key={`${act.time}-${idx}`}
                      className="px-6 py-5 grid grid-cols-1 sm:grid-cols-12 gap-3"
                    >
                      <div className="sm:col-span-2 font-mono text-xs text-slate-600 tabular-nums pt-0.5">
                        <div>{act.time}</div>
                        <div className="text-slate-400 mt-0.5">{act.duration}</div>
                      </div>
                      <div className="sm:col-span-8 space-y-1">
                        <div className="text-sm font-semibold text-slate-900">{act.title}</div>
                        <div className="text-xs text-slate-500 capitalize">
                          {act.neighborhood} · {act.category}
                        </div>
                        <p className="text-sm text-slate-600 leading-relaxed pt-1">
                          {act.description}
                        </p>
                        {act.tip && (
                          <p className="text-xs text-slate-500 pt-1">Tip: {act.tip}</p>
                        )}
                      </div>
                      <div className="sm:col-span-2 sm:text-right font-mono text-xs text-slate-700 tabular-nums pt-0.5">
                        {act.estimatedCostUsd > 0 ? formatCurrency(act.estimatedCostUsd) : 'Free'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Sub-Tab: Budget */}
          {subTab === 'budget' && (
            <div className="space-y-6">
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Allocation</th>
                      <th className="py-3 px-4">Notes</th>
                      <th className="py-3 px-4 text-right">Share</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {plan.budget.lineItems.map((item) => (
                      <tr key={item.category} className="hover:bg-slate-50/60">
                        <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                          {item.category}
                        </td>
                        <td className="py-3.5 px-4 w-44">
                          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full bg-blue-700 rounded-full"
                              style={{ width: `${Math.min(100, Math.max(2, item.sharePercent))}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">{item.notes}</td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {item.sharePercent}%
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-sm font-medium text-slate-900 tabular-nums whitespace-nowrap">
                          {formatCurrency(item.amountUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-200 bg-slate-50/60 text-sm font-semibold">
                      <td className="py-3.5 px-4 text-slate-900" colSpan={3}>
                        Estimated Total
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-500 tabular-nums">
                        100%
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-slate-900 tabular-nums">
                        {formatCurrency(plan.budget.totalEstimatedUsd)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {plan.budget.savingsSuggestions.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-2.5">
                  <h3 className="text-sm font-semibold text-slate-900">Cost-saving opportunities</h3>
                  <ul className="space-y-2 text-sm text-slate-600 leading-relaxed">
                    {plan.budget.savingsSuggestions.map((idea, idx) => (
                      <li key={idx}>{idea}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Sub-Tab: Sources */}
          {subTab === 'sources' && (
            <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
              {plan.sources.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-600">
                  No external web citations were returned for this run. Estimates are based on
                  model route and destination benchmarks; please confirm live fares and hours with
                  providers before booking.
                </div>
              ) : (
                plan.sources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">{src.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {src.agentId === 'flights' ? 'Flight research' : 'Hotel research'} ·{' '}
                        {src.url}
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  </a>
                ))
              )}
            </div>
          )}

          {/* Follow-Up Session Continuation (Checkpoint Refinement) */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900">
                Continue &amp; refine this session
              </div>
              <span className="font-mono text-xs text-slate-500">
                Resumes checkpoint {thread.threadId}
              </span>
            </div>
            <form onSubmit={handleRefineSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={refineInput}
                onChange={(e) => setRefineInput(e.target.value)}
                placeholder="Ask to adjust budget, swap neighborhood, add dietary preferences, or slow the pace..."
                className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              />
              <button
                type="submit"
                disabled={refineInput.trim().length < 5 || isStreaming}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Update Plan
              </button>
            </form>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1">
              {QUICK_REFINEMENTS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setRefineInput(suggestion)}
                  className="text-xs text-slate-600 hover:text-blue-700 underline decoration-slate-300 hover:decoration-blue-600 underline-offset-2 transition-colors"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
