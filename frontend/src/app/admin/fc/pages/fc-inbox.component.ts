import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { RiskBadgeComponent } from '../components/risk-badge.component';
import type {
  FcAiExtraction,
  FcConversation,
  FcConversationStatus,
  FcDeliveryZone,
  FcMessage,
  FcOrder,
  FcQuickReply,
  FcRiskEvaluation,
} from '../fc.models';
import { FcApiService } from '../services/fc-api.service';

@Component({
  selector: 'app-fc-inbox',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, TranslatePipe, RiskBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'fc.inboxTitle' | t }}</h1>
        <p class="muted">{{ 'fc.inboxSubtitle' | t }}</p>
      </div>
      <div class="head-actions">
        <button
          type="button"
          class="studio-btn studio-btn-primary"
          [disabled]="syncingFb()"
          (click)="syncFromMeta()"
        >
          {{ syncingFb() ? 'Fetching...' : ('fc.syncFbBtn' | t) }}
        </button>
        <a class="studio-btn" routerLink="/admin/fc/orders">{{ 'fc.nav.orders' | t }}</a>
        <a class="studio-btn" routerLink="/admin/fc/channels">{{ 'fc.nav.channels' | t }}</a>
      </div>
    </div>

    @if (notice()) {
      <div class="studio-card success-banner">{{ notice() }}</div>
    }
    @if (error()) {
      <div class="studio-card error-banner">{{ error() }}</div>
    }

    <div class="inbox-grid">
      <!-- Left: Conversations -->
      <div class="studio-card pane-col">
        <div class="filter-stack">
          <label class="sr-only" for="inbox-search">Search conversations</label>
          <input
            id="inbox-search"
            class="studio-input"
            type="text"
            [ngModel]="searchText()"
            (ngModelChange)="searchText.set($event)"
            placeholder="Search customer or preview..."
          />
          <div class="filter-row">
            <select
              class="studio-select"
              aria-label="Conversation status filter"
              [ngModel]="statusFilter()"
              (ngModelChange)="statusFilter.set($event); loadConversations()"
            >
              <option value="">All Status</option>
              <option value="open">Open</option>
              <option value="order_ready">Order Ready</option>
              <option value="ordered">Ordered</option>
              <option value="resolved">Resolved</option>
            </select>
            <button type="button" class="studio-btn" (click)="loadConversations()">Refresh</button>
          </div>
        </div>

        @if (loadingList()) {
          <p class="muted">{{ 'fc.loading' | t }}</p>
        } @else if (conversations().length === 0) {
          <p class="muted small">{{ 'fc.noConversations' | t }}</p>
        } @else {
          <div class="thread-list">
            @for (c of conversations(); track c.id) {
              <button
                type="button"
                class="thread-item"
                [class.selected]="selectedConvo()?.id === c.id"
                (click)="selectConversation(c.id)"
              >
                <div class="row-between">
                  <strong>{{ c.customerName || c.senderPsid }}</strong>
                  <span class="pill">{{ c.platform }}</span>
                </div>
                <div class="small muted preview">{{ c.lastMessagePreview || '—' }}</div>
                <div class="row-between small muted">
                  <span>{{ c.status }}</span>
                  @if (c.unreadCount > 0) {
                    <span class="unread-badge">{{ c.unreadCount }}</span>
                  }
                </div>
              </button>
            }
          </div>
        }
      </div>

      <!-- Center: Messages & Reply -->
      <div class="studio-card pane-col">
        @if (!selectedConvo()) {
          <p class="muted">{{ 'fc.selectConversationHint' | t }}</p>
        } @else {
          <div class="row-between convo-header">
            <div>
              <strong>{{ selectedConvo()!.customerName || selectedConvo()!.senderPsid }}</strong>
              <span class="small muted">
                · 24h Window:
                {{ isWindowActive(selectedConvo()!) ? 'Active' : 'Expired' }}
              </span>
            </div>
            <select
              class="studio-select"
              aria-label="Update conversation status"
              [ngModel]="selectedConvo()!.status"
              (ngModelChange)="changeStatus($event)"
            >
              <option value="open">open</option>
              <option value="order_ready">order_ready</option>
              <option value="ordered">ordered</option>
              <option value="resolved">resolved</option>
            </select>
          </div>

          <div class="messages-box">
            @for (m of messages(); track m.id) {
              <div class="msg-bubble" [class.outbound]="m.direction === 'outbound'">
                <div class="msg-meta small muted">
                  {{ m.senderType }} · {{ m.createdAt | date: 'shortTime' }}
                </div>
                <div>{{ m.body }}</div>
              </div>
            }
          </div>

          @if (quickReplies().length > 0) {
            <div class="qr-row">
              @for (qr of quickReplies(); track qr.id) {
                <button type="button" class="studio-btn small" (click)="replyText.set(qr.body)">
                  /{{ qr.shortcut }}
                </button>
              }
            </div>
          }

          <div class="reply-box">
            <label class="sr-only" for="inbox-reply">Reply message</label>
            <textarea
              id="inbox-reply"
              class="studio-input"
              rows="2"
              [ngModel]="replyText()"
              (ngModelChange)="replyText.set($event)"
              placeholder="Write reply to customer..."
            ></textarea>
            <div class="row-between">
              <label class="small check-inline">
                <input
                  type="checkbox"
                  [ngModel]="useHumanAgentTag()"
                  (ngModelChange)="useHumanAgentTag.set($event)"
                />
                Use HUMAN_AGENT tag (if 24h expired)
              </label>
              <button
                type="button"
                class="studio-btn studio-btn-primary"
                [disabled]="sendingReply() || !replyText().trim()"
                (click)="sendReply()"
              >
                {{ sendingReply() ? 'Sending...' : ('fc.sendReplyBtn' | t) }}
              </button>
            </div>
          </div>
        }
      </div>

      <!-- Right: AI Extraction, Steadfast Fraud Check & 1-Click Order -->
      <div class="studio-card pane-col">
        <div class="row-between">
          <h2>{{ 'fc.aiPanelTitle' | t }}</h2>
          <button
            type="button"
            class="studio-btn studio-btn-primary"
            [disabled]="!selectedConvo() || runningAi()"
            (click)="runAiCheck()"
          >
            {{ runningAi() ? 'Checking...' : ('fc.runAiCheckBtn' | t) }}
          </button>
        </div>

        @if (latestExtraction(); as ext) {
          <div class="ai-summary small">
            <div class="row-between" style="margin-bottom: 4px;">
              <span class="pill" [class.pill-order]="isExtractionOrderData(ext)">
                {{
                  isExtractionOrderData(ext)
                    ? ('fc.orderDataBadge' | t)
                    : ('fc.notOrderDataBadge' | t)
                }}
              </span>
              <span>{{ ((ext.aiConfidence ?? 0) * 100).toFixed(0) }}%</span>
            </div>
            <div>
              <strong>Intent:</strong> {{ ext.buyerIntent || 'other' }}
            </div>
            @if (ext.missingFields && ext.missingFields.length > 0) {
              <div class="missing-warn">Missing: {{ ext.missingFields.join(', ') }}</div>
            }
          </div>
        }

        @if (plannedOrder(); as po) {
          <div class="studio-card small" style="padding: 8px; border-color: #93c5fd;">
            <strong>{{ 'fc.plannedOrderBanner' | t }}</strong>
            <div>{{ po.invoiceCode }} · Status: <strong>{{ po.status }}</strong></div>
          </div>
        }

        @if (riskResult(); as r) {
          <div class="risk-box">
            <div class="row-between">
              <app-fc-risk-badge [level]="r.riskLevel" />
              @if (r.score !== null) {
                <span class="small">Score: {{ r.score }}</span>
              }
            </div>
            @if (r.reasons && r.reasons.length > 0) {
              <ul class="small muted reason-list">
                @for (reason of r.reasons; track reason) {
                  <li>{{ reason }}</li>
                }
              </ul>
            }
          </div>
        }

        <div class="order-form">
          <div class="field">
            <label for="ai-name">Recipient Name</label>
            <input
              id="ai-name"
              class="studio-input"
              type="text"
              [ngModel]="orderName()"
              (ngModelChange)="orderName.set($event)"
            />
          </div>
          <div class="field">
            <label for="ai-phone">Phone (01XXXXXXXXX)</label>
            <div class="row-inline">
              <input
                id="ai-phone"
                class="studio-input"
                type="text"
                [ngModel]="orderPhone()"
                (ngModelChange)="orderPhone.set($event)"
              />
              <button
                type="button"
                class="studio-btn"
                [disabled]="!orderPhone().trim()"
                (click)="checkFraud()"
              >
                Risk
              </button>
            </div>
          </div>
          <div class="field">
            <label for="ai-email">Email (optional)</label>
            <input
              id="ai-email"
              class="studio-input"
              type="email"
              [ngModel]="orderEmail()"
              (ngModelChange)="orderEmail.set($event)"
            />
          </div>
          <div class="field">
            <label for="ai-zone">Delivery Zone</label>
            <select
              id="ai-zone"
              class="studio-select"
              [ngModel]="orderZone()"
              (ngModelChange)="orderZone.set($event)"
            >
              <option value="dhaka">Dhaka</option>
              <option value="outside">Outside Dhaka</option>
            </select>
          </div>
          <div class="field">
            <label for="ai-district">District</label>
            <input
              id="ai-district"
              class="studio-input"
              type="text"
              [ngModel]="orderDistrict()"
              (ngModelChange)="orderDistrict.set($event)"
            />
          </div>
          <div class="field">
            <label for="ai-address">Address</label>
            <textarea
              id="ai-address"
              class="studio-input"
              rows="2"
              [ngModel]="orderAddress()"
              (ngModelChange)="orderAddress.set($event)"
            ></textarea>
          </div>
          <div class="row-2">
            <div class="field">
              <label for="ai-item">Item</label>
              <input
                id="ai-item"
                class="studio-input"
                type="text"
                [ngModel]="itemName()"
                (ngModelChange)="itemName.set($event)"
              />
            </div>
            <div class="field">
              <label for="ai-price">Price (BDT)</label>
              <input
                id="ai-price"
                class="studio-input"
                type="number"
                [ngModel]="itemPrice()"
                (ngModelChange)="itemPrice.set(+$event)"
              />
            </div>
          </div>
          <button
            type="button"
            class="studio-btn studio-btn-primary"
            [disabled]="!selectedConvo() || placingOrder()"
            (click)="placeAndBookOrder()"
          >
            {{ placingOrder() ? 'Placing...' : ('fc.placeAndBookBtn' | t) }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .page-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 16px; }
      .head-actions { display: flex; gap: 8px; }
      .inbox-grid { display: grid; grid-template-columns: 280px 1fr 330px; gap: 14px; align-items: start; }
      @media (max-width: 1100px) { .inbox-grid { grid-template-columns: 1fr; } }
      .pane-col { display: grid; gap: 10px; }
      .filter-stack { display: grid; gap: 8px; }
      .filter-row { display: flex; gap: 6px; }
      .thread-list { display: grid; gap: 6px; max-height: 540px; overflow-y: auto; }
      .thread-item { text-align: left; padding: 10px; border: 1px solid #e2e8f0; border-radius: 8px; background: #fff; cursor: pointer; display: grid; gap: 4px; }
      .thread-item.selected { border-color: #2563eb; background: #eff6ff; }
      .preview { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .pill { font-size: 0.72rem; padding: 2px 6px; border-radius: 999px; background: #e2e8f0; }
      .pill-order { background: #dcfce7; color: #166534; }
      .unread-badge { background: #2563eb; color: #fff; border-radius: 999px; padding: 1px 6px; font-size: 0.75rem; }
      .convo-header { padding-bottom: 8px; border-bottom: 1px solid #e2e8f0; }
      .messages-box { display: grid; gap: 8px; max-height: 400px; overflow-y: auto; padding: 4px 0; }
      .msg-bubble { padding: 8px 10px; border-radius: 8px; background: #f1f5f9; max-width: 86%; }
      .msg-bubble.outbound { justify-self: end; background: #dbeafe; }
      .qr-row { display: flex; gap: 6px; flex-wrap: wrap; }
      .reply-box { display: grid; gap: 8px; }
      .check-inline { display: flex; align-items: center; gap: 6px; }
      .ai-summary { padding: 8px; background: #f8fafc; border-radius: 6px; border: 1px solid #e2e8f0; }
      .missing-warn { color: #b45309; margin-top: 4px; }
      .risk-box { padding: 8px; border: 1px solid #e2e8f0; border-radius: 6px; display: grid; gap: 6px; }
      .reason-list { margin: 0; padding-left: 16px; }
      .order-form { display: grid; gap: 8px; }
      .field { display: grid; gap: 3px; }
      .row-between { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
      .row-inline { display: flex; gap: 6px; }
      .row-2 { display: grid; grid-template-columns: 1fr 110px; gap: 8px; }
      .small { font-size: 0.82rem; }
      .success-banner { border-left: 4px solid #16a34a; color: #166534; margin-bottom: 12px; }
      .error-banner { border-left: 4px solid #dc2626; color: #991b1b; margin-bottom: 12px; }
      .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
    `,
  ],
})
export class FcInboxComponent implements OnInit {
  private readonly api = inject(FcApiService);

  readonly loadingList = signal(true);
  readonly syncingFb = signal(false);
  readonly sendingReply = signal(false);
  readonly runningAi = signal(false);
  readonly placingOrder = signal(false);
  readonly notice = signal('');
  readonly error = signal('');

  readonly searchText = signal('');
  readonly statusFilter = signal<FcConversationStatus | ''>('');
  readonly conversations = signal<FcConversation[]>([]);
  readonly selectedConvo = signal<FcConversation | null>(null);
  readonly messages = signal<FcMessage[]>([]);
  readonly latestExtraction = signal<FcAiExtraction | null>(null);
  readonly isOrderDataSignal = signal<boolean | null>(null);
  readonly plannedOrder = signal<FcOrder | null>(null);
  readonly quickReplies = signal<FcQuickReply[]>([]);
  readonly riskResult = signal<FcRiskEvaluation | null>(null);

  readonly replyText = signal('');
  readonly useHumanAgentTag = signal(false);

  readonly orderName = signal('');
  readonly orderPhone = signal('');
  readonly orderEmail = signal('');
  readonly orderZone = signal<FcDeliveryZone>('outside');
  readonly orderDistrict = signal('');
  readonly orderAddress = signal('');
  readonly itemName = signal('Order Item');
  readonly itemPrice = signal(0);

  ngOnInit(): void {
    this.loadConversations();
    this.api.listQuickReplies().subscribe({
      next: (list) => this.quickReplies.set(list),
      error: () => {},
    });
  }

  loadConversations(): void {
    this.loadingList.set(true);
    const status = this.statusFilter();
    this.api
      .listConversations({
        status: status || undefined,
        q: this.searchText().trim() || undefined,
      })
      .subscribe({
        next: (list) => {
          this.conversations.set(list);
          this.loadingList.set(false);
        },
        error: () => {
          this.loadingList.set(false);
        },
      });
  }

  selectConversation(conversationId: string): void {
    this.error.set('');
    this.notice.set('');
    this.riskResult.set(null);
    this.isOrderDataSignal.set(null);
    this.plannedOrder.set(null);
    this.api.getConversationDetail(conversationId).subscribe({
      next: (detail) => {
        this.selectedConvo.set(detail.conversation);
        this.messages.set(detail.messages);
        const latest = detail.extractions[0] ?? null;
        this.latestExtraction.set(latest);
        if (latest) {
          this.applyExtractionToForm(latest);
        }
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.error.set(err?.error?.error?.message ?? 'Failed to open conversation.');
      },
    });
  }

  isWindowActive(c: FcConversation): boolean {
    return Boolean(c.windowExpiresAt && new Date(c.windowExpiresAt).getTime() > Date.now());
  }

  changeStatus(status: FcConversationStatus): void {
    const convo = this.selectedConvo();
    if (!convo) return;
    this.api.updateConversationStatus(convo.id, { status }).subscribe({
      next: (updated) => {
        this.selectedConvo.set(updated);
        this.conversations.update((list) => list.map((c) => (c.id === updated.id ? updated : c)));
      },
    });
  }

  sendReply(): void {
    const convo = this.selectedConvo();
    const text = this.replyText().trim();
    if (!convo || !text) return;
    this.sendingReply.set(true);
    this.error.set('');
    this.api
      .replyConversation(convo.id, {
        text,
        useHumanAgentTag: this.useHumanAgentTag(),
      })
      .subscribe({
        next: (msg) => {
          this.sendingReply.set(false);
          this.replyText.set('');
          this.messages.update((list) => [...list, msg]);
        },
        error: (err: { error?: { error?: { message?: string } } }) => {
          this.sendingReply.set(false);
          this.error.set(err?.error?.error?.message ?? 'Failed to send reply.');
        },
      });
  }

  syncFromMeta(): void {
    if (!this.api.syncInboxAllChannels || this.syncingFb()) return;
    this.syncingFb.set(true);
    this.error.set('');
    this.notice.set('');
    this.api.syncInboxAllChannels().subscribe({
      next: (res) => {
        this.syncingFb.set(false);
        this.notice.set(
          `Synced ${res.channelsSynced} channel(s): fetched ${res.fetchedConversations} conversation(s), ${res.importedMessages} new message(s), planned ${res.plannedOrders} order(s).`,
        );
        this.loadConversations();
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.syncingFb.set(false);
        this.error.set(err?.error?.error?.message ?? 'Failed to fetch from Facebook Messenger.');
      },
    });
  }

  isExtractionOrderData(ext: FcAiExtraction): boolean {
    const explicit = this.isOrderDataSignal();
    if (explicit !== null) return explicit;
    return (
      ext.buyerIntent === 'confirming_order' ||
      ext.buyerIntent === 'providing_info' ||
      Boolean(ext.extractedPhone && (ext.extractedAddress || (ext.extractedItems?.length ?? 0) > 0))
    );
  }

  runAiCheck(): void {
    const convo = this.selectedConvo();
    if (!convo) return;
    this.runningAi.set(true);
    this.error.set('');
    this.api.runAiExtract({ conversationId: convo.id }).subscribe({
      next: (res) => {
        this.runningAi.set(false);
        this.latestExtraction.set(res.extraction);
        this.isOrderDataSignal.set(res.suggestion?.isOrderData ?? null);
        this.plannedOrder.set(res.autoOrder ?? null);
        this.applyExtractionToForm(res.extraction);
        if (res.risk) {
          this.riskResult.set(res.risk);
        }
      },
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.runningAi.set(false);
        this.error.set(err?.error?.error?.message ?? 'AI extraction failed.');
      },
    });
  }

  checkFraud(): void {
    const phone = this.orderPhone().trim();
    if (!phone) return;
    this.api.evaluateRisk(phone).subscribe({
      next: (r) => this.riskResult.set(r),
      error: (err: { error?: { error?: { message?: string } } }) => {
        this.error.set(err?.error?.error?.message ?? 'Risk check failed.');
      },
    });
  }

  placeAndBookOrder(): void {
    const convo = this.selectedConvo();
    if (!convo) return;
    this.placingOrder.set(true);
    this.error.set('');
    this.notice.set('');

    const ext = this.latestExtraction();
    const risk = this.riskResult();

    this.api
      .createOrder({
        recipientName: this.orderName().trim(),
        recipientPhone: this.orderPhone().trim(),
        recipientEmail: this.orderEmail().trim() || null,
        district: this.orderDistrict().trim() || null,
        recipientAddress: this.orderAddress().trim(),
        deliveryZone: this.orderZone(),
        items: [
          {
            name: this.itemName().trim() || 'Order Item',
            qty: 1,
            unitPriceBdt: Math.max(0, Math.round(this.itemPrice())),
          },
        ],
        conversationId: convo.id,
        aiExtractionId: ext?.id ?? null,
        placedVia: 'ai_assisted',
        aiConfidence: ext?.aiConfidence ?? null,
        fraudScoreSnapshot: risk?.score ?? null,
        riskLevelSnapshot: risk?.riskLevel ?? null,
        riskReasonsJson: risk?.reasons ?? null,
      })
      .subscribe({
        next: (created) => {
          this.api.bookOrder(created.order.id).subscribe({
            next: (booked) => {
              this.placingOrder.set(false);
              this.notice.set(
                `Order ${booked.order.invoiceCode} placed & booked (Track: ${booked.order.trackingCode || 'pending'}).`,
              );
              this.changeStatus('ordered');
            },
            error: (bookErr: { error?: { error?: { message?: string } } }) => {
              this.placingOrder.set(false);
              this.notice.set(
                `Order ${created.order.invoiceCode} saved as draft (${bookErr?.error?.error?.message ?? 'manual booking required'}).`,
              );
            },
          });
        },
        error: (err: { error?: { error?: { message?: string } } }) => {
          this.placingOrder.set(false);
          this.error.set(err?.error?.error?.message ?? 'Failed to create order.');
        },
      });
  }

  private applyExtractionToForm(ext: FcAiExtraction): void {
    if (ext.extractedName) this.orderName.set(ext.extractedName);
    if (ext.extractedPhone) this.orderPhone.set(ext.extractedPhone);
    if (ext.extractedEmail) this.orderEmail.set(ext.extractedEmail);
    if (ext.extractedDistrict) {
      this.orderDistrict.set(ext.extractedDistrict);
      this.orderZone.set(ext.extractedDistrict.toLowerCase() === 'dhaka' ? 'dhaka' : 'outside');
    }
    if (ext.extractedAddress) this.orderAddress.set(ext.extractedAddress);
    const firstItem = ext.extractedItems?.[0];
    if (firstItem) {
      this.itemName.set(firstItem.name);
      this.itemPrice.set(firstItem.unitPriceBdt);
    }
  }
}
