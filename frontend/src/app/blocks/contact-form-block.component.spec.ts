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
});
