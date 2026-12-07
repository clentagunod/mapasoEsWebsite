/**
 * SCHOOL CONFIGURATION
 * To reuse this website for another school, edit this file and replace the
 * images in public/assets. You do not need to touch any component.
 * Image paths are relative to the "public" folder.
 *
 * @type {import('../types/school').SchoolConfig}
 */
export const config = {
  school: {
    shortName: 'Mapaso',
    nameSuffix: 'Elementary School',
    id: '128522',
    motto: 'Cabin of the Potential Talents',
    logo: {
      src: '/assets/logo/school-logo.png',
      alt: 'Mapaso Elementary School logo',
      meanings: [
        { symbol: 'The School Name', meaning: 'The words “MAPASO ELEMENTARY SCHOOL” encircling the emblem establish the identity of the institution. They represent the school community composed of learners, teachers, parents, and stakeholders working together toward the shared goal of providing meaningful and quality education.' },
        { symbol: 'The Globe', meaning: 'The globe represents the wider world of learning and the important role of education in preparing learners for a changing and interconnected society. It symbolizes the school’s aspiration to develop learners who are knowledgeable, responsible, and capable of contributing to their community and the world around them.' },
        { symbol: 'The Torch', meaning: 'The torch stands for the light of knowledge and education. Its flame symbolizes enlightenment, inspiration, and the continuous pursuit of learning. It reflects the school’s role in guiding learners toward greater understanding, discovery, and personal growth.' },
        { symbol: 'The Open Book', meaning: 'The open book represents learning, literacy, knowledge, and education. Positioned at the heart of the emblem, it emphasizes that learning is central to the mission of Mapaso Elementary School and serves as a foundation for developing the skills, values, and potential of every learner.' },
        { symbol: 'The Laurel Branches', meaning: 'The laurel branches symbolize achievement, honor, and excellence. Their presence reflects the aspirations of the Mapaso Elementary School community to recognize hard work, celebrate accomplishments, and encourage learners and personnel to continually strive for excellence.' },
        { symbol: 'The Vibrant Colors', meaning: 'The yellow, orange, and red colors surrounding the emblem give the logo a strong and energetic character. They may be viewed as representing hope, enthusiasm, courage, determination, and the vibrant potential of the school community. Together, the colors create an image of a school that values energy, growth, and continuous progress.' },
        { symbol: 'The Year 1986', meaning: 'The year 1986, placed at the bottom of the emblem, represents an important part of the school’s history and institutional identity. It serves as a reminder of the school’s beginnings and the years of service dedicated to educating and developing learners in the Mapaso community.' },
      ],
    },
    // Circular logos on the orange welcome banner of the homepage.
    bannerLogos: [
      { src: '/assets/deped-seal.webp', alt: 'Department of Education (Kagawaran ng Edukasyon) seal' },
      { src: '/assets/logo/school-logo.png', alt: 'Mapaso Elementary School logo' },
    ],
    // Publication materials or photos for the homepage banner (up to 4, 1600 × 700 works best).
    // Write any text that appears in the image into "alt" so screen readers can announce it.
    heroImages: [
      { src: '/assets/hero1.png', alt: 'Mapaso Elementary School campus' },
      { src: '/assets/hero2.jpg', alt: 'Learners and teachers of Mapaso Elementary School' },
      { src: '/assets/hero3.jpg', alt: 'School activity at Mapaso Elementary School' },
    ],
    heroSlideIntervalMs: 6000,
    // The school's public Facebook page, e.g. 'https://www.facebook.com/YourPageName'.
    // Latest news is pulled from it automatically. See FACEBOOK-SETUP.md.
    facebookPageUrl: 'https://www.facebook.com/profile.php?id=61595238291408#',
    newsPostLimit: 5,
  },

  theme: {
    primary: '#C9450E',
    primaryDark: '#7A2907',
    accent: '#e4ad47',
  },

  // Example: ['First paragraph.', 'Second paragraph.']
  introduction: ["Mapaso Elementary School is located in Purok 3 Sitio Mapaso, Barangay San Roque, Municipality of New Bataan, Province of Davao de Oro, under the Davao Region (Region XI). The school is positioned along New Bataan Road, is accessible to learners and community members. The catchment area of the school primarily covers some Purok in Barangay San Roque composed of Purok 3, Purok 3A, Purok 3B, and Purok 3C."],

  schoolHead: {
    name: 'Leofil C. Hingpit',
    role: 'Head Teacher II / School Head',
    photo: '/assets/school-head.png',
    fallbackPhoto: '/assets/school-head-placeholder.svg',
    message: ["Welcome to the official website of Mapaso Elementary School — a new platform that strengthens our connection with learners, parents, teachers, stakeholders, and the community. Through this website, we aim to provide accessible information, showcase our achievements, and promote transparency and collaboration in delivering quality education. May this digital space serve as a bridge that brings us closer together in our shared commitment to nurturing young minds and building a brighter future for every Mapaso learner. "],
  },

  // Directory order is visual order. Add departments and staff as needed.
  // Staff role, rank, advisory, and photo are optional.
  schoolDirectory: {
    leader: { name: 'LEOFIL C. HINGPIT', role: 'School Head', rank: 'Head Teacher II', photo: '/assets/school-head.png' },
    departments: [
      { title: 'Teaching Personnel (Key Stage 1)', members: [
        {name: 'MICHELLE B. LASARTE', rank: 'Teacher III', advisory: "Kinder Mango", photo: '/assets/michellelasarte.png' },
        {name: 'ROCEL S. BELAYO', rank: 'Teacher I', advisory: "Grade 1 Cherry", photo: '/assets/rocelbelayo.png' },
        {name: 'TRISHIA MAE C. DAGOHOY', rank: 'Teacher III', advisory: "Grade 2 Melon", photo: '/assets/trishiamae.png' },
        {name: 'ESTRELLITA E. COROTAN', rank: 'Teacher I', advisory: "Grade 3 Banana", photo: '/assets/estrellitacorotan.png'},
      ] },
      { title: 'Teaching Personnel (Key Stage 2)', members: [
        {name: 'VENUS F. CANO', rank: 'Teacher I', advisory: "Grade 4 Durian", photo: '/assets/venuscano.png'},
        {name: 'JOAN T. BONGAWAN', rank: 'Teacher III', advisory: "Grade 5 Grapes", photo: '/assets/joantbongawan.png'},
        {name: 'JELY GRACE L. AGSOY', rank: 'Teacher I', advisory: "Grade 6 Pomelo", photo: '/assets/jelygraceagsoy.png'},
        {name: 'KRENESSA G. CASAGDA', rank: 'Teacher I', advisory: "Subject Teacher", photo: '/assets/knessacasagda.png'},

      ] },
      { title: 'Non-Teaching Personnel', members: [
        {name: 'HARLY G. GINGO', role: 'Administrative Officer II', rank: '', photo: '/assets/harlygingo.png' },
        {name: 'NEIL RYAN B. DAGOHOY', role: 'Administrative Support Staff', rank: '', photo: '/assets/neilryandagohoy.png' },
      ] },
    ],
  },

  // Add one paragraph per introduction item and one entry per former/current head.
  schoolHistory: {
    foundedYear: '1986',
    introduction: [
      "Mapaso Elementary School was formerly a multi-grade school located in Purok 3, Sitio Mapaso, San Roque, New Bataan, Davao del Norte, now Davao de Oro. It is approximately two (2) kilometers away from Barangay San Roque, New Bataan. Mrs. Cecilia Dingding was the first teacher of Mapaso Elementary School, serving forty-two (42) learners. She was a PTA-paid teacher. Initially, the forty-two (42) learners were temporarily accommodated at the Purok 3 Center. The school began its operations on June 6, 1986. On January 9, 1987, Mrs. Dingding was transferred to Barabat Elementary School in Cagan, Andap, New Bataan, Davao del Norte, now Davao de Oro. She was replaced by Mrs. Narcisa Comaling Adaptar, who was also a PTA-paid teacher. On May 22, 1987, the Bagong Lipunan Building, consisting of two classrooms, was constructed and designated as Building No. 1. During School Year 1987-1988, the school was managed by Mr. Marcelino G. Delos Reyes, who served as Teacher-in-Charge, together with Mrs. Narcisa Comaling Adaptar. The school was managed peacefully under his leadership. In the following school year, he was transferred to another school and was replaced by Mr. Vicente Casento. In 1991, Mr. Casento was transferred to another school and was replaced by Mrs. Cecilia Dingding, who was joined by a new teacher, Mrs. Clarita D. Buhia. On September 25, 1994, another development took place with the construction of a conventional-type building consisting of one classroom, designated as the Building No. 2 Annex. During School Year 1994-1995, the school became an incomplete elementary school, offering primary-level education. On July 20, 1997, another building with two (2) classrooms was constructed. During School Year 1997-1998, the school became a complete elementary school. On January 5, 2015, the Department of Education (DepEd) constructed a one-storey building with four (4) classrooms. This development provided additional classroom space for the learners of Mapaso Elementary School. The school has been managed by the following administrators, each bringing different leadership styles and management skills to its development:"
    ],
    heads: [

      {name: 'Marcelino G. Delos Reyes', role: 'Teacher-In-Charge', year: '1987-1988', photo: '/assets/marcelinodelosreyes.png'},
      {name: 'Vicente Casento', role: 'Teacher-In-Charge', year: '1988-1991', photo: '/assets/vicentecasento.png'},
      {name: 'Cecilia S. Dingding', role: 'TIC/Head Teacher I', year: '1991-2005/2009-2016', photo: '/assets/ceciliadingding.png'},
      {name: 'Estrella P. Calape', role: 'School Principal I', year: '2005-2009', photo: '/assets/estrellacalape.png'},
      {name: 'Lilybet M. Relampagos', role: 'School Principal I', year: '2016-2019', photo: '/assets/lilybetrelampagos.png'},
      {name: 'Diomedes C. Calicdan', role: 'School Principal IV', year: '2019-2021', photo: '/assets/diomedescalicdan.png'},
      {name: 'Jennie D. Calape', role: 'Officer-In-Charge', year: '2021-2024', photo: '/assets/jenniecalape.png'},
      {name: 'Wilberto T. Bugani', role: 'Teacher-In-Charge', year: '2024-2026', photo: '/assets/wilbertobugani.png'},
      {name: 'Leofil C. Hingpit', role: 'Head Teacher II', year: '2026 - Present', photo: '/assets/leofilhingpit.png'},
    ], // { name, role, year, photo }
  },

  // Add announcements as { title, date, description, snapshot?, link? }.
  announcements: [],

  // Add awards as { title, snapshot, description, year? }.
  awards: [],

  // Each entry becomes a dropdown item AND a page at /about/<slug>.
  aboutPages: [
    { slug: 'vision-mission-core-values', label: 'DepEd Vision, Mission & Core Values', description: 'The DepEd vision, mission and core values.' },
    { slug: 'school-logo', label: 'School Logo', description: 'The school logo and its meaning.' },
    { slug: 'school-map', label: 'School Map', description: 'Map of the school campus.' },
    { slug: 'school-directory', label: 'School Directory', description: 'The school hierarchy.' },
    { slug: 'school-history', label: 'School History', description: 'How the school began and grew.' },
    { slug: 'citizens-charter', label: "Citizen's Charter", description: 'School services, requirements and processing times.' },
  ],

  // DepEd commitments. Edit these arrays to keep the presentation consistent as content grows.
  deped: {
    // Logo printed at the left of the header of DepEd forms (leave application, leave card).
    // Use the Schools Division logo. Path relative to public/.
    formLogo: '/assets/logo/division-davao-de-oro.png',
    vision: 'We dream of Filipinos who passionately love their country and whose values and competencies enable them to realize their full potential and contribute meaningfully to building the nation. As a learner-centered public institution, the Department of Education continuously improves itself to better serve its stakeholders.',
    mission: [
      { group: 'Students', text: 'learn in a child-friendly, gender-sensitive, safe, and motivating environment.' },
      { group: 'Teachers', text: 'facilitate learning and constantly nurture every learner.' },
      { group: 'Administrators and staff', text: 'as stewards of the institution, ensure an enabling and supportive environment for effective learning to happen.' },
      { group: 'Family, community, and other stakeholders', text: 'are actively engaged and share responsibility for developing life-long learners.' },
    ],
    coreValues: [
      { name: 'Maka-Diyos', descriptor: 'Faith and compassion', meaning: 'Living with faith, kindness, and respect for the dignity of others.' },
      { name: 'Makatao', descriptor: 'Care for people', meaning: 'Treating every person with empathy, fairness, and respect.' },
      { name: 'Makakalikasan', descriptor: 'Care for creation', meaning: 'Protecting and caring for the environment we share.' },
      { name: 'Makabansa', descriptor: 'Love of country', meaning: 'Serving the nation and honoring our shared identity.' },
    ],
  },

  // Campus map settings. Update coordinates and label to the school's verified location.
  schoolMap: {
    latitude: 7.5777009,
    longitude: 126.1503679,
    label: 'Mapaso Elementary School, New Bataan, Davao de Oro',
    zoom: 16,
  },

  // Add sites as: { name, description, url, snapshot: '/assets/websites/my-site.png' }
  websiteGroups: [
    {
      title: 'Custom',
      sites: [
        { name: 'E-Dash', description: 'Project E-Dash  is a web-based, login-secured school information system designed to streamline the recording, monitoring, and presentation of learner enrollment data. It provides authorized school personnel with organized and updated enrollment information, summaries, and dashboards for faster reporting, monitoring, and data-driven decision-making.', url: 'https://edash.online', snapshot: '/assets/websites/edash.png' },
      ],
    },
    {
      title: 'Official',
      sites: [
        { name: 'TALA System', description: "TALA System  is the Department of Education's (DepEd) official registration, inventory, and property management platform accessible at tala.deped.gov.ph", url: 'https://tala.deped.gov.ph/school/login/?next=/submission/hL2Gj/', snapshot: '/assets/websites/tala.png' },
        { name: 'INSIGHTED Portal', description: "InsightED in the Department of Education (DepEd) is a unified web and mobile application designed to streamline school data collection, personnel management (such as eSF7 reports), and infrastructure tracking. It serves as the data collection arm for DepEd's STRIDE (Strategic Resource Inventory for Deployment Efficiency) FileSystem.", url: 'https://stride.deped.gov.ph/insighted/', snapshot: '/assets/websites/insighted.png' },
        { name: 'LRMIS', description: 'LRMIS a centralized platform developed by the Department of Education (DepEd) to track, catalog, register, distribute, monitor, and manage learning resources across all governance levels.', url: 'https://lrmis.deped.gov.ph/', snapshot: '/assets/websites/lrmis.png' },
        { name: 'OCAVAS', description: "OCAVAS is the official digital platform managed by the Department of Education Records Division – Administrative Service for processing Certification, Authentication, and Verification (CAV) of basic education school records.", url: 'https://ocavas.deped.gov.ph/registration?level=school&token=09ba57c157ee62bc35d52ef34aaa3ac2&region=134&division=545', snapshot: '/assets/websites/ocavas.png' },
        { name: 'FTAD Portal', description: 'In the Department of Education (DepEd), FTAD stands for the Field Technical Assistance Division. Operating at the Regional Office level, it provides customized guidance, resources, and enabling interventions to Schools Division Offices (SDOs) and schools to help them improve their leadership, management, and overall educational outcomes.', url: 'https://ftad.depedmis.com/homepage', snapshot: '/assets/websites/ftad.png' },
        { name: 'LIS Portal', description: 'In the Department of Education (DepEd), LIS stands for Learner Information System. It is a centralized, web-based database used by public and private schools in the Philippines to register, track, and manage student data, including enrollment history, academic performance, and basic student profiles. The system assigns every student a unique Learner Reference Number (LRN), which stays with them throughout their entire basic education. Teachers and school administrators use the LIS to process enrollments, manage class masterlists, upload grades, and generate official electronic school forms. ', url: 'https://lis.deped.gov.ph/uis/login', snapshot: '/assets/websites/lis.jpg' },
        { name: 'MIS Portal', description: "In DepEd, MIS stands for Management Information System. It refers to the department's digital infrastructure, software, and databases used to manage, process, and store educational, student, and personnel data to streamline operations and deliver faster services. ", url: 'https://depedddo-mis.online/log_in', snapshot: '/assets/websites/doors.png' },
        { name: 'DDO Website', description: 'This is the official website of the Division Office. Stay updated with the latest announcements, issuances, and transparency reports.', url: 'https://deped-ddo.com/', snapshot: '/assets/websites/ddo.png' },
        { name: 'HRIS Portal', description: 'In the Department of Education (DepEd), HRIS stands for Human Resource Information System. It is a centralized digital platform used to automate personnel management, securely store employee data, and streamline administrative services for teaching and non-teaching staff. ', url: 'http://122.54.124.222/login.aspx?ReturnUrl=%2F', snapshot: '/assets/websites/hris.png' },
        { name: 'List of Administrative Officer II', description: 'List of all Administrative Officers II across Davao de Oro Division.', url: 'https://docs.google.com/spreadsheets/d/1BxBdWO65otI8PokoZBjUEdOpZ4AanJwS/edit?rtpof=true&sd=true&gid=761189492#gid=761189492', snapshot: '/assets/websites/adminlist.jpg' },
      ],
    },
  ],

  footer: {
    logos: [
      { src: '/assets/logo/deped.png', alt: 'Department of Education' },
      { src: '/assets/logo/bagong-pilipinas.png', alt: 'Bagong Pilipinas' },
      { src: '/assets/logo/division-davao-de-oro.png', alt: 'Schools Division of Davao de Oro' },
      { src: '/assets/logo/kagawaran-ng-edukasyon.png', alt: 'Kagawaran ng Edukasyon, Purok ng New Bataan' },
      { src: '/assets/logo/school-logo.png', alt: 'Mapaso Elementary School' },
    ],
    credit: { text: 'Courtesy of', linkLabel: 'ClentIndustries', url: 'https://clentindustries.vercel.app/' },
  },
};
