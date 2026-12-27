// The card that announces a new recipe at night, and the «Нове» on «Меню» (docs/Playtest1.md (a) 1).
import { findDish } from '../content/dishes.ts';
import { knownDishes, setMenu, type ItemEvent, type ItemRejection } from './items.ts';
import { missingForRecipes, type BasketLine } from './stock.ts';
import type { GameState } from './state.ts';

export interface NewRecipes {
  /** Dishes whose card is done with: answered, or left behind with its night. Each dish has one card ever. */
  announced: string[];
  /** Dishes that were there when «Меню» was opened. */
  seen: string[];
  /** Dishes accepted tonight, whose products the basket is filled with. */
  accepted: string[];
  /** A dish was accepted and nothing has been bought since, so a reload fills the basket again. */
  unbought: boolean;
}

export type AnnounceEvent = ItemEvent | { type: 'RECIPE_ACCEPTED' | 'RECIPE_DECLINED'; dishId: string };
type RecipeState = Pick<GameState, 'day' | 'phase' | 'items' | 'lab'>;

/** The dishes whose card is up tonight. */
export function recipeCards(state: RecipeState & { newRecipes: Pick<NewRecipes, 'announced'> }) {
  return state.phase === 'night' ? knownDishes(state).filter(({ id }) => !state.newRecipes.announced.includes(id)) : [];
}

/** The known dishes the player has not yet found in «Меню». */
export function unseenRecipes(state: RecipeState & { newRecipes: Pick<NewRecipes, 'seen'> }): string[] {
  return knownDishes(state).flatMap(({ id }) => state.newRecipes.seen.includes(id) ? [] : [id]);
}

export function acceptRecipe(state: GameState, dishId: string): AnnounceEvent[] | ItemRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!recipeCards(state).some(({ id }) => id === dishId)) return 'unknown-dish';
  const events = state.menu.includes(dishId) ? [] : setMenu(state, [...state.menu, dishId]);
  if (typeof events === 'string') return events;
  state.newRecipes.announced.push(dishId);
  state.newRecipes.accepted.push(dishId);
  state.newRecipes.unbought = true;
  return [...events, { type: 'RECIPE_ACCEPTED', dishId }];
}

export function declineRecipe(state: GameState, dishId: string): AnnounceEvent[] | ItemRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!recipeCards(state).some(({ id }) => id === dishId)) return 'unknown-dish';
  state.newRecipes.announced.push(dishId);
  return [{ type: 'RECIPE_DECLINED', dishId }];
}

/** What the basket still lacks for the dishes accepted tonight and still on the menu. */
export function recipeNeeds(state: Pick<GameState, 'day' | 'batches' | 'deliveries' | 'menu' | 'newRecipes'>, basket: readonly BasketLine[]): BasketLine[] {
  const recipes = state.newRecipes.accepted.filter(id => state.menu.includes(id)).map(id => findDish(id)!.ingredients);
  return missingForRecipes(state, recipes, basket);
}

/** The night is over: a card left unanswered does not come back. */
export function closeRecipeNight(state: GameState): void {
  state.newRecipes.announced.push(...recipeCards(state).map(({ id }) => id));
  state.newRecipes.accepted = [];
  state.newRecipes.unbought = false;
}
