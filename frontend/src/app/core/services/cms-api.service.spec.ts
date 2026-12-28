import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { CmsApiService } from './cms-api.service';

describe('CmsApiService', () => {
  let service: CmsApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CmsApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('lists and creates sites via API', () => {
    service.listSites(1, 20).subscribe();
    const listReq = httpMock.expectOne(`${environment.apiBaseUrl}/sites?page=1&limit=20`);
    expect(listReq.request.method).toBe('GET');
    listReq.flush({ data: { items: [], total: 0 } });

    service.createSite({ title: 'Studio', slug: 'studio' }).subscribe();
    const createReq = httpMock.expectOne(`${environment.apiBaseUrl}/sites`);
    expect(createReq.request.method).toBe('POST');
    createReq.flush({ data: { site: { id: 's1' } } });
  });

  it('publishes pages and uploads media as FormData', () => {
    service.publishPage('page-1').subscribe();
    const pubReq = httpMock.expectOne(`${environment.apiBaseUrl}/pages/page-1/publish`);
    expect(pubReq.request.method).toBe('POST');
    pubReq.flush({ data: { page: { id: 'page-1', status: 'published' } } });

    const file = new File(['png-bytes'], 'banner.png', { type: 'image/png' });
    service.uploadMedia('site-1', file, '/hero', 'Banner image').subscribe();
    const uploadReq = httpMock.expectOne(`${environment.apiBaseUrl}/sites/site-1/media`);
    expect(uploadReq.request.method).toBe('POST');
    expect(uploadReq.request.body instanceof FormData).toBe(true);
    uploadReq.flush({ data: { media: { id: 'm1' } } });
  });
});
