import type {
  MenuItem,
  PageBlock,
  SiteLocaleDefinition,
  SiteSettings,
  SiteTheme,
  TemplatePageDefinition,
} from './types.js';

export const CAKE_SHOP_LOCALES: SiteLocaleDefinition[] = [
  { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
  { code: 'bn', name: 'Bangla', nativeName: 'বাংলা', dir: 'ltr' },
];

export const CAKE_SHOP_THEME: SiteTheme = {
  primaryColor: '#be185d',
  secondaryColor: '#4c1d3d',
  backgroundColor: '#fdf8f9',
  textColor: '#2b1720',
  fontFamily: 'Georgia, Cambria, serif',
};

export const CAKE_SHOP_SETTINGS: SiteSettings = {
  contactEmail: 'hello@mariacake.com',
  contactPhone: '+44 20 7946 0821',
  socialLinks: {
    instagram: 'https://instagram.com/mariacake',
    facebook: 'https://facebook.com/mariacake',
  },
  footerText:
    'Maria Cake — 100% Egg-Free Fresh Cream & Celebration Cakes • 42 Artisan High Street, London E1 6AA • Open Daily 9:00 AM – 8:00 PM',
  defaultLocale: 'en',
  supportedLocales: CAKE_SHOP_LOCALES,
  localizedSettings: {
    bn: {
      title: 'মারিয়া কেক',
      footerText:
        'মারিয়া কেক — ১০০% এগ-ফ্রি ফ্রেশ ক্রিম ও উৎসবের কেক • প্রতিদিন সকাল ৯:০০ – রাত ৮:০০',
      defaultSeoTitle: 'মারিয়া কেক — জন্মদিন, বিয়ে, হলুদ ও উৎসবের ফ্রেশ ক্রিম কেক',
      defaultSeoDescription:
        'জন্মদিন, অফিস ইভেন্ট, বার্ষিকী, স্বাগতম, বিবাহ ও গায়ে হলুদের জন্য তাজা ফ্রেশ ক্রিম কেক অর্ডার করুন।',
    },
  },
};

export const CAKE_SHOP_MENU_ITEMS: MenuItem[] = [
  { id: 'nav-home', label: 'Home', labelTranslations: { bn: 'হোম' }, pageSlug: 'home' },
  { id: 'nav-cakes', label: 'Our Cakes', labelTranslations: { bn: 'আমাদের কেক' }, pageSlug: 'cakes' },
  {
    id: 'nav-about',
    label: 'About & Owner',
    labelTranslations: { bn: 'আমাদের সম্পর্কে' },
    pageSlug: 'about',
  },
  {
    id: 'nav-contact',
    label: 'Order & Contact',
    labelTranslations: { bn: 'অর্ডার ও যোগাযোগ' },
    pageSlug: 'contact',
  },
];

export const CAKE_SHOP_BANGLA_CATEGORIES: Record<string, { name: string; description: string }> = {
  Birthday: { name: 'জন্মদিন', description: 'জন্মদিনের কাস্টম থিম ও ফ্রেশ ক্রিম কেক।' },
  'Office Event': { name: 'অফিস ইভেন্ট', description: 'কর্পোরেট ও অফিসের অনুষ্ঠানের কেক।' },
  Anniversary: { name: 'বার্ষিকী', description: 'বিবাহবার্ষিকী ও বিশেষ দিনের কেক।' },
  Welcome: { name: 'স্বাগতম', description: 'স্বাগতম ও বিদায় অনুষ্ঠানের কেক।' },
  Marriage: { name: 'বিবাহ', description: 'বিয়ে ও বৌভাতের রাজকীয় কেক।' },
  Halud: { name: 'হলুদ', description: 'গায়ে হলুদের ফুলেল ও রঙিন থিম কেক।' },
};

export const CAKE_SHOP_CATEGORIES = [
  'Birthday',
  'Office Event',
  'Anniversary',
  'Welcome',
  'Marriage',
  'Halud',
] as const;

export const CAKE_SHOP_GALLERY_IMAGES = [
  {
    url: 'https://images.unsplash.com/photo-1676141573782-615551bdb0c9?auto=format&fit=crop&w=900&q=80',
    alt: 'Strawberry & Chocolate Celebration Gateau',
    caption: 'Fresh Cream Sponge • £34.99 (Click & Collect Today)',
    category: 'Birthday',
  },
  {
    url: 'https://images.unsplash.com/photo-1621470626617-5cee4f3af434?auto=format&fit=crop&w=900&q=80',
    alt: 'Belgian Chocolate & Berry Cream Cake',
    caption: 'Egg-Free Chocolate Sponge • £38.99',
    category: 'Anniversary',
  },
  {
    url: 'https://images.unsplash.com/photo-1506095619733-3c3ea98fb968?auto=format&fit=crop&w=900&q=80',
    alt: 'Dark Cocoa & Fresh Fruit Signature Cake',
    caption: '100% Fresh Cream • £32.50',
    category: 'Welcome',
  },
  {
    url: 'https://images.unsplash.com/photo-1682596044365-eb5c3bc51555?auto=format&fit=crop&w=900&q=80',
    alt: 'Corporate & Office Celebration Cake Box',
    caption: 'Office Party Box (12 Slices) • £28.50',
    category: 'Office Event',
  },
  {
    url: 'https://images.unsplash.com/photo-1610851467752-80063fc47290?auto=format&fit=crop&w=900&q=80',
    alt: 'Marigold & Saffron Halud Ceremony Cake',
    caption: 'Floral Fresh Cream • £44.00',
    category: 'Halud',
  },
  {
    url: 'https://images.unsplash.com/photo-1605322514096-f1b3a068eae7?auto=format&fit=crop&w=900&q=80',
    alt: 'Royal Tiered Marriage Celebration Cake',
    caption: 'Bespoke Wedding & Marriage Cake • £95.00',
    category: 'Marriage',
  },
];

export function buildCakeShopPages(siteSlug: string, brandTitle = 'Maria Cake'): TemplatePageDefinition[] {
  const basePath = `/sites/${siteSlug}`;

  const homeBlocks: PageBlock[] = [
    {
      id: 'hero-cake-main',
      type: 'hero',
      props: {
        heading: `${brandTitle} — Fresh Cream & Celebration Cakes`,
        subheading:
          '100% egg-free fresh cream sponges, luxury birthday & wedding tiers, and same-day Click & Collect crafted daily in our kitchen.',
        ctaLabel: 'Browse All Cakes',
        ctaHref: `${basePath}/cakes`,
        backgroundImageUrl:
          'https://images.unsplash.com/photo-1676141573782-615551bdb0c9?auto=format&fit=crop&w=1400&q=80',
        align: 'left',
      },
    },
    {
      id: 'gallery-featured-cakes',
      type: 'gallery',
      props: {
        heading: 'Signature Fresh Cream & Celebration Cakes',
        showCategoryFilter: true,
        categories: [...CAKE_SHOP_CATEGORIES],
        images: CAKE_SHOP_GALLERY_IMAGES,
      },
    },
    {
      id: 'text-categories',
      type: 'text',
      props: {
        heading: 'Shop by Occasion & Cake Category',
        body:
          '<h3>Popular Cake Occasions</h3>' +
          '<ul>' +
          '<li><strong>Birthday</strong> — Custom colour themes, fresh cream sponges &amp; free piped birthday message.</li>' +
          '<li><strong>Office Event</strong> — Corporate logos, team milestone cakes &amp; office party slice boxes.</li>' +
          '<li><strong>Anniversary</strong> — Romantic heart-shaped, rose velvet &amp; Belgian chocolate celebration cakes.</li>' +
          '<li><strong>Welcome</strong> — Warm homecoming, baby welcome &amp; farewell gathering cakes.</li>' +
          '<li><strong>Marriage</strong> — 2-tier and 3-tier bespoke floral wedding &amp; reception showpieces.</li>' +
          '<li><strong>Halud</strong> — Vibrant marigold, turmeric-gold &amp; floral Gaye Holud theme cakes.</li>' +
          '</ul>' +
          '<blockquote>Every cake is baked 100% egg-free using light whipped fresh cream and locally sourced berries.</blockquote>',
      },
    },
    {
      id: 'text-owner-details',
      type: 'text',
      props: {
        heading: `Meet the Owner & Bakery Details`,
        body:
          `<p><strong>Owner &amp; Head Pastry Chef:</strong> Maria Rahman</p>` +
          `<p><strong>Flagship Bakery:</strong> 42 Artisan High Street, London E1 6AA</p>` +
          `<p><strong>Order Desk &amp; Enquiries:</strong> +44 20 7946 0821 • hello@mariacake.com</p>` +
          `<p><strong>Opening Hours:</strong> Monday – Sunday, 9:00 AM – 8:00 PM (Same-day Click &amp; Collect available for orders placed before 3:00 PM)</p>`,
      },
    },
    {
      id: 'form-home-order',
      type: 'contact_form',
      props: {
        formKey: 'cake_order',
        heading: 'Quick Cake Enquiry & Custom Message Request',
        submitLabel: 'Send Cake Enquiry',
        referenceLabel: 'Browse Cake Designs & Photo Reference Gallery',
        referenceUrl: `${basePath}/cakes`,
        referenceDescription: 'Pick a cake design first or paste any reference photo link below with your order.',
        referenceOpenInNewTab: false,
        fields: [
          { name: 'name', label: 'Your Name', type: 'text', required: true },
          { name: 'email', label: 'Email Address', type: 'email', required: true },
          { name: 'phone', label: 'Phone Number', type: 'text', required: true },
          { name: 'cake_type', label: 'Cake Flavour, Size & Collection Date', type: 'text', required: true },
          { name: 'reference_link', label: 'Reference Cake Design Link (URL)', type: 'url', required: false },
          { name: 'message', label: 'Custom Piped Message & Dietary Notes', type: 'textarea', required: false },
        ],
      },
    },
    {
      id: 'footer-home',
      type: 'footer',
      props: {
        copyrightText: `© 2026 ${brandTitle} Patisserie. All rights reserved.`,
        links: [
          { label: 'Home', href: `${basePath}/home` },
          { label: 'Our Cakes', href: `${basePath}/cakes` },
          { label: 'About & Owner', href: `${basePath}/about` },
          { label: 'Order & Contact', href: `${basePath}/contact` },
        ],
      },
    },
  ];

  const cakesBlocks: PageBlock[] = [
    {
      id: 'hero-cakes-catalog',
      type: 'hero',
      props: {
        heading: 'Our Fresh Cream Cake Catalogue',
        subheading:
          'Choose from classic berry gateaux, rich Belgian chocolate, red velvet cupcakes, and bespoke colour-theme celebration cakes.',
        ctaLabel: 'Order Custom Cake',
        ctaHref: `${basePath}/contact`,
        align: 'center',
      },
    },
    {
      id: 'gallery-cakes-full',
      type: 'gallery',
      props: {
        heading: 'Celebration Cakes by Category',
        showCategoryFilter: true,
        categories: [...CAKE_SHOP_CATEGORIES],
        images: CAKE_SHOP_GALLERY_IMAGES,
      },
    },
    {
      id: 'text-sizing-pricing',
      type: 'text',
      props: {
        heading: 'Sizes, Sponge Choices & Pricing',
        body:
          '<ul>' +
          '<li><strong>6" Classic Round (Serves 6–8)</strong> — £28.00 to £34.99</li>' +
          '<li><strong>8" Celebration Round (Serves 12–16)</strong> — £38.00 to £46.00</li>' +
          '<li><strong>10" Party Square (Serves 20–25)</strong> — £54.00 to £68.00</li>' +
          '<li><strong>Cupcake Gift Boxes (6 or 12 pcs)</strong> — £14.00 to £26.50</li>' +
          '</ul>' +
          '<p>All sponges are 100% egg-free with Victoria, Chocolate, or Red Velvet sponge options and customizable colour piping.</p>',
      },
    },
    {
      id: 'btn-cakes-order',
      type: 'button',
      props: {
        label: 'Place a Custom Cake Order',
        subtitle: 'Choose flavour, weight & attach your reference cake link',
        href: `${basePath}/contact`,
        variant: 'primary',
        size: 'large',
        openInNewTab: false,
      },
    },
  ];

  const aboutBlocks: PageBlock[] = [
    {
      id: 'hero-about-owner',
      type: 'hero',
      props: {
        heading: `About ${brandTitle} & Owner Maria Rahman`,
        subheading:
          'Bringing artisan egg-free fresh cream cakes to birthdays, weddings, and everyday celebrations since 2019.',
        ctaLabel: 'Contact the Bakery',
        ctaHref: `${basePath}/contact`,
        align: 'left',
      },
    },
    {
      id: 'img-about-bakery',
      type: 'image',
      props: {
        url: 'https://images.unsplash.com/photo-1610851467752-80063fc47290?auto=format&fit=crop&w=1000&q=80',
        alt: 'Hand-piped Red Velvet cupcakes from Maria Cake kitchen',
        caption: 'Freshly piped every morning in our 5-star hygiene-rated patisserie kitchen.',
      },
    },
    {
      id: 'text-owner-bio',
      type: 'text',
      props: {
        heading: 'Owner Details & Quality Promise',
        body:
          '<p>Founded by pastry chef <strong>Maria Rahman</strong>, Maria Cake was created so every family and guest can enjoy ultra-light, freshly whipped cream cakes without eggs.</p>' +
          '<ul>' +
          '<li><strong>Owner:</strong> Maria Rahman (Founder &amp; Head Decorator)</li>' +
          '<li><strong>Direct Phone:</strong> +44 20 7946 0821</li>' +
          '<li><strong>Email:</strong> hello@mariacake.com</li>' +
          '<li><strong>Store Address:</strong> 42 Artisan High Street, London E1 6AA</li>' +
          '<li><strong>Food Hygiene Rating:</strong> 5 / 5 • Nut-aware &amp; Vegan options on request</li>' +
          '</ul>',
      },
    },
  ];

  const contactBlocks: PageBlock[] = [
    {
      id: 'hero-contact',
      type: 'hero',
      props: {
        heading: 'Order Your Cake or Visit Our Bakery',
        subheading:
          'Need a custom birthday cake, wedding consultation, or same-day collection? Send your request below.',
        align: 'center',
      },
    },
    {
      id: 'text-store-hours',
      type: 'text',
      props: {
        heading: 'Bakery Desk, Location & Hours',
        body:
          '<p><strong>Owner Contact:</strong> Maria Rahman • +44 20 7946 0821 • hello@mariacake.com</p>' +
          '<p><strong>Address:</strong> 42 Artisan High Street, London E1 6AA</p>' +
          '<p><strong>Hours:</strong> Mon – Sun: 9:00 AM – 8:00 PM</p>' +
          '<p><strong>Delivery &amp; Pickup:</strong> Free Click &amp; Collect in-store or local chilled delivery within 10 miles.</p>',
      },
    },
    {
      id: 'form-contact-order',
      type: 'contact_form',
      props: {
        formKey: 'custom_order',
        heading: 'Custom Cake Order Form',
        submitLabel: 'Submit Order Request',
        referenceLabel: 'View Cake Photos & Reference Gallery Before Ordering',
        referenceUrl: `${basePath}/cakes`,
        referenceDescription: 'Browse our cake designs or paste your custom cake reference link below.',
        referenceOpenInNewTab: false,
        fields: [
          { name: 'name', label: 'Full Name', type: 'text', required: true },
          { name: 'email', label: 'Email', type: 'email', required: true },
          { name: 'phone', label: 'Phone / WhatsApp', type: 'text', required: true },
          { name: 'occasion', label: 'Occasion & Cake Size (e.g. Birthday, 8" Round)', type: 'text', required: true },
          { name: 'reference_link', label: 'Design / Reference Link (URL)', type: 'url', required: false },
          { name: 'details', label: 'Flavour, Colour Theme & Message on Cake', type: 'textarea', required: true },
        ],
      },
    },
  ];

  return [
    { slug: 'home', title: 'Home', sortOrder: 0, blocks: homeBlocks },
    { slug: 'cakes', title: 'Our Cakes', sortOrder: 1, blocks: cakesBlocks },
    { slug: 'about', title: 'About & Owner', sortOrder: 2, blocks: aboutBlocks },
    { slug: 'contact', title: 'Order & Contact', sortOrder: 3, blocks: contactBlocks },
  ];
}
