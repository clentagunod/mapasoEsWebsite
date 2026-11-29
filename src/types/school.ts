/** Shape of src/config/config.js. The type checker reports mistakes in that file. */
export interface Logo {
  src: string;
  alt: string;
  meanings?: { symbol: string; meaning: string }[];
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
    /** One to four optional photos for the automatically advancing home banner. */
    heroImages: string[];
    /** Delay between automatic hero slides, in milliseconds. */
    heroSlideIntervalMs: number;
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
