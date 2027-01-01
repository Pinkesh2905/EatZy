import { Component, input, output } from '@angular/core';
import { Dish } from '../core/models';
import { FoodImage } from './food-image';
import { Stepper } from './stepper';

@Component({
  selector: 'app-dish-row',
  imports: [FoodImage, Stepper],
  template: `
    <div class="info">
      <div class="title">
        @if (dish().isVeg !== undefined) {
          <span class="veg" [class.no]="!dish().isVeg" [title]="dish().isVeg ? 'Vegetarian' : 'Non-vegetarian'"></span>
        }
        <h3>{{ dish().dishName }}</h3>
      </div>
      <p class="strong">₹{{ dish().price }}</p>
      @if (dish().description) { <p class="muted small">{{ dish().description }}</p> }
      @if (dish().nutritionInfo; as n) {
        @if (n.calories) {
          <dl class="facts">
            <div><dt>kcal</dt><dd>{{ n.calories }}</dd></div>
            <div><dt>protein</dt><dd>{{ n.protein }}g</dd></div>
            <div><dt>carbs</dt><dd>{{ n.carbs }}g</dd></div>
            <div><dt>fat</dt><dd>{{ n.fats }}g</dd></div>
          </dl>
        }
      }
    </div>
    <div class="side">
      @if (dish().image) { <app-food-image [src]="dish().image" [name]="dish().dishName" /> }
      @if (dish().isAvailable) {
        <app-stepper [value]="quantity()" [label]="dish().dishName" (changed)="changed.emit($event)" />
      } @else {
        <span class="tag red">Sold out</span>
      }
    </div>
  `,
  styles: `
    :host { display: flex; gap: 1rem; justify-content: space-between; padding-block: 1.15rem; border-bottom: 2px dashed var(--line); }
    .info { display: flex; flex-direction: column; gap: 0.3rem; min-width: 0; }
    .title { display: flex; align-items: center; gap: 0.5rem; }
    .side { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.5rem; min-width: 112px; }
    .side app-food-image { width: 112px; aspect-ratio: 1; border-radius: 12px; }
    /* Printed-label nutrition strip */
    .facts { display: inline-flex; width: fit-content; border: 1.5px solid var(--ink); border-radius: 6px; margin-top: 0.35rem; }
    .facts div { padding: 0.15rem 0.6rem; display: flex; flex-direction: column-reverse; align-items: center; }
    .facts div + div { border-left: 1px solid var(--ink); }
    dt { font-size: 0.65rem; color: var(--ink-soft); }
    dd { font-weight: 800; font-size: 0.85rem; }
  `
})
export class DishRow {
  readonly dish = input.required<Dish>();
  readonly quantity = input(0);
  readonly changed = output<number>();
}
