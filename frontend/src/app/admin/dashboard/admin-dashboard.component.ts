import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="studio-card">
      <h1 style="margin: 0 0 8px; font-size: 20px;">Sites</h1>
      <p style="margin: 0; color: var(--ink-secondary);">
        Workspace ready. Site management and page builder loading in Task 8.
      </p>
    </section>
  `,
})
export class AdminDashboardComponent {}
