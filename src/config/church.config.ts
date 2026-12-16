/** Defaults used until an administrator saves settings in Admin -> Church settings. */
export const churchDefaults = {
  name: 'RCCG Kingdom Diplomats',
  tagline: 'Ambassadors of the Kingdom',
  logoUrl: '',
  heroImageUrl: '',
  primaryColor: '#1e3a8a',
  accentColor: '#b45309',
  welcome: 'Welcome. We are glad you are here.',
  about: '',
  vision: '',
  mission: '',
  leadership: '',
  address: '',
  phone: '',
  email: '',
  whatsapp: '',
  facebook: '',
  youtube: '',
  instagram: '',
  currency: 'NGN',
  timezone: 'Africa/Lagos',
};
export type ChurchSettings = typeof churchDefaults;
