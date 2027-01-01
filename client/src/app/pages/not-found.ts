import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <div class="wrap page narrow">
      <div class="empty"><h1>404</h1><p>That page isn't on the menu.</p><a class="btn btn-primary" routerLink="/home">Back to the kitchens</a></div>
    </div>
  `
})
export class NotFoundPage {}
