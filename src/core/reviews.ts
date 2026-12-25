// What a guest makes of the visit, and what that does to the rating (GDD §7, TR §3.3 «T18 reputation»).
import { findDish } from '../content/dishes.ts';
import { items } from '../content/items.ts';
import { BASE_ATMOSPHERE, MAX_ATMOSPHERE } from '../content/reviews.ts';
import type { Order } from './orders.ts';
import { factors, guestTypes, type Factor, type GuestTypeId } from '../content/guests.ts';
import { fullPatience, type Guest, type LeaveReason } from './guests.ts';

/** Hundredths of the GDD §7 rating of 0..100. */
export const START_REPUTATION = 6500;
/** The bare room and everything that decorates it, up to the cap. */
export function atmosphereOf(owned: readonly string[]): number {
  return Math.min(MAX_ATMOSPHERE, owned.reduce((sum, id) => sum + (items.find(item => item.id === id)?.atmosphere ?? 0), BASE_ATMOSPHERE));
}

/** Only what the guest lived through has a key. */
export type Scores = Partial<Record<Factor, number>>;
export interface Review { guestId: string; type: GuestTypeId; scores: Scores; score: number }

/** The mean of the factors present, weighed as this type of guest weighs them. */
function weighedScore(type: GuestTypeId, scores: Scores): number {
  const { weights } = guestTypes.find(item => item.id === type)!;
  const present = Object.entries(scores) as [Factor, number][];
  const total = present.reduce((sum, [factor]) => sum + weights[factor], 0);
  return Math.round(present.reduce((sum, [factor, score]) => sum + weights[factor] * score, 0) / total);
}

/**
 * The review of a guest about to leave, judged before anything about them changes. Null when there
 * is nothing to judge: they never came in, or closing sent them home before they had ordered.
 */
export function reviewOf(guest: Guest, reason: LeaveReason, day: number, owned: readonly string[] = [], order?: Order): Review | null {
  const atmosphere = atmosphereOf(owned);
  const speed = Math.min(100, Math.floor(200 * guest.patience / fullPatience(guest.type, day)));
  const hospitality = 70 + (guest.greeted ? 15 : 0) + (guest.warned ? 15 : 0) - (reason === 'refused' ? 30 : 0);
  let scores: Scores;
  if (reason === 'queue') scores = { speed };
  else if (reason === 'service') scores = { speed, atmosphere };
  else if (reason === 'food' || reason === 'refused' || reason === 'stockout' || (reason === 'closed' && guest.phase === 'waiting-food')) {
    scores = { speed, hospitality, atmosphere, reliability: 0 };
  } else if (reason === 'paid') {
    // A guest served before recipes has no quality to judge the dish or its price by.
    const { quality } = guest;
    const ratio = order ? order.priceMinor / findDish(order.dishId)!.priceMinor : 1;
    const price = quality === null ? null : Math.max(0, Math.min(100, Math.round(80 - 100 * (ratio - 1) + 0.4 * (quality - 80))));
    scores = { ...(quality === null ? {} : { quality }), speed, hospitality, atmosphere,
      ...(price === null ? {} : { price }), reliability: guest.substituted ? 40 : 100 };
  } else return null;
  return { guestId: guest.id, type: guest.type, scores, score: weighedScore(guest.type, scores) };
}

/** A factor scored from here up is praised, one below is complained about. */
const NEUTRAL = 70;

/** The reviews that one factor moved the same way. */
export interface ReviewGroup { factor: Factor; good: boolean; count: number }

/** The factor with the largest weight × |score − 70|; the first of equals in the order of `factors`. */
function mainFactor({ type, scores }: Review): Factor {
  const { weights } = guestTypes.find(item => item.id === type)!;
  const pull = (factor: Factor) => weights[factor] * Math.abs(scores[factor]! - NEUTRAL);
  return factors.filter(factor => scores[factor] !== undefined).reduce((main, factor) => pull(factor) > pull(main) ? factor : main);
}

/** The reviews by main factor: complaints first, then the larger groups. */
export function reviewGroups(reviews: readonly Review[]): ReviewGroup[] {
  const groups: ReviewGroup[] = [];
  for (const review of reviews) {
    const factor = mainFactor(review), good = review.scores[factor]! >= NEUTRAL;
    const group = groups.find(item => item.factor === factor && item.good === good);
    if (group) group.count += 1;
    else groups.push({ factor, good, count: 1 });
  }
  return groups.sort((a, b) => Number(a.good) - Number(b.good) || b.count - a.count || factors.indexOf(a.factor) - factors.indexOf(b.factor));
}

/** The one review an early close leaves the day, of reliability alone (TR §3.3 «T26 shifts»). */
export const EARLY_CLOSE_SCORE = 0;

/** Everything the day is judged by: the guests' reviews, and the one for closing early. */
export function dayScores(reviews: readonly Review[], closedEarly: boolean): readonly Pick<Review, 'score'>[] {
  return closedEarly ? [...reviews, { score: EARLY_CLOSE_SCORE }] : reviews;
}

/** `0.85 * old + 0.15 * mean score`, rounded once; a day without reviews changes nothing. */
export function reputationAfter(reputation: number, reviews: readonly Pick<Review, 'score'>[]): number {
  if (!reviews.length) return reputation;
  const total = reviews.reduce((sum, review) => sum + review.score, 0);
  // Whole numbers up to the one division, so no fraction is rounded on the way.
  return Math.round((85 * reputation * reviews.length + 1500 * total) / (100 * reviews.length));
}
