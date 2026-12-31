import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../environments/environment';
import { ContactFormBlockComponent } from './contact-form-block.component';

describe('ContactFormBlockComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ContactFormBlockComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('validates required fields and submits payload to public form endpoint', () => {
    const fixture = TestBed.createComponent(ContactFormBlockComponent);
    fixture.componentRef.setInput('siteSlug', 'acme-studio');
    fixture.componentRef.setInput('props', {
      formKey: 'contact',
      heading: 'Write to us',
      fields: [
        { name: 'name', label: 'Name', type: 'text', required: true },
        { name: 'email', label: 'Email', type: 'email', required: true },
      ],
    });
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    comp.submitForm();
    expect(comp.errorMessage()).toBe('Name is required.');

    comp.setValue('name', 'Alice');
    comp.setValue('email', 'alice@example.com');
    comp.submitForm();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/public/sites/acme-studio/forms/contact/submit`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ fields: { name: 'Alice', email: 'alice@example.com' } });
    req.flush({ data: { submissionId: 'sub-1', accepted: true } });

    expect(comp.submitted()).toBe(true);
  });

  it('renders large featured reference link banner and url input for order placement', () => {
    const fixture = TestBed.createComponent(ContactFormBlockComponent);
    fixture.componentRef.setInput('siteSlug', 'maria-cake');
    fixture.componentRef.setInput('props', {
      formKey: 'cake_order',
      heading: 'Place Cake Order',
      referenceLabel: 'Browse Facebook Cake Photo Albums',
      referenceUrl: 'https://www.facebook.com/profile.php?id=100063921280594&sk=photos_albums',
      referenceDescription: 'Select a design reference or paste your own link below',
      referenceOpenInNewTab: true,
      fields: [
        { name: 'name', label: 'Your Name', type: 'text', required: true },
        { name: 'reference_link', label: 'Design Reference Link', type: 'url', required: false },
      ],
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const banner = el.querySelector('a.ref-link-banner') as HTMLAnchorElement | null;
    expect(banner?.getAttribute('href')).toBe(
      'https://www.facebook.com/profile.php?id=100063921280594&sk=photos_albums',
    );
    expect(banner?.textContent).toContain('Browse Facebook Cake Photo Albums');

    const urlInput = el.querySelector('input.large-url-input') as HTMLInputElement | null;
    expect(urlInput?.type).toBe('url');

    // Rejects dangerous javascript: referenceUrl
    fixture.componentRef.setInput('props', {
      formKey: 'cake_order',
      heading: 'Place Cake Order',
      referenceLabel: 'Evil',
      referenceUrl: 'javascript:alert(1)',
      fields: [{ name: 'name', label: 'Your Name', type: 'text', required: true }],
    });
    fixture.detectChanges();
    expect(el.querySelector('a.ref-link-banner')).toBeNull();
  });
});
