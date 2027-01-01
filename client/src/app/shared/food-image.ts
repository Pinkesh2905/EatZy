import { Component, computed, input, linkedSignal } from '@angular/core';

/** Photo that falls back to a drawn tile when the link is missing or broken. */
@Component({
  selector: 'app-food-image',
  template: `
    @if (src() && !broken()) {
      <img [src]="src()" [alt]="name()" loading="lazy" (error)="broken.set(true)" />
    } @else {
      <span class="photo-letter" aria-hidden="true">{{ letter() }}</span>
    }
  `,
  host: { class: 'photo', style: 'display:block' }
})
export class FoodImage {
  readonly src = input<string | undefined>('');
  readonly name = input('');
  readonly broken = linkedSignal({ source: this.src, computation: () => false });
  readonly letter = computed(() => this.name().charAt(0).toUpperCase());
}
