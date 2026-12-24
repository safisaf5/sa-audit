// Données structurées : propriétés demandées par Google Search (galerie d'octobre 2026)
const DOC = 'https://developers.google.com/search/docs/appearance/structured-data/';
const first = v => Array.isArray(v) ? v[0] : v;
const has = (o, path) => {
  let cur = [o];
  for (const k of path.split('.')) cur = cur.flatMap(x => x == null ? [] : Array.isArray(x) ? x : [x]).flatMap(x => x && typeof x === 'object' && x[k] != null && x[k] !== '' ? [x[k]] : []);
  return cur.length > 0 && !(Array.isArray(cur[0]) && cur[0].length === 0);
};
const RULES = {
  Article: { label: 'Article', doc: 'article', req: [], rec: ['headline', 'image', 'datePublished', 'dateModified', 'author.name', 'author.url'] },
  WebSite: { label: 'Nom du site', doc: 'https://developers.google.com/search/docs/appearance/site-names', req: ['name', 'url'], rec: ['alternateName'] },
  BreadcrumbList: { label: 'Fil d’Ariane', doc: 'breadcrumb', req: ['itemListElement', 'itemListElement.position'], rec: [] },
  Product: { label: 'Produit', doc: 'product-snippet', req: ['name', 'offers|review|aggregateRating'], rec: ['image', 'offers.price|offers.lowPrice', 'offers.priceCurrency', 'offers.availability', 'brand', 'gtin|gtin13|gtin14|gtin8|sku|mpn', 'offers.shippingDetails', 'offers.hasMerchantReturnPolicy|hasMerchantReturnPolicy'] },
  Event: { label: 'Événement', doc: 'event', req: ['name', 'startDate', 'location'], rec: ['endDate', 'image', 'description', 'offers', 'eventStatus', 'location.address'] },
  JobPosting: { label: 'Offre d’emploi', doc: 'job-posting', req: ['title', 'description', 'datePosted', 'hiringOrganization', 'jobLocation|applicantLocationRequirements'], rec: ['baseSalary', 'employmentType', 'validThrough'] },
  LocalBusiness: { label: 'Commerce local', doc: 'local-business', req: ['name', 'address'], rec: ['telephone', 'url', 'openingHoursSpecification|openingHours', 'geo', 'priceRange', 'image'] },
  Organization: { label: 'Organisation', doc: 'organization', req: [], rec: ['name', 'url', 'logo', 'sameAs', 'contactPoint|telephone|email', 'address'] },
  ProfilePage: { label: 'Page de profil', doc: 'profile-page', req: ['mainEntity', 'mainEntity.name|mainEntity.@id'], rec: ['mainEntity.sameAs|mainEntity.@id', 'mainEntity.image|mainEntity.@id', 'dateModified'] },
  QAPage: { label: 'Questions-réponses', doc: 'qapage', req: ['mainEntity', 'mainEntity.name', 'mainEntity.answerCount'], rec: ['mainEntity.acceptedAnswer|mainEntity.suggestedAnswer'] },
  Recipe: { label: 'Recette', doc: 'recipe', req: ['name', 'image'], rec: ['recipeIngredient', 'recipeInstructions', 'totalTime|cookTime', 'recipeYield', 'nutrition', 'aggregateRating'] },
  SoftwareApplication: { label: 'Application', doc: 'software-app', req: ['name', 'offers.price', 'aggregateRating|review'], rec: ['applicationCategory', 'operatingSystem'] },
  VideoObject: { label: 'Vidéo', doc: 'video', req: ['name', 'thumbnailUrl', 'uploadDate'], rec: ['description', 'contentUrl|embedUrl', 'duration', 'creator|author'] },
  Course: { label: 'Cours', doc: 'course', req: ['name', 'description'], rec: ['provider'] },
  Movie: { label: 'Film', doc: 'movie', req: ['name', 'image'], rec: ['director', 'dateCreated', 'aggregateRating'] },
  VacationRental: { label: 'Location de vacances', doc: 'vacation-rental', req: ['name', 'containsPlace', 'identifier', 'image', 'latitude|geo', 'longitude|geo'], rec: ['address', 'aggregateRating'] },
  DiscussionForumPosting: { label: 'Discussion', doc: 'discussion-forum', req: ['author', 'datePublished', 'text|image|video'], rec: ['headline', 'comment'] },
  AggregateRating: { label: 'Note moyenne', doc: 'review-snippet', req: ['ratingValue', 'ratingCount|reviewCount'], rec: ['bestRating'], nested: true }
};
const ALIAS = {
  BlogPosting: 'Article', NewsArticle: 'Article', TechArticle: 'Article', SocialMediaPosting: 'DiscussionForumPosting',
  ProductGroup: 'Product', IndividualProduct: 'Product', MobileApplication: 'SoftwareApplication', WebApplication: 'SoftwareApplication', VideoGame: 'SoftwareApplication',
  Corporation: 'Organization', NGO: 'Organization', EducationalOrganization: 'Organization', OnlineStore: 'Organization', OnlineBusiness: 'Organization', NewsMediaOrganization: 'Organization',
  MusicEvent: 'Event', TheaterEvent: 'Event', SportsEvent: 'Event', Festival: 'Event', ExhibitionEvent: 'Event', EducationEvent: 'Event', BusinessEvent: 'Event'
};
const LOCAL = /^(Restaurant|FastFoodRestaurant|CafeOrCoffeeShop|Bakery|BarOrPub|FoodEstablishment|Store|.+Store|Shop|.+Shop|Hotel|LodgingBusiness|BedAndBreakfast|Hostel|Resort|Dentist|Physician|MedicalClinic|MedicalBusiness|Pharmacy|HealthAndBeautyBusiness|HairSalon|BeautySalon|DaySpa|NailSalon|AutoRepair|AutomotiveBusiness|AutoDealer|HomeAndConstructionBusiness|Electrician|Plumber|HousePainter|RoofingContractor|MovingCompany|GeneralContractor|Locksmith|ProfessionalService|LegalService|Attorney|Notary|AccountingService|FinancialService|InsuranceAgency|RealEstateAgent|TravelAgency|SportsActivityLocation|ExerciseGym|HealthClub|EntertainmentBusiness|NightClub|ArtGallery|ChildCare|DryCleaningOrLaundry|EmploymentAgency|AnimalShelter|Library)$/;
// Types que Google n'affiche plus : le balisage reste valide mais ne donne plus rien dans les résultats
export const RETIRED = {
  FAQPage: 'résultat retiré de Google le 7 mai 2026', HowTo: 'résultat retiré de Google en septembre 2023', ClaimReview: 'retiré en 2025', SpecialAnnouncement: 'retiré en 2025',
  Quiz: 'exercices retirés de Google en janvier 2026', Occupation: 'salaires estimés retirés en 2025', OccupationAggregationByEmployer: 'salaires estimés retirés en 2025', CourseInstance: null, LearningResource: null
};
const NAMES = {
  headline: 'titre (headline)', image: 'image', datePublished: 'date de publication', dateModified: 'date de mise à jour', 'author.name': 'nom de l’auteur', 'author.url': 'page de l’auteur', name: 'nom', address: 'adresse', telephone: 'téléphone', url: 'adresse web', geo: 'coordonnées GPS', priceRange: 'gamme de prix', logo: 'logo', sameAs: 'profils officiels (sameAs)', offers: 'offre', 'offers.price': 'prix', 'offers.priceCurrency': 'devise', 'offers.availability': 'disponibilité', brand: 'marque', 'offers.shippingDetails': 'livraison', 'offers.hasMerchantReturnPolicy': 'conditions de retour', hasMerchantReturnPolicy: 'conditions de retour (organisation)', alternateName: 'autre nom', creator: 'auteur de la vidéo', author: 'auteur', startDate: 'date de début', endDate: 'date de fin', location: 'lieu', 'location.address': 'adresse du lieu', description: 'description', thumbnailUrl: 'miniature', uploadDate: 'date de mise en ligne', duration: 'durée'
};
export const propName = p => p.split('|').map(x => NAMES[x] || x).join(' ou ');

export function resolveType(t) {
  const name = String(t || '').replace(/^https?:\/\/schema\.org\//, '');
  if (RULES[name]) return name;
  if (ALIAS[name]) return ALIAS[name];
  return LOCAL.test(name) ? 'LocalBusiness' : null;
}

// Parcourt les blocs JSON-LD : renvoie les éléments, leurs manques et les erreurs de syntaxe
export function auditSchema(nodes) {
  const items = [], errors = [], ids = new Map();
  const flat = [];
  nodes.forEach((n, i) => {
    if (n.error) { errors.push({ block: i + 1, message: n.error }); return; }
    const arr = (Array.isArray(n.data) ? n.data : [n.data]).flatMap(x => x && Array.isArray(x['@graph']) ? x['@graph'].map(g => ({ '@context': x['@context'], ...g })) : [x]);
    arr.filter(x => x && typeof x === 'object').forEach(x => { flat.push({ x, block: i + 1 }); if (x['@id']) ids.set(x['@id'], x); });
  });
  for (const { x, block } of flat) {
    const types = [].concat(x['@type'] || []).map(t => String(t).replace(/^https?:\/\/schema\.org\//, ''));
    if (!types.length) { errors.push({ block, message: 'un élément n’a pas de @type' }); continue; }
    if (!x['@context']) errors.push({ block, message: `${types[0]} n’a pas de @context` });
    const kind = types.map(resolveType).find(Boolean) || null;
    const rule = kind && RULES[kind];
    // Les références { "@id": … } sont remplacées par l'élément visé
    const full = { ...x };
    for (const k of Object.keys(full)) { const v = first(full[k]); if (v && typeof v === 'object' && Object.keys(v).length === 1 && v['@id'] && ids.has(v['@id'])) full[k] = ids.get(v['@id']); }
    const miss = list => list.filter(p => !p.split('|').some(q => has(full, q)));
    items.push({
      types, block, name: typeof x.name === 'string' ? x.name : typeof x.headline === 'string' ? x.headline : '',
      kind, label: rule ? rule.label : types.join(', '), supported: !!rule, doc: rule ? (rule.doc.startsWith('https') ? rule.doc : DOC + rule.doc) : null,
      retired: types.map(t => t === 'Quiz' && /Flashcard/i.test(JSON.stringify(x)) ? null : RETIRED[t]).find(Boolean) || null, // les cartes de révision restent prises en charge
      missing: rule ? miss(rule.req) : [], advised: rule ? miss(rule.rec) : [], data: x
    });
    const rating = x.aggregateRating;
    if (rating && typeof rating === 'object' && !(has(rating, 'ratingValue') && (has(rating, 'ratingCount') || has(rating, 'reviewCount')))) items[items.length - 1].missing.push('aggregateRating.ratingValue et ratingCount');
  }
  return { items, errors, types: [...new Set(items.flatMap(i => i.types))] };
}

// Balisage périmé : prix, offre d'emploi ou événement dont la date est passée
export function expired(items, now) {
  const past = v => { const t = Date.parse(first(v)); return !isNaN(t) && t < now - 864e5; }, day = v => String(first(v)).slice(0, 10), out = [];
  for (const i of items) {
    if (i.kind === 'JobPosting' && past(i.data.validThrough)) out.push(`Offre d’emploi close le ${day(i.data.validThrough)}`);
    if (i.kind === 'Event' && past(i.data.endDate || i.data.startDate)) out.push(`Événement passé : ${i.name || day(i.data.startDate)}`);
    if (i.kind === 'Product') { const o = [].concat(i.data.offers || []).find(o => past(o?.priceValidUntil)); if (o) out.push(`Prix valable jusqu’au ${day(o.priceValidUntil)}`); }
  }
  return out;
}

export function findProp(items, prop) {
  for (const it of items) { const v = it.data?.[prop]; if (v) return v; }
  return null;
}

// ---- Générateur ----
export const TEMPLATES = {
  LocalBusiness: 'Commerce local', Restaurant: 'Restaurant', Organization: 'Organisation', ProfilePage: 'Page de profil', Article: 'Article', Product: 'Produit', Event: 'Événement', BreadcrumbList: 'Fil d’Ariane', VideoObject: 'Vidéo'
};
export function buildSchema(type, d) {
  const m = d.meta, img = m.og.image || d.images.find(i => i.dw > 200)?.src || '', social = Object.values(d.social || {});
  const site = m.og.site_name || m.title.split(/\s[|·\u2013\u2014-]\s/).pop() || m.host;
  const h1 = d.headings.find(h => h.level === 1)?.text || m.title;
  const base = { '@context': 'https://schema.org', '@type': type };
  const place = { '@type': 'PostalAddress', streetAddress: 'À COMPLÉTER', postalCode: 'À COMPLÉTER', addressLocality: 'À COMPLÉTER', addressCountry: 'CH' };
  const local = { ...base, name: site, url: m.origin + '/', image: img, telephone: d.contact.phones[0] || 'À COMPLÉTER', address: place, geo: { '@type': 'GeoCoordinates', latitude: 'À COMPLÉTER', longitude: 'À COMPLÉTER' }, openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '09:00', closes: '18:00' }], priceRange: 'À COMPLÉTER', sameAs: social };
  switch (type) {
    case 'Restaurant': return { ...local, servesCuisine: 'À COMPLÉTER', menu: 'À COMPLÉTER', acceptsReservations: true };
    case 'LocalBusiness': return local;
    case 'Organization': return { ...base, name: site, url: m.origin + '/', logo: m.icon || img, description: m.description, email: d.contact.emails[0] || 'À COMPLÉTER', telephone: d.contact.phones[0] || 'À COMPLÉTER', sameAs: social };
    case 'ProfilePage': return { ...base, dateModified: new Date().toISOString().slice(0, 10), mainEntity: { '@type': 'Person', name: h1, url: m.url, image: img, jobTitle: 'À COMPLÉTER', sameAs: social } };
    case 'Article': return { ...base, headline: h1, description: m.description, image: img ? [img] : [], datePublished: d.dates.published || 'À COMPLÉTER', dateModified: d.dates.modified || d.dates.published || 'À COMPLÉTER', author: { '@type': 'Person', name: m.author || 'À COMPLÉTER', url: 'À COMPLÉTER' }, publisher: { '@type': 'Organization', name: site, url: m.origin + '/' }, mainEntityOfPage: m.canonical || m.url };
    case 'Product': return { ...base, name: h1, description: m.description, image: img ? [img] : [], brand: { '@type': 'Brand', name: site }, sku: 'À COMPLÉTER', offers: { '@type': 'Offer', url: m.canonical || m.url, price: d.prices[0]?.amount || 'À COMPLÉTER', priceCurrency: d.prices[0]?.currency || 'CHF', availability: 'https://schema.org/InStock' } };
    case 'Event': return { ...base, name: h1, description: m.description, image: img ? [img] : [], startDate: 'À COMPLÉTER', endDate: 'À COMPLÉTER', eventStatus: 'https://schema.org/EventScheduled', location: { '@type': 'Place', name: 'À COMPLÉTER', address: place }, offers: { '@type': 'Offer', price: 'À COMPLÉTER', priceCurrency: 'CHF', url: m.url } };
    case 'VideoObject': return { ...base, name: h1, description: m.description, thumbnailUrl: img, uploadDate: 'À COMPLÉTER', duration: 'À COMPLÉTER', embedUrl: d.videos[0]?.src || 'À COMPLÉTER' };
    case 'BreadcrumbList': {
      const parts = new URL(m.url).pathname.split('/').filter(Boolean);
      const label = s => { let t = s; try { t = decodeURIComponent(s); } catch { /* garde l'original */ } t = t.replace(/\.\w+$/, '').replace(/[-_]+/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
      return { ...base, itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Accueil', item: m.origin + '/' }, ...parts.map((p, i) => ({ '@type': 'ListItem', position: i + 2, name: i === parts.length - 1 ? h1 : label(p), item: m.origin + '/' + parts.slice(0, i + 1).join('/') }))] };
    }
  }
  return base;
}
