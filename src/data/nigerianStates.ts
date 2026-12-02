import {
  InstitutionCategory,
  InstitutionLevel,
  PublicationStatus,
  VerificationStatus,
} from '../types';

export interface NigerianStateInfo {
  name: string;
  code: string;
  zone:
    | 'North Central'
    | 'North East'
    | 'North West'
    | 'South East'
    | 'South South'
    | 'South West';
  capital: string;
  majorLgas: string[];
}

export const NIGERIAN_STATES: NigerianStateInfo[] = [
  {
    name: 'Abia',
    code: 'AB',
    zone: 'South East',
    capital: 'Umuahia',
    majorLgas: ['Umuahia North', 'Umuahia South', 'Aba North', 'Aba South', 'Isuikwuato', 'Ohafia'],
  },
  {
    name: 'Adamawa',
    code: 'AD',
    zone: 'North East',
    capital: 'Yola',
    majorLgas: ['Yola North', 'Yola South', 'Girei', 'Mubi North', 'Mubi South', 'Numan'],
  },
  {
    name: 'Akwa Ibom',
    code: 'AK',
    zone: 'South South',
    capital: 'Uyo',
    majorLgas: ['Uyo', 'Ikot Ekpene', 'Eket', 'Oron', 'Ikot Abasi', 'Mkpat Enin'],
  },
  {
    name: 'Anambra',
    code: 'AN',
    zone: 'South East',
    capital: 'Awka',
    majorLgas: ['Awka South', 'Awka North', 'Nnewi North', 'Onitsha North', 'Ihiala', 'Aguata'],
  },
  {
    name: 'Bauchi',
    code: 'BA',
    zone: 'North East',
    capital: 'Bauchi',
    majorLgas: ['Bauchi', 'Azare (Katagum)', 'Misau', 'Toro', 'Jama’are', 'Ningi'],
  },
  {
    name: 'Bayelsa',
    code: 'BY',
    zone: 'South South',
    capital: 'Yenagoa',
    majorLgas: ['Yenagoa', 'Southern Ijaw', 'Ogbia', 'Sagbama', 'Brass', 'Nembe'],
  },
  {
    name: 'Benue',
    code: 'BE',
    zone: 'North Central',
    capital: 'Makurdi',
    majorLgas: ['Makurdi', 'Gboko', 'Otukpo', 'Katsina-Ala', 'Vandeikya', 'Guma'],
  },
  {
    name: 'Borno',
    code: 'BO',
    zone: 'North East',
    capital: 'Maiduguri',
    majorLgas: ['Maiduguri', 'Jere', 'Biu', 'Bama', 'Konduga', 'Gwoza'],
  },
  {
    name: 'Cross River',
    code: 'CR',
    zone: 'South South',
    capital: 'Calabar',
    majorLgas: ['Calabar Municipal', 'Calabar South', 'Ogoja', 'Ikom', 'Obudu', 'Akamkpa'],
  },
  {
    name: 'Delta',
    code: 'DE',
    zone: 'South South',
    capital: 'Asaba',
    majorLgas: ['Oshimili South', 'Ethiope East', 'Warri South', 'Uvwie', 'Ughelli North', 'Sapele'],
  },
  {
    name: 'Ebonyi',
    code: 'EB',
    zone: 'South East',
    capital: 'Abakaliki',
    majorLgas: ['Abakaliki', 'Ezza North', 'Afikpo North', 'Ikwo', 'Ohaozara', 'Izzi'],
  },
  {
    name: 'Edo',
    code: 'ED',
    zone: 'South South',
    capital: 'Benin City',
    majorLgas: ['Oredo', 'Egor', 'Ikpoba-Okha', 'Ovia North-East', 'Etsako West', 'Esan West'],
  },
  {
    name: 'Ekiti',
    code: 'EK',
    zone: 'South West',
    capital: 'Ado-Ekiti',
    majorLgas: ['Ado-Ekiti', 'Ikole', 'Oye', 'Ijero', 'Ikere', 'Ido-Osi'],
  },
  {
    name: 'Enugu',
    code: 'EN',
    zone: 'South East',
    capital: 'Enugu',
    majorLgas: ['Nsukka', 'Enugu North', 'Enugu South', 'Enugu East', 'Nkanu West', 'Udi'],
  },
  {
    name: 'FCT Abuja',
    code: 'FC',
    zone: 'North Central',
    capital: 'Abuja',
    majorLgas: ['Abuja Municipal (AMAC)', 'Bwari', 'Gwagwalada', 'Kuje', 'Kwali', 'Abaji'],
  },
  {
    name: 'Gombe',
    code: 'GO',
    zone: 'North East',
    capital: 'Gombe',
    majorLgas: ['Gombe', 'Akko', 'Billiri', 'Kaltungo', 'Dukku', 'Yamaltu/Deba'],
  },
  {
    name: 'Imo',
    code: 'IM',
    zone: 'South East',
    capital: 'Owerri',
    majorLgas: ['Owerri Municipal', 'Owerri West', 'Owerri North', 'Orlu', 'Okigwe', 'Mbaitoli'],
  },
  {
    name: 'Jigawa',
    code: 'JI',
    zone: 'North West',
    capital: 'Dutse',
    majorLgas: ['Dutse', 'Hadejia', 'Kazaure', 'Gumel', 'Ringim', 'Birnin Kudu'],
  },
  {
    name: 'Kaduna',
    code: 'KD',
    zone: 'North West',
    capital: 'Kaduna',
    majorLgas: ['Sabon Gari', 'Zaria', 'Kaduna North', 'Kaduna South', 'Chikun', 'Kafanchan (Jema’a)'],
  },
  {
    name: 'Kano',
    code: 'KN',
    zone: 'North West',
    capital: 'Kano',
    majorLgas: ['Kano Municipal', 'Gwale', 'Nassarawa', 'Tarauni', 'Ungogo', 'Wudil'],
  },
  {
    name: 'Katsina',
    code: 'KT',
    zone: 'North West',
    capital: 'Katsina',
    majorLgas: ['Katsina', 'Daura', 'Funtua', 'Dutsin-Ma', 'Malumfashi', 'Batagarawa'],
  },
  {
    name: 'Kebbi',
    code: 'KE',
    zone: 'North West',
    capital: 'Birnin Kebbi',
    majorLgas: ['Birnin Kebbi', 'Argungu', 'Yauri', 'Zuru', 'Aliero', 'Jega'],
  },
  {
    name: 'Kogi',
    code: 'KO',
    zone: 'North Central',
    capital: 'Lokoja',
    majorLgas: ['Lokoja', 'Dekina', 'Okene', 'Kabba/Bunu', 'Idah', 'Ankpa'],
  },
  {
    name: 'Kwara',
    code: 'KW',
    zone: 'North Central',
    capital: 'Ilorin',
    majorLgas: ['Ilorin South', 'Ilorin West', 'Ilorin East', 'Offa', 'Moro', 'Irepodun'],
  },
  {
    name: 'Lagos',
    code: 'LA',
    zone: 'South West',
    capital: 'Ikeja',
    majorLgas: ['Lagos Mainland', 'Ikeja', 'Yaba', 'Eti-Osa', 'Ojo', 'Epe', 'Ikorodu', 'Surulere'],
  },
  {
    name: 'Nasarawa',
    code: 'NA',
    zone: 'North Central',
    capital: 'Lafia',
    majorLgas: ['Lafia', 'Keffi', 'Akwanga', 'Nasarawa', 'Karu', 'Doma'],
  },
  {
    name: 'Niger',
    code: 'NI',
    zone: 'North Central',
    capital: 'Minna',
    majorLgas: ['Bosso', 'Chanchaga', 'Bida', 'Suleja', 'Kontagora', 'Lapai'],
  },
  {
    name: 'Ogun',
    code: 'OG',
    zone: 'South West',
    capital: 'Abeokuta',
    majorLgas: ['Ado-Odo/Ota', 'Abeokuta South', 'Odeda', 'Sagamu', 'Ijebu Ode', 'Ikenne'],
  },
  {
    name: 'Ondo',
    code: 'ON',
    zone: 'South West',
    capital: 'Akure',
    majorLgas: ['Akure South', 'Owo', 'Ondo West', 'Okitipupa', 'Akoko North-East', 'Ile-Oluji'],
  },
  {
    name: 'Osun',
    code: 'OS',
    zone: 'South West',
    capital: 'Osogbo',
    majorLgas: ['Ife Central', 'Osogbo', 'Olorunda', 'Ede North', 'Iwo', 'Ilesa East'],
  },
  {
    name: 'Oyo',
    code: 'OY',
    zone: 'South West',
    capital: 'Ibadan',
    majorLgas: ['Ibadan North', 'Ibadan South-West', 'Ogbomoso North', 'Oyo East', 'Ido', 'Akinyele'],
  },
  {
    name: 'Plateau',
    code: 'PL',
    zone: 'North Central',
    capital: 'Jos',
    majorLgas: ['Jos North', 'Jos South', 'Barkin Ladi', 'Pankshin', 'Shendam', 'Mangu'],
  },
  {
    name: 'Rivers',
    code: 'RI',
    zone: 'South South',
    capital: 'Port Harcourt',
    majorLgas: ['Obio/Akpor', 'Port Harcourt', 'Eleme', 'Ikwerre', 'Bonny', 'Ahoada East'],
  },
  {
    name: 'Sokoto',
    code: 'SO',
    zone: 'North West',
    capital: 'Sokoto',
    majorLgas: ['Sokoto North', 'Sokoto South', 'Wamakko', 'Bodinga', 'Tambuwal', 'Gwadabawa'],
  },
  {
    name: 'Taraba',
    code: 'TA',
    zone: 'North East',
    capital: 'Jalingo',
    majorLgas: ['Jalingo', 'Wukari', 'Takum', 'Sardauna', 'Bali', 'Zing'],
  },
  {
    name: 'Yobe',
    code: 'YO',
    zone: 'North East',
    capital: 'Damaturu',
    majorLgas: ['Damaturu', 'Potiskum', 'Nguru', 'Gashua (Bade)', 'Geidam', 'Buni Yadi'],
  },
  {
    name: 'Zamfara',
    code: 'ZA',
    zone: 'North West',
    capital: 'Gusau',
    majorLgas: ['Gusau', 'Kaura Namoda', 'Talata Mafara', 'Anka', 'Tsafe', 'Bungudu'],
  },
];

export const EDUCATION_LEVEL_LABELS: Record<InstitutionLevel, string> = {
  federal_university: 'Federal University',
  state_university: 'State University',
  private_university: 'Private University',
  polytechnic: 'Polytechnic',
  monotechnic: 'Monotechnic',
  college_of_education: 'College of Education',
  specialised_institution: 'Specialised Institution',
  secondary: 'Secondary School',
  vocational: 'Technical & Vocational',
  primary: 'Primary School',
  nursery: 'Nursery School',
};

export const INSTITUTION_CATEGORY_LABELS: Record<InstitutionCategory, string> = {
  university: 'University',
  polytechnic: 'Polytechnic',
  college_of_education: 'College of Education',
  monotechnic: 'Monotechnic',
  technical_vocational: 'Technical & Vocational',
  secondary_school: 'Secondary School',
  primary_school: 'Primary School',
  nursery_school: 'Nursery School',
  specialised_institution: 'Specialised Institution',
};

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  verified: 'Verified Record',
  pending_verification: 'Pending Verification',
  draft: 'Draft Entry',
  unverified: 'Unverified',
  flagged: 'Flagged for Review',
  rejected: 'Rejected',
};

export const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  published: 'Published',
  unpublished: 'Unpublished',
  archived: 'Archived',
};
