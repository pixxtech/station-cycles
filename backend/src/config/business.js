/**
 * Station Bicycles shop facts, used for the crawler-readable homepage, llms.txt and the reviews page.
 * Keep these identical to the Google Business Profile (name, address, phone, hours): search engines
 * and AI assistants trust a business more when every source agrees.
 */
export const BUSINESS = {
  name: 'Station Bicycles',
  alsoKnownAs: ['Station Cycles', 'Station Bicycle Walthamstow'],
  summary: 'Bike shop in Walthamstow, East London, selling second hand (used) bicycles, new bicycles, '
    + 'electric bikes, kids bikes and accessories, with a bicycle repair and servicing workshop. '
    + 'Used bicycles are fully serviced before sale, and we also buy bikes for cash.',
  street: '1 Upper Walthamstow Road',
  locality: 'Walthamstow, London',
  postcode: 'E17 3QG',
  // Wording from the old site's Contact Us page.
  directions: 'Just beside Wood Street train station (Liverpool Street to Chingford line). '
    + 'By bus: route 230 from Walthamstow Central to the Wood Street stop in front of the shop. '
    + 'By Tube: Walthamstow Central (Victoria line).',
  parking: 'Drop off and pick up directly outside the shop during opening hours. Pay & display parking at the front of the shop.',
  phone: '020 8520 6988',
  phoneIntl: '+442085206988',
  whatsapp: '+44 7460 306205',
  email: 'info@stationbicycles.co.uk',
  hours: [
    ['Monday to Friday', '9:00am – 6:30pm'],
    ['Saturday', '9:00am – 6:00pm'],
    ['Sunday', '11:00am – 5:00pm'],
    ['Bank Holidays', '10:00am – 5:00pm']
  ],
  googleMapsUrl: 'https://goo.gl/maps/r1MeaehDUwz',
  // The Google Business Profile "Ask for reviews" link (https://g.page/r/.../review).
  googleReviewUrl: process.env.GOOGLE_REVIEW_URL || 'https://goo.gl/maps/r1MeaehDUwz'
};
