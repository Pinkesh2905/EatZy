import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Kitchen } from '../core/models';
import { FoodImage } from './food-image';

@Component({
  selector: 'app-kitchen-card',
  imports: [RouterLink, FoodImage],
  template: `
    <a class="card tile" [class.closed]="kitchen().isOpen === false" [routerLink]="['/restaurant', kitchen()._id]">
      <app-food-image [src]="kitchen().image" [name]="kitchen().name" />
      @if (kitchen().providerType === 'home_chef') { <span class="stamp">Home kitchen</span> }
      <div class="body">
        <div class="row between top">
          <h3>{{ kitchen().name }}</h3>
          <span class="rating">{{ kitchen().rating ? '★ ' + kitchen().rating : 'New' }}</span>
        </div>
        <p class="muted small">{{ kitchen().cuisine.join(' · ') }}</p>
        <p class="small strong">
          {{ kitchen().isOpen === false ? 'Closed now' : (kitchen().deliveryMinutes || 35) + ' min' }} · {{ kitchen().location }}
        </p>
        @if (kitchen().matchedDishes?.length) {
          <p class="tag">Serves {{ kitchen().matchedDishes!.join(', ') }}</p>
        }
      </div>
    </a>
  `,
  styles: `
    .tile { display: block; padding: 0; overflow: hidden; text-decoration: none; height: 100%; position: relative; transition: transform 0.2s, border-color 0.2s; }
    .tile:hover { transform: translateY(-4px); border-color: var(--ink); }
    .tile:hover ::ng-deep img { transform: scale(1.05); }
    .closed { filter: grayscale(0.85); opacity: 0.75; }
    .body { padding: 0.9rem 1.1rem 1.1rem; display: flex; flex-direction: column; gap: 0.35rem; }
    .top { flex-wrap: nowrap; align-items: flex-start; }
    .rating { background: var(--ink); color: var(--paper); border-radius: 6px; padding: 0.1rem 0.5rem; font-size: 0.8rem; font-weight: 700; white-space: nowrap; }
    .stamp { position: absolute; top: 0.75rem; left: 0.75rem; background: var(--turmeric); border: 1.5px solid var(--ink); border-radius: 99px; padding: 0.1rem 0.7rem; font-size: 0.75rem; font-weight: 800; transform: rotate(-4deg); }
    .tag { align-self: flex-start; }
  `
})
export class KitchenCard {
  readonly kitchen = input.required<Kitchen>();
}
