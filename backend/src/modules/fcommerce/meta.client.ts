import crypto from 'node:crypto';
import type { FcChannelPlatform, FcMessageType } from '../../db/types.js';
import { AppError } from '../../middleware/error-handler.js';

export type MetaFetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface MetaPageConnectionCandidate {
  pageId: string;
  pageName: string;
  pageToken: string;
  igAccountId: string | null;
  igUsername: string | null;
}

export interface ParsedMetaInboundEvent {
  pageId: string;
  platform: FcChannelPlatform;
  senderPsid: string;
  metaMid: string;
  messageType: FcMessageType;
  text: string | null;
  attachments: Array<Record<string, unknown>> | null;
  referral: Record<string, unknown> | null;
  timestampMs: number;
}

export interface FetchedMetaConversation {
  senderPsid: string;
  customerName: string | null;
  messages: Array<{
    metaMid: string;
    text: string;
    createdAt: Date;
  }>;
}

const RETIRED_META_TAGS = new Set([
  'POST_PURCHASE_UPDATE',
  'CONFIRMED_EVENT_UPDATE',
  'ACCOUNT_UPDATE',
]);

/** Verifies Meta `X-Hub-Signature-256` HMAC-SHA256 signature against the raw request buffer. */
export function verifyMetaSignature(
  rawBody: Buffer | undefined,
  signatureHeader: string | undefined,
  appSecret: string | undefined,
): boolean {
  if (!rawBody || !signatureHeader || !appSecret) {
    return false;
  }
  const match = /^sha256=([0-9a-fA-F]{64})$/.exec(signatureHeader.trim());
  if (!match?.[1]) {
    return false;
  }
  const expectedHex = crypto
    .createHmac('sha256', appSecret)
    .update(rawBody)
    .digest('hex');
  const actualBuf = Buffer.from(match[1].toLowerCase(), 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

/** Verifies and decodes a Meta `signed_request` payload using HMAC-SHA256. */
export function parseAndVerifyMetaSignedRequest(
  signedRequest: string | undefined,
  appSecret: string | undefined,
): Record<string, unknown> | null {
  if (!signedRequest || !appSecret) {
    return null;
  }
  const parts = signedRequest.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }
  const [encodedSig, encodedPayload] = parts;
  const fromBase64Url = (input: string): Buffer => {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    return Buffer.from(`${normalized}${pad}`, 'base64');
  };

  const sigBuf = fromBase64Url(encodedSig);
  const expectedBuf = crypto.createHmac('sha256', appSecret).update(encodedPayload).digest();
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(fromBase64Url(encodedPayload).toString('utf8')) as Record<
      string,
      unknown
    >;
    if (decoded['algorithm'] !== 'HMAC-SHA256') {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

/** Client for Meta Graph API (Page OAuth, Webhook subscription, and Messenger/IG replies). */
export class MetaGraphClient {
  private readonly graphBase: string;

  constructor(
    private readonly fetchImpl: MetaFetchLike = fetch,
    graphVersion = 'v21.0',
  ) {
    this.graphBase = `https://graph.facebook.com/${graphVersion}`;
  }

  buildOAuthUrl(params: { appId: string; redirectUri: string; state: string }): string {
    const url = new URL(`https://www.facebook.com/${this.extractVersion()}/dialog/oauth`);
    url.searchParams.set('client_id', params.appId);
    url.searchParams.set('redirect_uri', params.redirectUri);
    url.searchParams.set('state', params.state);
    url.searchParams.set(
      'scope',
      'pages_messaging,pages_manage_metadata,pages_show_list,instagram_basic,instagram_manage_messages',
    );
    return url.toString();
  }

  async exchangeCodeForPages(params: {
    appId: string;
    appSecret: string;
    redirectUri: string;
    code: string;
  }): Promise<MetaPageConnectionCandidate[]> {
    const tokenUrl = new URL(`${this.graphBase}/oauth/access_token`);
    tokenUrl.searchParams.set('client_id', params.appId);
    tokenUrl.searchParams.set('client_secret', params.appSecret);
    tokenUrl.searchParams.set('redirect_uri', params.redirectUri);
    tokenUrl.searchParams.set('code', params.code);

    const tokenPayload = await this.requestJson('GET', tokenUrl.toString());
    const userAccessToken =
      typeof tokenPayload['access_token'] === 'string' ? tokenPayload['access_token'] : '';
    if (!userAccessToken) {
      throw new AppError(502, 'META_OAUTH_ERROR', 'Meta OAuth did not return an access token');
    }

    const pagesUrl = new URL(`${this.graphBase}/me/accounts`);
    pagesUrl.searchParams.set(
      'fields',
      'id,name,access_token,instagram_business_account{id,username}',
    );
    pagesUrl.searchParams.set('access_token', userAccessToken);

    const pagesPayload = await this.requestJson('GET', pagesUrl.toString());
    const rows = Array.isArray(pagesPayload['data']) ? pagesPayload['data'] : [];

    return rows
      .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
      .map((row) => {
        const ig =
          row['instagram_business_account'] &&
          typeof row['instagram_business_account'] === 'object'
            ? (row['instagram_business_account'] as Record<string, unknown>)
            : null;
        return {
          pageId: String(row['id'] ?? ''),
          pageName: String(row['name'] ?? 'Facebook Page'),
          pageToken: String(row['access_token'] ?? ''),
          igAccountId: ig && ig['id'] ? String(ig['id']) : null,
          igUsername: ig && typeof ig['username'] === 'string' ? ig['username'] : null,
        };
      })
      .filter((p) => p.pageId.length > 0 && p.pageToken.length > 0);
  }

  async inspectPageToken(params: {
    pageToken: string;
    pageId?: string;
  }): Promise<Omit<MetaPageConnectionCandidate, 'pageToken'>> {
    const target = params.pageId ? encodeURIComponent(params.pageId) : 'me';
    const url = new URL(`${this.graphBase}/${target}`);
    url.searchParams.set('fields', 'id,name,instagram_business_account{id,username}');
    url.searchParams.set('access_token', params.pageToken);

    const payload = await this.requestJson('GET', url.toString());
    const ig =
      payload['instagram_business_account'] &&
      typeof payload['instagram_business_account'] === 'object'
        ? (payload['instagram_business_account'] as Record<string, unknown>)
        : null;
    const id = String(payload['id'] ?? params.pageId ?? '');
    if (!id) {
      throw new AppError(400, 'META_TOKEN_INVALID', 'Could not resolve Facebook Page from token');
    }
    return {
      pageId: id,
      pageName: typeof payload['name'] === 'string' ? payload['name'] : 'Facebook Page',
      igAccountId: ig && ig['id'] ? String(ig['id']) : null,
      igUsername: ig && typeof ig['username'] === 'string' ? ig['username'] : null,
    };
  }

  async subscribePageWebhook(pageId: string, pageToken: string): Promise<boolean> {
    const url = new URL(`${this.graphBase}/${encodeURIComponent(pageId)}/subscribed_apps`);
    url.searchParams.set('subscribed_fields', 'messages,messaging_postbacks,message_reads');
    url.searchParams.set('access_token', pageToken);
    const payload = await this.requestJson('POST', url.toString());
    return payload['success'] === true;
  }

  async sendMessage(params: {
    recipientPsid: string;
    text: string;
    pageToken: string;
    tag?: 'HUMAN_AGENT';
  }): Promise<{ messageId: string }> {
    if (params.tag && RETIRED_META_TAGS.has(params.tag)) {
      throw new AppError(400, 'META_TAG_RETIRED', 'Meta message tag is retired and disallowed');
    }

    const url = new URL(`${this.graphBase}/me/messages`);
    url.searchParams.set('access_token', params.pageToken);

    const body: Record<string, unknown> = {
      recipient: { id: params.recipientPsid },
      messaging_type: params.tag ? 'MESSAGE_TAG' : 'RESPONSE',
      message: { text: params.text },
    };
    if (params.tag) {
      body['tag'] = params.tag;
    }

    const payload = await this.requestJson('POST', url.toString(), body);
    const messageId =
      typeof payload['message_id'] === 'string' && payload['message_id'].length > 0
        ? payload['message_id']
        : `out_${crypto.randomUUID()}`;
    return { messageId };
  }

  /** Actively fetches recent Messenger conversations & customer messages from Meta Graph API. */
  async fetchPageConversations(params: {
    pageId: string;
    pageToken: string;
    limit?: number;
  }): Promise<FetchedMetaConversation[]> {
    const url = new URL(`${this.graphBase}/${encodeURIComponent(params.pageId)}/conversations`);
    url.searchParams.set(
      'fields',
      'id,updated_time,participants,messages.limit(10){id,message,from,created_time}',
    );
    url.searchParams.set('limit', String(params.limit ?? 20));
    url.searchParams.set('access_token', params.pageToken);

    const payload = await this.requestJson('GET', url.toString());
    const convos = Array.isArray(payload['data']) ? payload['data'] : [];
    const results: FetchedMetaConversation[] = [];

    for (const row of convos) {
      if (!row || typeof row !== 'object') continue;
      const convoObj = row as Record<string, unknown>;
      const participantsWrap =
        convoObj['participants'] && typeof convoObj['participants'] === 'object'
          ? (convoObj['participants'] as Record<string, unknown>)
          : null;
      const participants = Array.isArray(participantsWrap?.['data'])
        ? participantsWrap['data']
        : [];

      let senderPsid = '';
      let customerName: string | null = null;
      for (const p of participants) {
        if (!p || typeof p !== 'object') continue;
        const pObj = p as Record<string, unknown>;
        const pid = pObj['id'] ? String(pObj['id']) : '';
        if (pid && pid !== params.pageId) {
          senderPsid = pid;
          customerName = typeof pObj['name'] === 'string' ? pObj['name'] : null;
          break;
        }
      }

      const msgsWrap =
        convoObj['messages'] && typeof convoObj['messages'] === 'object'
          ? (convoObj['messages'] as Record<string, unknown>)
          : null;
      const rawMsgs = Array.isArray(msgsWrap?.['data']) ? msgsWrap['data'] : [];
      const parsedMessages: Array<{ metaMid: string; text: string; createdAt: Date }> = [];

      for (const m of rawMsgs) {
        if (!m || typeof m !== 'object') continue;
        const mObj = m as Record<string, unknown>;
        const fromObj =
          mObj['from'] && typeof mObj['from'] === 'object'
            ? (mObj['from'] as Record<string, unknown>)
            : null;
        const fromId = fromObj?.['id'] ? String(fromObj['id']) : '';
        if (fromId === params.pageId) {
          continue;
        }
        if (!senderPsid && fromId) {
          senderPsid = fromId;
          customerName = typeof fromObj?.['name'] === 'string' ? fromObj['name'] : customerName;
        }
        const text = typeof mObj['message'] === 'string' ? mObj['message'].trim() : '';
        const metaMid = typeof mObj['id'] === 'string' ? mObj['id'] : '';
        if (!text || !metaMid) continue;
        const createdAt =
          typeof mObj['created_time'] === 'string' ? new Date(mObj['created_time']) : new Date();
        parsedMessages.push({
          metaMid,
          text,
          createdAt: Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
        });
      }

      if (senderPsid && parsedMessages.length > 0) {
        parsedMessages.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
        results.push({
          senderPsid,
          customerName,
          messages: parsedMessages,
        });
      }
    }

    return results;
  }

  /** Extracts normalized inbound messages from a Meta Page / Instagram webhook payload. */
  parseWebhookEvents(payload: Record<string, unknown>): ParsedMetaInboundEvent[] {
    const objectType = payload['object'];
    if (objectType !== 'page' && objectType !== 'instagram') {
      return [];
    }
    const defaultPlatform: FcChannelPlatform =
      objectType === 'instagram' ? 'instagram' : 'messenger';
    const entries = Array.isArray(payload['entry']) ? payload['entry'] : [];
    const results: ParsedMetaInboundEvent[] = [];

    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') continue;
      const entryObj = entry as Record<string, unknown>;
      const pageId = entryObj['id'] ? String(entryObj['id']) : '';
      const messaging = Array.isArray(entryObj['messaging']) ? entryObj['messaging'] : [];

      for (const item of messaging) {
        if (!item || typeof item !== 'object') continue;
        const msgEvent = item as Record<string, unknown>;
        const sender =
          msgEvent['sender'] && typeof msgEvent['sender'] === 'object'
            ? (msgEvent['sender'] as Record<string, unknown>)
            : null;
        const senderPsid = sender && sender['id'] ? String(sender['id']) : '';
        if (!pageId || !senderPsid || senderPsid === pageId) {
          continue;
        }

        const messageObj =
          msgEvent['message'] && typeof msgEvent['message'] === 'object'
            ? (msgEvent['message'] as Record<string, unknown>)
            : null;
        const postbackObj =
          msgEvent['postback'] && typeof msgEvent['postback'] === 'object'
            ? (msgEvent['postback'] as Record<string, unknown>)
            : null;

        // Ignore echo messages sent by our own Page
        if (messageObj && messageObj['is_echo'] === true) {
          continue;
        }

        if (!messageObj && !postbackObj) {
          continue;
        }

        const timestampMs =
          typeof msgEvent['timestamp'] === 'number' && Number.isFinite(msgEvent['timestamp'])
            ? msgEvent['timestamp']
            : Date.now();

        const rawAttachments =
          messageObj && Array.isArray(messageObj['attachments'])
            ? messageObj['attachments'].filter(
                (att): att is Record<string, unknown> => Boolean(att) && typeof att === 'object',
              )
            : null;

        let messageType: FcMessageType = 'text';
        if (rawAttachments && rawAttachments.length > 0) {
          const firstType = String(rawAttachments[0]?.['type'] ?? '');
          if (firstType === 'image') messageType = 'image';
          else if (firstType === 'audio') messageType = 'audio';
          else if (firstType === 'template') messageType = 'template';
        }

        const text =
          messageObj && typeof messageObj['text'] === 'string'
            ? messageObj['text']
            : postbackObj && typeof postbackObj['title'] === 'string'
              ? postbackObj['title']
              : null;

        const metaMid =
          messageObj && typeof messageObj['mid'] === 'string' && messageObj['mid'].length > 0
            ? messageObj['mid']
            : `pb_${pageId}_${senderPsid}_${timestampMs}`;

        const referral =
          msgEvent['referral'] && typeof msgEvent['referral'] === 'object'
            ? (msgEvent['referral'] as Record<string, unknown>)
            : postbackObj &&
                postbackObj['referral'] &&
                typeof postbackObj['referral'] === 'object'
              ? (postbackObj['referral'] as Record<string, unknown>)
              : null;

        results.push({
          pageId,
          platform: defaultPlatform,
          senderPsid,
          metaMid,
          messageType,
          text,
          attachments: rawAttachments && rawAttachments.length > 0 ? rawAttachments : null,
          referral,
          timestampMs,
        });
      }
    }

    return results;
  }

  private extractVersion(): string {
    const parts = this.graphBase.split('/');
    return parts[parts.length - 1] || 'v21.0';
  }

  private async requestJson(
    method: 'GET' | 'POST',
    url: string,
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await this.fetchImpl(url, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        const errObj =
          payload['error'] && typeof payload['error'] === 'object'
            ? (payload['error'] as Record<string, unknown>)
            : null;
        const msg =
          errObj && typeof errObj['message'] === 'string'
            ? errObj['message']
            : `Meta Graph API responded with HTTP ${res.status}`;
        throw new AppError(res.status === 401 || res.status === 400 ? 400 : 502, 'META_API_ERROR', msg);
      }
      return payload;
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(502, 'META_NETWORK_ERROR', 'Meta Graph API request failed');
    } finally {
      clearTimeout(timer);
    }
  }
}
