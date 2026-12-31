import type { TemplatePageDefinition } from './types.js';

export const REAL_ESTATE_CATEGORIES = [
  'Residential',
  'Commercial',
  'For Sale',
  'For Lease',
  'New Developments',
  'Investment',
] as const;

export function buildRealEstatePages(
  siteSlug: string,
  agencyTitle = 'Premier Property & Commercial Real Estate',
): TemplatePageDefinition[] {
  const basePath = `/sites/${siteSlug}`;

  return [
    {
      slug: 'home',
      title: 'Home',
      sortOrder: 0,
      blocks: [
        {
          id: 'hero-re-main',
          type: 'hero',
          props: {
            align: 'left',
            heading: `${agencyTitle} — Homes, Workspaces & Urban Developments`,
            subheading:
              'Trusted residential sales, leasing, commercial campuses, and investment advisory designed for modern communities.',
            ctaLabel: 'Browse Properties',
            ctaHref: `${basePath}/properties`,
            backgroundImageUrl: 'https://placehold.co/1200x560/1e293b/ffffff?text=Architectural+Portfolio',
          },
        },
        {
          id: 'gallery-re-featured',
          type: 'gallery',
          props: {
            heading: 'Featured Properties & Developments',
            showCategoryFilter: true,
            categories: [...REAL_ESTATE_CATEGORIES],
            images: [
              {
                url: 'https://placehold.co/800x520/faf9f2/1f2937?text=Waterfront+Residence',
                alt: 'Skyline Waterfront 4-Bedroom Residence',
                caption: 'Open-plan living, private terrace & concierge • For Sale',
                category: 'Residential',
              },
              {
                url: 'https://placehold.co/800x520/f8fafc/007faa?text=Innovation+Campus',
                alt: 'Grade-A Innovation Office Campus',
                caption: 'Flexible workspaces & lab floors across 240,000 sq ft • Commercial',
                category: 'Commercial',
              },
              {
                url: 'https://placehold.co/800x520/233265/ffffff?text=Harbour+Quarter',
                alt: 'Harbour Quarter Mixed-Use Development',
                caption: 'Sustainable retail, apartments & civic plaza • New Developments',
                category: 'New Developments',
              },
              {
                url: 'https://placehold.co/800x520/faf9f2/b45309?text=Auction+Penthouse',
                alt: 'Parkside Auction Penthouse Suite',
                caption: 'Panoramic city views • Upcoming Auction & For Sale',
                category: 'For Sale',
              },
              {
                url: 'https://placehold.co/800x520/f8fafc/1e293b?text=Retail+Flagship',
                alt: 'High Street Flagship Retail & Leisure Space',
                caption: 'Prime footfall corner unit available immediately • For Lease',
                category: 'For Lease',
              },
              {
                url: 'https://placehold.co/800x520/0f172a/ffffff?text=Urban+Logistics+Hub',
                alt: 'Metro Urban Logistics & Investment Portfolio',
                caption: 'Long-lease institutional warehouse asset • Investment',
                category: 'Investment',
              },
            ],
          },
        },
        {
          id: 'text-re-sectors',
          type: 'text',
          props: {
            heading: 'Our Property Sectors',
            body: '<ul><li><strong>Residential Sales &amp; Auctions</strong> — Family homes, luxury apartments, and transparent market appraisals.</li><li><strong>Commercial Campuses &amp; Offices</strong> — Energy-efficient workplaces built for technology, life sciences, and enterprise teams.</li><li><strong>Retail &amp; Placemaking</strong> — Vibrant mixed-use destinations connecting shops, dining, and public parks.</li><li><strong>Asset &amp; Investment Management</strong> — Long-term capital stewardship and sustainability reporting.</li></ul>',
          },
        },
        {
          id: 'form-re-appraisal',
          type: 'contact_form',
          props: {
            formKey: 'property_enquiry',
            heading: 'Book a Viewing or Free Property Appraisal',
            submitLabel: 'Request Consultation',
            fields: [
              { name: 'name', label: 'Full Name', type: 'text', required: true },
              { name: 'email', label: 'Email Address', type: 'email', required: true },
              { name: 'phone', label: 'Phone Number', type: 'text', required: true },
              {
                name: 'interest',
                label: 'Interest (Buy, Sell, Commercial Lease, Valuation)',
                type: 'text',
                required: true,
              },
              {
                name: 'message',
                label: 'Preferred Location, Size & Timeline',
                type: 'textarea',
                required: false,
              },
            ],
          },
        },
        {
          id: 'footer-re-home',
          type: 'footer',
          props: {
            copyrightText: `© 2026 ${agencyTitle}. All rights reserved.`,
            links: [
              { label: 'Home', href: `${basePath}/home` },
              { label: 'Properties', href: `${basePath}/properties` },
              { label: 'About Us', href: `${basePath}/about` },
              { label: 'Contact', href: `${basePath}/contact` },
            ],
          },
        },
      ],
    },
    {
      slug: 'properties',
      title: 'Properties & Spaces',
      sortOrder: 1,
      blocks: [
        {
          id: 'hero-re-properties',
          type: 'hero',
          props: {
            align: 'center',
            heading: 'Properties, Campuses & Developments',
            subheading:
              'Filter by Residential, Commercial, For Sale, For Lease, New Developments, or Investment opportunities.',
            ctaLabel: 'Schedule a Tour',
            ctaHref: `${basePath}/contact`,
          },
        },
        {
          id: 'gallery-re-full',
          type: 'gallery',
          props: {
            heading: 'Active Portfolio',
            showCategoryFilter: true,
            categories: [...REAL_ESTATE_CATEGORIES],
            images: [
              {
                url: 'https://placehold.co/800x520/faf9f2/1f2937?text=Waterfront+Residence',
                alt: 'Skyline Waterfront 4-Bedroom Residence',
                caption: 'Guide Price $1,450,000 • 4 Bed • 3 Bath • Residential / For Sale',
                category: 'Residential',
              },
              {
                url: 'https://placehold.co/800x520/f8fafc/007faa?text=Innovation+Campus',
                alt: 'Grade-A Innovation Office Campus',
                caption: '15,000 – 80,000 sq ft floorplates • EPC A+ • Commercial / For Lease',
                category: 'Commercial',
              },
              {
                url: 'https://placehold.co/800x520/233265/ffffff?text=Harbour+Quarter',
                alt: 'Harbour Quarter Mixed-Use Development',
                caption: 'Phase 2 reservations open • Zero-carbon district • New Developments',
                category: 'New Developments',
              },
              {
                url: 'https://placehold.co/800x520/faf9f2/b45309?text=Auction+Penthouse',
                alt: 'Parkside Auction Penthouse Suite',
                caption: '2,800 sq ft terrace penthouse • For Sale',
                category: 'For Sale',
              },
              {
                url: 'https://placehold.co/800x520/f8fafc/1e293b?text=Retail+Flagship',
                alt: 'High Street Flagship Retail & Leisure Space',
                caption: '4,200 sq ft double-frontage showroom • For Lease',
                category: 'For Lease',
              },
              {
                url: 'https://placehold.co/800x520/0f172a/ffffff?text=Urban+Logistics+Hub',
                alt: 'Metro Urban Logistics & Investment Portfolio',
                caption: 'Net initial yield 5.6% • 12-year WAULT • Investment',
                category: 'Investment',
              },
            ],
          },
        },
        {
          id: 'btn-re-enquire',
          type: 'button',
          props: {
            label: 'Speak with an Advisor',
            href: `${basePath}/contact`,
            variant: 'primary',
            openInNewTab: false,
          },
        },
      ],
    },
    {
      slug: 'about',
      title: 'About & Portfolio',
      sortOrder: 2,
      blocks: [
        {
          id: 'hero-re-about',
          type: 'hero',
          props: {
            align: 'left',
            heading: `About ${agencyTitle}`,
            subheading:
              'Combining local real estate brokerage heritage with sustainable institutional property development.',
            ctaLabel: 'Contact Our Team',
            ctaHref: `${basePath}/contact`,
          },
        },
        {
          id: 'text-re-about',
          type: 'text',
          props: {
            heading: 'Placemaking, Sustainability & Market Leadership',
            body: '<p>We partner with homeowners, corporate occupiers, retailers, and long-term investors to create places where people thrive.</p><ul><li><strong>Client Advisory:</strong> Residential auctions, private treaty sales, and commercial leasing desks.</li><li><strong>Net-Zero Commitment:</strong> Smart-building energy management and low-carbon urban regeneration.</li><li><strong>Local Presence:</strong> Dedicated neighbourhood specialists backed by institutional research.</li></ul>',
          },
        },
      ],
    },
    {
      slug: 'contact',
      title: 'Contact & Viewing',
      sortOrder: 3,
      blocks: [
        {
          id: 'hero-re-contact',
          type: 'hero',
          props: {
            align: 'center',
            heading: 'Speak with Our Property Specialists',
            subheading:
              'Arrange a private property tour, commercial leasing briefing, or complimentary sales valuation.',
          },
        },
        {
          id: 'form-re-contact',
          type: 'contact_form',
          props: {
            formKey: 'viewing_request',
            heading: 'Property Enquiry Form',
            submitLabel: 'Send Enquiry',
            fields: [
              { name: 'name', label: 'Your Name', type: 'text', required: true },
              { name: 'email', label: 'Work or Personal Email', type: 'email', required: true },
              { name: 'phone', label: 'Phone Number', type: 'text', required: true },
              { name: 'details', label: 'Property / Enquiry Details', type: 'textarea', required: true },
            ],
          },
        },
      ],
    },
  ];
}
