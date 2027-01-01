import { DatePipe, DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type {
  FcChannelConnection,
  FcMetaWebhookInfo,
  FcOrderMode,
  FcShop,
} from '../fc.models';
import { FcApiService } from '../services/fc-api.service';

@Component({
  selector: 'app-fc-channels',
  standalone: true,
  imports: [DatePipe, FormsModule, ReactiveFormsModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'fc.channelsTitle' | t }}</h1>
        <p class="muted">{{ 'fc.channelsSubtitle' | t }}</p>
      </div>
      <div class="head-actions">
        <a class="studio-btn" routerLink="/admin/fc/inbox">{{ 'fc.nav.inbox' | t }}</a>
        <a class="studio-btn" routerLink="/admin/fc">{{ 'fc.backToOverview' | t }}</a>
      </div>
    </div>

    @if (notice()) {
      <div class="studio-card success-banner">{{ notice() }}</div>
    }
    @if (error()) {
      <div class="studio-card error-banner">{{ error() }}</div>
    }

    @if (loading()) {
      <div class="studio-card">{{ 'fc.loading' | t }}</div>
    } @else {
      <div class="sections">
        <div class="studio-card card-stack">
          <div class="row-between">
            <div>
              <h2>{{ 'fc.metaConnectHeading' | t }}</h2>
              <p class="muted small">{{ 'fc.metaConnectHint' | t }}</p>
            </div>
            <button
              type="button"
              class="studio-btn studio-btn-primary"
              [disabled]="connectingOauth()"
              (click)="startMetaOauth()"
            >
              {{ connectingOauth() ? 'Connecting...' : ('fc.connectMetaOauthBtn' | t) }}
            </button>
          </div>

          <form class="manual-grid" [formGroup]="manualForm" (ngSubmit)="connectManual()">
            <div class="field">
              <label for="ch-platform">{{ 'fc.platformLabel' | t }}</label>
              <select id="ch-platform" class="studio-select" formControlName="platform">
                <option value="messenger">Facebook Messenger</option>
                <option value="instagram">Instagram DM</option>
              </select>
            </div>
            <div class="field">
              <label for="ch-page-id">Page ID</label>
              <input id="ch-page-id" class="studio-input" formControlName="pageId" type="text" />
            </div>
            <div class="field">
              <label for="ch-page-name">Page Name</label>
              <input id="ch-page-name" class="studio-input" formControlName="pageName" type="text" />
            </div>
            <div class="field">
              <label for="ch-page-token">Page Access Token</label>
              <input
                id="ch-page-token"
                class="studio-input"
                formControlName="pageToken"
                type="password"
                autocomplete="off"
              />
            </div>
            <div class="field">
              <label for="ch-ig-user">IG Username (optional)</label>
              <input id="ch-ig-user" class="studio-input" formControlName="igUsername" type="text" />
            </div>
            <div class="field check-row">
              <label class="checkbox-label" for="ch-verify-meta">
                <input id="ch-verify-meta" type="checkbox" formControlName="verifyWithMeta" />
                Verify & subscribe webhook with Meta Graph API
              </label>
            </div>
            <div>
              <button
                type="submit"
                class="studio-btn studio-btn-primary"
                [disabled]="savingManual() || manualForm.invalid"
              >
                {{ 'fc.saveManualChannelBtn' | t }}
              </button>
            </div>
          </form>
        </div>

        @if (webhookInfo(); as wh) {
          <div class="studio-card card-stack">
            <div class="row-between">
              <div>
                <h2>{{ 'fc.fbWebhookHeading' | t }}</h2>
                <p class="muted small">{{ 'fc.fbWebhookHint' | t }}</p>
              </div>
              <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                <span class="badge" [class.badge-ok]="wh.hasAppSecret">
                  HMAC ({{ wh.signatureHeader }}): {{ wh.hasAppSecret ? 'Ready' : 'Missing META_APP_SECRET' }}
                </span>
                <span class="badge" [class.badge-ok]="wh.hasVerifyToken">
                  Verify Token: {{ wh.hasVerifyToken ? 'Ready' : 'Missing META_WEBHOOK_VERIFY_TOKEN' }}
                </span>
              </div>
            </div>
            <div class="webhook-url-box">
              <div><strong>Callback URL:</strong> {{ buildAbsoluteUrl(wh.webhookPath) }}</div>
              <div><strong>Data Deletion URL:</strong> {{ buildAbsoluteUrl(wh.dataDeletionPath) }}</div>
              <div><strong>Subscribed Fields:</strong> {{ wh.subscribedFields.join(', ') }}</div>
            </div>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <button
                type="button"
                class="studio-btn"
                (click)="copyUrl(buildAbsoluteUrl(wh.webhookPath))"
              >
                {{ 'fc.copyUrlBtn' | t }}
              </button>
              <button
                type="button"
                class="studio-btn"
                (click)="copyUrl(buildAbsoluteUrl(wh.dataDeletionPath))"
              >
                Copy Data Deletion URL
              </button>
            </div>
          </div>
        }

        @if (shop(); as currentShop) {
          <div class="studio-card card-stack">
            <h2>{{ 'fc.orderModeHeading' | t }}</h2>
            <p class="muted small">{{ 'fc.orderModeHint' | t }}</p>
            <div class="mode-row">
              <div class="field">
                <label for="fc-order-mode">{{ 'fc.orderModeLabel' | t }}</label>
                <select
                  id="fc-order-mode"
                  class="studio-select"
                  [ngModel]="orderMode()"
                  (ngModelChange)="orderMode.set($event)"
                >
                  <option value="assisted">{{ 'fc.modeAssisted' | t }}</option>
                  <option value="auto_green">{{ 'fc.modeAutoGreen' | t }}</option>
                </select>
              </div>
              <label class="checkbox-label" for="fc-auto-fraud">
                <input
                  id="fc-auto-fraud"
                  type="checkbox"
                  [ngModel]="autoFraudCheck()"
                  (ngModelChange)="autoFraudCheck.set($event)"
                />
                {{ 'fc.autoFraudCheckLabel' | t }}
              </label>
              <button
                type="button"
                class="studio-btn studio-btn-primary"
                [disabled]="savingMode()"
                (click)="saveAutomationMode(currentShop)"
              >
                {{ 'fc.saveChanges' | t }}
              </button>
            </div>
          </div>
        }

        <div class="studio-card card-stack">
          <h2>{{ 'fc.fbHowToTitle' | t }}</h2>
          <div class="how-to-list small">
            <div>{{ 'fc.fbHowToStep1' | t }}</div>
            <div>{{ 'fc.fbHowToStep2' | t }}</div>
            <div>{{ 'fc.fbHowToStep3' | t }}</div>
            <div>{{ 'fc.fbHowToStep4' | t }}</div>
            <div>{{ 'fc.fbHowToStep5' | t }}</div>
          </div>
        </div>

        <div class="studio-card card-stack">
          <h2>{{ 'fc.connectedChannelsHeading' | t }}</h2>
          @if (channels().length === 0) {
            <p class="muted">{{ 'fc.noChannelsYet' | t }}</p>
          } @else {
            <table class="ch-table">
              <thead>
                <tr>
                  <th>Page</th>
                  <th>Platform / IG</th>
                  <th>Token Status</th>
                  <th>Webhook</th>
                  <th>Last Event</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (ch of channels(); track ch.id) {
                  <tr>
                    <td>
                      <strong>{{ ch.pageName }}</strong>
                      <div class="small muted">{{ ch.pageId }}</div>
                    </td>
                    <td>
                      {{ ch.platform }}
                      @if (ch.igUsername) {
                        <div class="small muted">&#64;{{ ch.igUsername }}</div>
                      }
                    </td>
                    <td>
                      <span class="badge" [class.badge-ok]="ch.tokenStatus === 'active'">
                        {{ ch.tokenStatus }}
                      </span>
                      @if (ch.lastError) {
                        <div class="small err-text">{{ ch.lastError }}</div>
                      }
                    </td>
                    <td>{{ ch.webhookSubscribed ? 'Subscribed' : 'Pending' }}</td>
                    <td>{{ ch.lastWebhookAt ? (ch.lastWebhookAt | date: 'short') : '—' }}</td>
                    <td>
                      <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                        <button
                          type="button"
                          class="studio-btn"
                          [disabled]="checkingId() === ch.id"
                          (click)="checkHealth(ch.id)"
                        >
                          {{ checkingId() === ch.id ? 'Checking...' : ('fc.checkHealthBtn' | t) }}
                        </button>
                        <button
                          type="button"
                          class="studio-btn studio-btn-primary"
                          [disabled]="syncingId() === ch.id"
                          (click)="syncChannel(ch.id)"
                        >
                          {{ syncingId() === ch.id ? 'Fetching...' : ('fc.syncFbBtn' | t) }}
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }
        </div>
      </div>
    }
  `,
  styles: [
    `
      .page-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 16px; }
      .head-actions { display: flex; gap: 8px; flex-wrap: wrap; }
      .sections { display: grid; gap: 16px; }
      .card-stack { display: grid; gap: 12px; }
      .row-between { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
      .manual-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; align-items: end; }
      .mode-row { display: flex; gap: 16px; align-items: flex-end; flex-wrap: wrap; }
      .field { display: grid; gap: 4px; }
      .check-row { grid-column: 1 / -1; }
      .checkbox-label { display: flex; align-items: center; gap: 8px; font-size: 0.9rem; }
      .ch-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
      .ch-table th, .ch-table td { text-align: left; padding: 8px; border-bottom: 1px solid var(--border-subtle, #e2e8f0); }
      .badge { padding: 2px 8px; border-radius: 999px; background: #e2e8f0; font-size: 0.8rem; }
      .badge-ok { background: #dcfce7; color: #166534; }
      .small { font-size: 0.82rem; }
      .err-text { color: #b91c1c; }
      .success-banner { border-left: 4px solid #16a34a; color: #166534; margin-bottom: 12px; }
      .error-banner { border-left: 4px solid #dc2626; color: #991b1b; margin-bottom: 12px; }
      .webhook-url-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; font-family: monospace; font-size: 0.82rem; display: grid; gap: 4px; word-break: break-all; }
      .how-to-list { display: grid; gap: 6px; line-height: 1.5; }
    `,
  ],
})
export class FcChannelsComponent implements OnInit {
  private readonly api = inject(FcApiService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly doc = inject(DOCUMENT);

  readonly loading = signal(true);
  readonly connectingOauth = signal(false);
  readonly savingManual = signal(false);
  readonly savingMode = signal(false);
  readonly checkingId = signal<string | null>(null);
  readonly syncingId = signal<string | null>(null);
  readonly notice = signal('');
  readonly error = signal('');
  readonly shop = signal<FcShop | null>(null);
  readonly orderMode = signal<FcOrderMode>('assisted');
  readonly autoFraudCheck = signal(true);
  readonly channels = signal<FcChannelConnection[]>([]);
  readonly webhookInfo = signal<FcMetaWebhookInfo | null>(null);

  readonly manualForm = this.fb.nonNullable.group({
    platform: ['messenger' as 'messenger' | 'instagram', Validators.required],
    pageId: ['', [Validators.required, Validators.minLength(2)]],
    pageName: [''],
    pageToken: ['', [Validators.required, Validators.minLength(10)]],
    igUsername: [''],
    verifyWithMeta: [false],
  });

  ngOnInit(): void {
    const code = this.route.snapshot.queryParamMap.get('code');
    if (code) {
      this.api.completeMetaOauth({ code, subscribeWebhook: true }).subscribe({
        next: (connected) => {
          this.notice.set(`Connected ${connected.length} Facebook/Instagram channel(s).`);
          this.loadAll();
        },
        error: (err: { error?: { error?: { message?: string } } }) => {
          this.error.set(err?.error?.error?.message ?? 'Failed to complete Meta OAuth.');
          this.loadAll();
        },
      });
      return;
    }
    this.loadAll();
  }

  loadAll(): void {
    this.loading.set(true);
    this.api.getMyShop().subscribe({
      next: (overview) => {
        this.shop.set(overview.shop);
        this.orderMode.set(overview.shop.orderMode ?? 'assisted');
        this.autoFraudCheck.set(overview.shop.autoFraudCheck ?? true);
        this.api.listChannels().subscribe({
          next: (list) => {
            this.channels.set(list);
            this.loading.set(false);
          },
          error: () => {
            this.loading.set(false);
          },
        });
        this.api.getMetaWebhookInfo?.().subscribe({
          next: (info) => this.webhookInfo.set(info),
          error: () => {},
        });
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.error.set(err?.error?.error?.message ?? 'Failed to load shop channels.');
        this.loading.set(false);
      },
    });
  }

  startMetaOauth(): void {
    this.error.set('');
    this.connectingOauth.set(true);
    this.api.getMetaOauthUrl().subscribe({
      next: (res) => {
        const win = this.doc.defaultView;
        if (win) {
          win.location.href = res.url;
        }
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.connectingOauth.set(false);
        this.error.set(err?.error?.error?.message ?? 'Meta OAuth is not configured on the server.');
      },
    });
  }

  connectManual(): void {
    if (this.manualForm.invalid) return;
    this.error.set('');
    this.notice.set('');
    this.savingManual.set(true);
    const val = this.manualForm.getRawValue();
    this.api
      .connectManualChannel({
        platform: val.platform,
        pageId: val.pageId.trim(),
        pageName: val.pageName.trim() || undefined,
        pageToken: val.pageToken.trim(),
        igUsername: val.igUsername.trim() || null,
        verifyWithMeta: val.verifyWithMeta,
        subscribeWebhook: val.verifyWithMeta,
      })
      .subscribe({
        next: (created) => {
          this.savingManual.set(false);
          this.manualForm.patchValue({ pageToken: '' });
          this.notice.set(`Channel "${created.pageName}" saved.`);
          this.loadAll();
        },
        error: (err: { error?: { error?: { message?: string } } }) => {
          this.savingManual.set(false);
          this.error.set(err?.error?.error?.message ?? 'Failed to connect channel.');
        },
      });
  }

  saveAutomationMode(_shop: FcShop): void {
    this.error.set('');
    this.notice.set('');
    this.savingMode.set(true);
    this.api
      .updateShop({
        orderMode: this.orderMode(),
        autoFraudCheck: this.autoFraudCheck(),
      })
      .subscribe({
        next: (updated) => {
          this.shop.set(updated);
          this.savingMode.set(false);
          this.notice.set('Automation mode updated.');
        },
        error: (err: { error?: { error?: { message?: string } } }) => {
          this.savingMode.set(false);
          this.error.set(err?.error?.error?.message ?? 'Failed to update automation mode.');
        },
      });
  }

  checkHealth(channelId: string): void {
    this.checkingId.set(channelId);
    this.api.checkChannelHealth(channelId).subscribe({
      next: (updated) => {
        this.checkingId.set(null);
        this.channels.update((list) => list.map((c) => (c.id === updated.id ? updated : c)));
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.checkingId.set(null);
        this.error.set(err?.error?.error?.message ?? 'Failed to check channel health.');
      },
    });
  }

  syncChannel(channelId: string): void {
    this.syncingId.set(channelId);
    this.error.set('');
    this.notice.set('');
    this.api.syncChannelMessages(channelId).subscribe({
      next: (res) => {
        this.syncingId.set(null);
        this.notice.set(
          `Fetched ${res.fetchedConversations} conversation(s), ${res.importedMessages} new message(s), planned ${res.plannedOrders} order(s).`,
        );
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.syncingId.set(null);
        this.error.set(err?.error?.error?.message ?? 'Failed to fetch from Facebook Messenger.');
      },
    });
  }

  buildAbsoluteUrl(path: string): string {
    const origin = this.doc.location?.origin;
    return origin ? `${origin}${path}` : path;
  }

  copyUrl(text: string): void {
    const clip = this.doc.defaultView?.navigator?.clipboard;
    if (clip && typeof clip.writeText === 'function') {
      void clip.writeText(text);
    }
    this.notice.set('Copied to clipboard.');
  }
}
