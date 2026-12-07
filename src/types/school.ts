/** Shape of src/config/config.js. The type checker reports mistakes in that file. */
export interface Logo {
  src: string;
  alt: string;
  meanings?: { symbol: string; meaning: string }[];
}

/** A homepage banner image. Describe any text in the image in `alt`. */
export interface BannerImage {
  src: string;
  alt: string;
}

export interface PageLink {
  /** URL segment, e.g. "school-history" */
  slug: string;
  label: string;
  /** Short note shown on the placeholder page */
  description: string;
}

export interface WebsiteEntry {
  name: string;
  description: string;
  url: string;
  snapshot: string;
}

export interface WebsiteGroup {
  title: string;
  sites: WebsiteEntry[];
}

export interface StaffMember {
  name: string;
  role?: string;
  rank?: string;
  advisory?: string;
  photo?: string;
}

export interface SchoolHead {
  name: string;
  role: string;
  year: string;
  photo: string;
}

export interface Announcement {
  title: string;
  date: string;
  description: string;
  snapshot?: string;
  link?: string;
}

export interface Award {
  title: string;
  snapshot: string;
  description: string;
  year?: string;
}

export interface SchoolConfig {
  school: {
    /** Highlighted first line, e.g. "Mapaso" */
    shortName: string;
    /** Second line, e.g. "Elementary School" */
    nameSuffix: string;
    id: string;
    motto: string;
    logo: Logo;
    /** Logos shown in circles on the homepage welcome banner, left to right. */
    bannerLogos: Logo[];
    /** Up to four publication materials or photos for the homepage banner (1600 × 700 works best). */
    heroImages: BannerImage[];
    /** Delay between automatic hero slides, in milliseconds. */
    heroSlideIntervalMs: number;
    /** Public URL of the school's Facebook page, e.g. "https://www.facebook.com/YourPage". Leave empty to hide. */
    facebookPageUrl: string;
    /** How many Facebook posts the homepage shows under "Latest news" (1 to 10). */
    newsPostLimit: number;
  };
  theme: { primary: string; primaryDark: string; accent: string };
  /** Leave paragraphs empty to show a placeholder. One string per paragraph. */
  introduction: string[];
  schoolHead: {
    name: string;
    role: string;
    photo: string;
    fallbackPhoto: string;
    message: string[];
  };
  schoolDirectory: {
    leader: StaffMember;
    departments: { title: string; members: StaffMember[] }[];
  };
  schoolHistory: { introduction: string[]; foundedYear?: string; heads: SchoolHead[] };
  announcements: Announcement[];
  awards: Award[];
  aboutPages: PageLink[];
  deped: {
    /** Logo printed at the left of DepEd form headers (the Schools Division logo), relative to public/. */
    formLogo: string;
    vision: string;
    mission: { group: string; text: string }[];
    coreValues: { name: string; descriptor: string; meaning: string }[];
  };
  schoolMap: { latitude: number; longitude: number; label: string; zoom: number };
  websiteGroups: WebsiteGroup[];
  footer: {
    logos: Logo[];
    credit: { text: string; linkLabel: string; url: string };
  };
}
