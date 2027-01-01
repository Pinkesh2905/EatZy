import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-stepper',
  template: `
    @if (value() > 0) {
      <div class="stepper" role="group" [attr.aria-label]="'Quantity of ' + label()">
        <button type="button" (click)="changed.emit(value() - 1)" [attr.aria-label]="'One less ' + label()">−</button>
        <output aria-live="polite">{{ value() }}</output>
        <button type="button" (click)="changed.emit(value() + 1)" [attr.aria-label]="'One more ' + label()">+</button>
      </div>
    } @else {
      <button type="button" class="btn btn-small" (click)="changed.emit(1)" [attr.aria-label]="'Add ' + label()">Add +</button>
    }
  `
})
export class Stepper {
  readonly value = input(0);
  readonly label = input('');
  readonly changed = output<number>();
}
