import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { environment } from '../../../../environments/environment';
import type { Site } from '../../../core/models/cms.models';
import { CmsApiService, type TenantUserItem } from '../../../core/services/cms-api.service';
import type {
  FcCourierStatus,
  FcProduct,
  FcQuickReply,
  FcShop,
  FcShopMember,
} from '../fc.models';
import { FcApiService } from '../services/fc-api.service';

@Component({
  selector: 'app-fc-settings',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'fc.settingsTitle' | t }}</h1>
        <p class="muted">{{ 'fc.settingsSubtitle' | t }}</p>
      </div>
      <a class="studio-btn" routerLink="/admin/fc">{{ 'fc.backToOverview' | t }}</a>
    </div>

    @if (loading()) {
      <div class="studio-card">{{ 'fc.loading' | t }}</div>
    } @else if (notConfigured()) {
      <div class="studio-card empty-card">
        <p>{{ 'fc.notSetupBody' | t }}</p>
        <a class="studio-btn studio-btn-primary" routerLink="/admin/fc/onboarding">
          {{ 'fc.startSetup' | t }}
        </a>
      </div>
    } @else {
      @if (notice()) {
        <div class="studio-card success-banner">{{ notice() }}</div>
      }
      @if (error()) {
        <div class="studio-card error-banner">{{ error() }}</div>
      }

      <div class="sections">
        <form class="studio-card card-stack" [formGroup]="shopForm" (ngSubmit)="saveShop()">
          <h2>{{ 'fc.shopDefaultsHeading' | t }}</h2>
          <div class="field">
            <label for="cfg-shop-name">{{ 'fc.shopName' | t }}</label>
            <input id="cfg-shop-name" class="studio-input" formControlName="name" type="text" />
          </div>
          <div class="field">
            <label for="cfg-site-id">{{ 'fc.bindSiteLabel' | t }}</label>
            <select id="cfg-site-id" class="studio-select" formControlName="siteId">
              <option value="">{{ 'fc.noSiteBound' | t }}</option>
              @for (site of sites(); track site.id) {
                <option [value]="site.id">{{ site.title }}</option>
              }
            </select>
          </div>
          <div class="row-3">
            <div class="field">
              <label for="cfg-dhaka">{{ 'fc.dhakaFee' | t }}</label>
              <input id="cfg-dhaka" class="studio-input" formControlName="dhakaFeeBdt" type="number" />
            </div>
            <div class="field">
              <label for="cfg-outside">{{ 'fc.outsideFee' | t }}</label>
              <input
                id="cfg-outside"
                class="studio-input"
                formControlName="outsideFeeBdt"
                type="number"
              />
            </div>
            <div class="field">
              <label for="cfg-dup">{{ 'fc.dupWindowHours' | t }}</label>
              <input
                id="cfg-dup"
                class="studio-input"
                formControlName="dupWindowHours"
                type="number"
              />
            </div>
          </div>
          <div>
            <button
              class="studio-btn studio-btn-primary"
              type="submit"
              [disabled]="savingShop() || shopForm.invalid"
            >
              {{ 'fc.saveChanges' | t }}
            </button>
          </div>
        </form>

        <form class="studio-card card-stack" [formGroup]="courierForm" (ngSubmit)="saveCourier()">
          <div class="row-between">
            <h2>{{ 'fc.steadfastVaultHeading' | t }}</h2>
            @if (courier(); as c) {
              <span class="badge" [class.badge-published]="c.isConfigured && c.isValid">
                {{
                  c.isConfigured
                    ? c.isValid
                      ? 'Configured'
                      : 'Auth Locked'
                    : 'Not Configured'
                }}
              </span>
            }
          </div>
          <p class="muted small">{{ 'fc.steadfastHint' | t }}</p>
          <div class="row-2">
            <div class="field">
              <label for="sf-api-key">Steadfast Api-Key</label>
              <input
                id="sf-api-key"
                class="studio-input"
                formControlName="apiKey"
                type="password"
                autocomplete="off"
              />
            </div>
            <div class="field">
              <label for="sf-secret-key">Steadfast Secret-Key</label>
              <input
                id="sf-secret-key"
                class="studio-input"
                formControlName="secretKey"
                type="password"
                autocomplete="off"
              />
            </div>
          </div>
          <div class="row-actions">
            <button
              class="studio-btn studio-btn-primary"
              type="submit"
              [disabled]="savingCourier() || courierForm.invalid"
            >
              {{ 'fc.saveCourierBtn' | t }}
            </button>
            <button
              class="studio-btn"
              type="button"
              [disabled]="!courier()?.isConfigured || rotatingToken()"
              (click)="rotateWebhook()"
            >
              {{ 'fc.generateWebhookBtn' | t }}
            </button>
          </div>

          @if (generatedWebhook(); as wh) {
            <div class="webhook-box">
              <div><strong>Full Webhook URL:</strong> {{ buildFullWebhookUrl(wh.webhookPath) }}</div>
              <div><strong>Bearer Token (copy once):</strong> {{ wh.bearerToken }}</div>
              <div class="row-actions" style="margin-top: 8px;">
                <button
                  type="button"
                  class="studio-btn"
                  (click)="copyText(buildFullWebhookUrl(wh.webhookPath))"
                >
                  {{ 'fc.copyUrlBtn' | t }}
                </button>
                <button type="button" class="studio-btn" (click)="copyText(wh.bearerToken)">
                  {{ 'fc.copyTokenBtn' | t }}
                </button>
              </div>
            </div>
          }

          <div>
            <button
              type="button"
              class="studio-btn"
              (click)="webhookGuideOpen.set(!webhookGuideOpen())"
            >
              {{ 'fc.webhookGuideToggle' | t }}
            </button>
          </div>
          @if (webhookGuideOpen()) {
            <div class="webhook-box" style="font-family: inherit;">
              <div>{{ 'fc.webhookGuideStep1' | t }}</div>
              <div>{{ 'fc.webhookGuideStep2' | t }}</div>
              <div>{{ 'fc.webhookGuideStep3' | t }}</div>
            </div>
          }
        </form>

        <div class="studio-card card-stack">
          <h2>{{ 'fc.teamHeading' | t }}</h2>
          <form class="row-3" [formGroup]="memberForm" (ngSubmit)="saveMember()">
            <div class="field">
              <label for="fc-user-select">{{ 'fc.workspaceUserLabel' | t }}</label>
              <select id="fc-user-select" class="studio-select" formControlName="cmsUserId">
                <option value="">-- Select user --</option>
                @for (u of tenantUsers(); track u.id) {
                  <option [value]="u.id">{{ u.email }} ({{ u.role }})</option>
                }
              </select>
            </div>
            <div class="field">
              <label for="fc-member-name">{{ 'fc.displayNameLabel' | t }}</label>
              <input
                id="fc-member-name"
                class="studio-input"
                formControlName="displayName"
                type="text"
              />
            </div>
            <div class="field">
              <label for="fc-member-role">{{ 'fc.roleLabel' | t }}</label>
              <select id="fc-member-role" class="studio-select" formControlName="role">
                <option value="moderator">Moderator</option>
                <option value="owner">Owner</option>
              </select>
            </div>
            <div>
              <button
                class="studio-btn studio-btn-primary"
                type="submit"
                [disabled]="savingMember() || memberForm.invalid"
              >
                {{ 'fc.assignMemberBtn' | t }}
              </button>
            </div>
          </form>

          @if (members().length > 0) {
            <table class="member-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                @for (m of members(); track m.id) {
                  <tr>
                    <td>{{ m.displayName }}</td>
                    <td>{{ m.role }}</td>
                    <td>{{ m.isActive ? 'Active' : 'Inactive' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          }
        </div>

        <div class="studio-card card-stack">
          <h2>{{ 'fc.catalogHeading' | t }}</h2>
          <form class="row-3" [formGroup]="productForm" (ngSubmit)="addProduct()">
            <div class="field">
              <label for="prod-sku">SKU (optional)</label>
              <input id="prod-sku" class="studio-input" formControlName="sku" type="text" />
            </div>
            <div class="field">
              <label for="prod-name">Product Name</label>
              <input id="prod-name" class="studio-input" formControlName="name" type="text" />
            </div>
            <div class="field">
              <label for="prod-price">Unit Price (BDT)</label>
              <input
                id="prod-price"
                class="studio-input"
                formControlName="unitPriceBdt"
                type="number"
              />
            </div>
            <div>
              <button
                class="studio-btn studio-btn-primary"
                type="submit"
                [disabled]="productForm.invalid"
              >
                Add Product
              </button>
            </div>
          </form>
          @if (products().length > 0) {
            <table class="member-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Name</th>
                  <th>Price</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                @for (p of products(); track p.id) {
                  <tr>
                    <td>{{ p.sku || '—' }}</td>
                    <td>{{ p.name }}</td>
                    <td>৳{{ p.unitPriceBdt }}</td>
                    <td>
                      <button type="button" class="studio-btn" (click)="removeProduct(p.id)">
                        Delete
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }
        </div>

        <div class="studio-card card-stack">
          <h2>{{ 'fc.quickRepliesHeading' | t }}</h2>
          <form class="row-3" [formGroup]="quickReplyForm" (ngSubmit)="addQuickReply()">
            <div class="field">
              <label for="qr-shortcut">Shortcut</label>
              <input id="qr-shortcut" class="studio-input" formControlName="shortcut" type="text" />
            </div>
            <div class="field">
              <label for="qr-title">Title</label>
              <input id="qr-title" class="studio-input" formControlName="title" type="text" />
            </div>
            <div class="field">
              <label for="qr-body">Message Body</label>
              <input id="qr-body" class="studio-input" formControlName="body" type="text" />
            </div>
            <div>
              <button
                class="studio-btn studio-btn-primary"
                type="submit"
                [disabled]="quickReplyForm.invalid"
              >
                Save Quick Reply
              </button>
            </div>
          </form>
          @if (quickReplies().length > 0) {
            <table class="member-table">
              <thead>
                <tr>
                  <th>Shortcut</th>
                  <th>Title</th>
                  <th>Body</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                @for (q of quickReplies(); track q.id) {
                  <tr>
                    <td>/{{ q.shortcut }}</td>
                    <td>{{ q.title }}</td>
                    <td>{{ q.body }}</td>
                    <td>
                      <button type="button" class="studio-btn" (click)="removeQuickReply(q.id)">
                        Delete
                      </button>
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
      .page-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        margin-bottom: 16px;
      }
      .muted {
        color: var(--ink-muted);
      }
      .small {
        font-size: 12px;
      }
      .sections {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .card-stack {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .field {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .row-2 {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 12px;
      }
      .row-3 {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 12px;
        align-items: end;
      }
      .row-between {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .row-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
      .webhook-box {
        background: var(--bg-subtle);
        border: 1px solid var(--border-hairline);
        border-radius: var(--radius-md);
        padding: 10px 12px;
        font-family: monospace;
        font-size: 12px;
        word-break: break-all;
      }
      .member-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
      }
      .member-table th,
      .member-table td {
        text-align: left;
        padding: 8px;
        border-bottom: 1px solid var(--border-hairline);
      }
      .success-banner {
        color: #166534;
        border-color: #bbf7d0;
        margin-bottom: 12px;
      }
      .error-banner {
        color: #b91c1c;
        border-color: #fecaca;
        margin-bottom: 12px;
      }
    `,
  ],
})
export class FcSettingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly fcApi = inject(FcApiService);
  private readonly cmsApi = inject(CmsApiService);
  private readonly document = inject(DOCUMENT);

  readonly loading = signal(true);
  readonly notConfigured = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly shop = signal<FcShop | null>(null);
  readonly courier = signal<FcCourierStatus | null>(null);
  readonly members = signal<FcShopMember[]>([]);
  readonly products = signal<FcProduct[]>([]);
  readonly quickReplies = signal<FcQuickReply[]>([]);
  readonly sites = signal<Site[]>([]);
  readonly tenantUsers = signal<TenantUserItem[]>([]);
  readonly generatedWebhook = signal<{ webhookPath: string; bearerToken: string } | null>(null);
  readonly webhookGuideOpen = signal(false);

  readonly savingShop = signal(false);
  readonly savingCourier = signal(false);
  readonly rotatingToken = signal(false);
  readonly savingMember = signal(false);

  readonly shopForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    siteId: [''],
    dhakaFeeBdt: [70, [Validators.required, Validators.min(0), Validators.max(2000)]],
    outsideFeeBdt: [130, [Validators.required, Validators.min(0), Validators.max(5000)]],
    dupWindowHours: [48, [Validators.required, Validators.min(1), Validators.max(720)]],
  });

  readonly courierForm = this.fb.nonNullable.group({
    apiKey: ['', [Validators.required, Validators.minLength(4)]],
    secretKey: ['', [Validators.required, Validators.minLength(4)]],
  });

  readonly memberForm = this.fb.nonNullable.group({
    cmsUserId: ['', [Validators.required]],
    displayName: [''],
    role: ['moderator' as 'owner' | 'moderator', [Validators.required]],
  });

  readonly productForm = this.fb.nonNullable.group({
    sku: [''],
    name: ['', [Validators.required]],
    unitPriceBdt: [500, [Validators.required, Validators.min(1)]],
  });

  readonly quickReplyForm = this.fb.nonNullable.group({
    shortcut: ['', [Validators.required]],
    title: ['', [Validators.required]],
    body: ['', [Validators.required]],
  });

  ngOnInit(): void {
    this.fcApi.getMyShop().subscribe({
      next: (overview) => {
        this.shop.set(overview.shop);
        this.courier.set(overview.courier);
        this.shopForm.patchValue({
          name: overview.shop.name,
          siteId: overview.shop.siteId ?? '',
          dhakaFeeBdt: overview.shop.dhakaFeeBdt,
          outsideFeeBdt: overview.shop.outsideFeeBdt,
          dupWindowHours: overview.shop.dupWindowHours,
        });
        this.loading.set(false);
        this.loadSupportData();
      },
      error: (err: { status?: number; error?: { error?: { message?: string } } }) => {
        this.loading.set(false);
        if (err.status === 404) {
          this.notConfigured.set(true);
          return;
        }
        this.error.set(err.error?.error?.message ?? 'Failed to load F-Commerce settings');
      },
    });
  }

  private loadSupportData(): void {
    this.fcApi.listTeamMembers().subscribe({
      next: (list) => this.members.set(list),
      error: () => this.members.set([]),
    });
    this.cmsApi.listSites(1, 50).subscribe({
      next: (res) => this.sites.set(res.items),
      error: () => this.sites.set([]),
    });
    this.cmsApi.listUsers().subscribe({
      next: (res) => this.tenantUsers.set(res.items),
      error: () => this.tenantUsers.set([]),
    });
    this.fcApi.listProducts?.().subscribe({
      next: (list) => this.products.set(list),
      error: () => this.products.set([]),
    });
    this.fcApi.listQuickReplies?.().subscribe({
      next: (list) => this.quickReplies.set(list),
      error: () => this.quickReplies.set([]),
    });
  }

  saveShop(): void {
    if (this.shopForm.invalid || this.savingShop()) {
      return;
    }
    this.savingShop.set(true);
    this.error.set(null);
    this.notice.set(null);
    const val = this.shopForm.getRawValue();
    this.fcApi
      .updateShop({
        name: val.name.trim(),
        siteId: val.siteId ? val.siteId : null,
        dhakaFeeBdt: Number(val.dhakaFeeBdt),
        outsideFeeBdt: Number(val.outsideFeeBdt),
        dupWindowHours: Number(val.dupWindowHours),
      })
      .subscribe({
        next: (updated) => {
          this.shop.set(updated);
          this.savingShop.set(false);
          this.notice.set('Shop defaults updated.');
        },
        error: (err: { error?: { error?: { message?: string } } }) => {
          this.savingShop.set(false);
          this.error.set(err.error?.error?.message ?? 'Could not update shop settings');
        },
      });
  }

  saveCourier(): void {
    if (this.courierForm.invalid || this.savingCourier()) {
      return;
    }
    this.savingCourier.set(true);
    this.error.set(null);
    this.notice.set(null);
    const val = this.courierForm.getRawValue();
    this.fcApi
      .saveSteadfastCredentials({
        apiKey: val.apiKey.trim(),
        secretKey: val.secretKey.trim(),
      })
      .subscribe({
        next: (status) => {
          this.courier.set(status);
          this.courierForm.reset();
          this.savingCourier.set(false);
          this.notice.set('Steadfast API credentials encrypted and saved.');
        },
        error: (err: { error?: { error?: { message?: string } } }) => {
          this.savingCourier.set(false);
          this.error.set(err.error?.error?.message ?? 'Could not save Steadfast credentials');
        },
      });
  }

  rotateWebhook(): void {
    if (this.rotatingToken()) {
      return;
    }
    this.rotatingToken.set(true);
    this.error.set(null);
    this.fcApi.generateWebhookToken().subscribe({
      next: (res) => {
        this.courier.set(res.courier);
        this.generatedWebhook.set({
          webhookPath: res.webhookPath,
          bearerToken: res.bearerToken,
        });
        this.rotatingToken.set(false);
        this.notice.set('Webhook Bearer token rotated.');
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.rotatingToken.set(false);
        this.error.set(err.error?.error?.message ?? 'Could not generate webhook token');
      },
    });
  }

  saveMember(): void {
    if (this.memberForm.invalid || this.savingMember()) {
      return;
    }
    this.savingMember.set(true);
    this.error.set(null);
    const val = this.memberForm.getRawValue();
    this.fcApi
      .upsertTeamMember({
        cmsUserId: val.cmsUserId,
        displayName: val.displayName.trim() ? val.displayName.trim() : undefined,
        role: val.role,
        isActive: true,
      })
      .subscribe({
        next: () => {
          this.savingMember.set(false);
          this.memberForm.reset({ cmsUserId: '', displayName: '', role: 'moderator' });
          this.notice.set('Team member updated.');
          this.fcApi.listTeamMembers().subscribe({
            next: (list) => this.members.set(list),
          });
        },
        error: (err: { error?: { error?: { message?: string } } }) => {
          this.savingMember.set(false);
          this.error.set(err.error?.error?.message ?? 'Could not assign team member');
        },
      });
  }

  buildFullWebhookUrl(webhookPath: string): string {
    const apiBase = environment.apiBaseUrl;
    if (apiBase.startsWith('http://') || apiBase.startsWith('https://')) {
      const origin = new URL(apiBase).origin;
      return `${origin}${webhookPath}`;
    }
    const locOrigin = this.document.location?.origin;
    return locOrigin ? `${locOrigin}${webhookPath}` : webhookPath;
  }

  copyText(text: string): void {
    const clip = this.document.defaultView?.navigator?.clipboard;
    if (clip && typeof clip.writeText === 'function') {
      void clip.writeText(text);
    }
    this.notice.set('Copied to clipboard.');
  }

  addProduct(): void {
    if (this.productForm.invalid) return;
    const val = this.productForm.getRawValue();
    this.fcApi
      .createProduct({
        sku: val.sku.trim() || null,
        name: val.name.trim(),
        unitPriceBdt: Number(val.unitPriceBdt),
      })
      .subscribe({
        next: (created) => {
          this.products.update((list) => [...list, created]);
          this.productForm.reset({ sku: '', name: '', unitPriceBdt: 500 });
        },
      });
  }

  removeProduct(id: string): void {
    this.fcApi.deleteProduct(id).subscribe({
      next: () => this.products.update((list) => list.filter((p) => p.id !== id)),
    });
  }

  addQuickReply(): void {
    if (this.quickReplyForm.invalid) return;
    const val = this.quickReplyForm.getRawValue();
    this.fcApi
      .upsertQuickReply({
        shortcut: val.shortcut.trim(),
        title: val.title.trim(),
        body: val.body.trim(),
      })
      .subscribe({
        next: (saved) => {
          this.quickReplies.update((list) => [
            ...list.filter((q) => q.id !== saved.id),
            saved,
          ]);
          this.quickReplyForm.reset({ shortcut: '', title: '', body: '' });
        },
      });
  }

  removeQuickReply(id: string): void {
    this.fcApi.deleteQuickReply(id).subscribe({
      next: () => this.quickReplies.update((list) => list.filter((q) => q.id !== id)),
    });
  }
}
