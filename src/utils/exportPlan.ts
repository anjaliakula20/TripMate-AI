import type { TravelThread } from '../types/travel';

export function formatCurrency(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = abs.toLocaleString('en-US');
  return amount < 0 ? `-$${formatted}` : `$${formatted}`;
}

export function formatDurationMs(ms?: number): string {
  if (ms === undefined || ms === null) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

export function exportThreadAsMarkdown(thread: TravelThread): void {
  const plan = thread.plan;
  if (!plan) return;

  const { profile, flights, hotels, itinerary, budget, recommendation, sources } = plan;
  const lines: string[] = [
    `# ${profile.destination}, ${profile.country}`,
    `Thread ID: \`${thread.threadId}\` · ${profile.days} days · ${profile.travelers} traveler(s) · Target budget: ${formatCurrency(profile.budgetUsd)}`,
    '',
    `## Executive Summary`,
    recommendation.executiveSummary,
    '',
    `**Best for:** ${recommendation.bestFor}`,
    '',
    `## Recommended Flights`,
  ];

  for (const flt of flights) {
    const tag = flt.id === recommendation.recommendedFlightId ? ' (Recommended)' : '';
    lines.push(
      `- **${flt.airline} ${flt.flightNumber}${tag}** — ${flt.departureAirport} to ${flt.arrivalAirport} (${flt.duration}, ${flt.stops}) · ${formatCurrency(flt.totalPriceUsd)} total (${formatCurrency(flt.pricePerTravelerUsd)}/traveler)`
    );
    lines.push(`  - ${flt.notes}`);
  }

  lines.push('', '## Accommodation Options');
  for (const htl of hotels) {
    const tag = htl.id === recommendation.recommendedHotelId ? ' (Recommended)' : '';
    lines.push(
      `- **${htl.name}${tag}** — ${htl.neighborhood} · ${htl.tier} · ${formatCurrency(htl.nightlyRateUsd)}/night (${formatCurrency(htl.totalStayUsd)} stay)`
    );
    lines.push(`  - ${htl.rationale}`);
  }

  lines.push('', '## Day-by-Day Itinerary');
  for (const day of itinerary) {
    lines.push('', `### Day ${day.dayNumber}: ${day.theme} (${day.dateLabel})`);
    lines.push(day.summary, '');
    for (const act of day.activities) {
      lines.push(
        `- **${act.time}** · ${act.title} (${act.neighborhood}, ${act.duration}, est. ${formatCurrency(act.estimatedCostUsd)}) — ${act.description}`
      );
      if (act.tip) {
        lines.push(`  - Tip: ${act.tip}`);
      }
    }
  }

  lines.push('', '## Budget Breakdown');
  lines.push(`- **Estimated Total:** ${formatCurrency(budget.totalEstimatedUsd)}`);
  lines.push(`- **User Target:** ${formatCurrency(budget.userBudgetUsd)}`);
  lines.push(`- **Variance:** ${formatCurrency(budget.varianceUsd)} (${budget.withinBudget ? 'within target' : 'over target'})`);
  lines.push('');
  for (const item of budget.lineItems) {
    lines.push(`- ${item.category}: ${formatCurrency(item.amountUsd)} (${item.sharePercent}%) — ${item.notes}`);
  }

  lines.push('', '## Practical Tips & Verification Note');
  for (const tip of recommendation.practicalTips) {
    lines.push(`- ${tip}`);
  }
  lines.push('', `> ${recommendation.aiEthicsNote}`);

  if (sources.length > 0) {
    lines.push('', '## Grounded Sources');
    for (const src of sources) {
      lines.push(`- [${src.title}](${src.url})`);
    }
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = profile.destination.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  a.href = url;
  a.download = `tripmate-${slug || 'plan'}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportThreadAsJson(thread: TravelThread): void {
  const blob = new Blob([JSON.stringify(thread, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tripmate-${thread.threadId}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
