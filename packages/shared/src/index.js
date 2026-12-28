export const GH_SCHOOLS = [
  { id: 'UG', name: 'University of Ghana' },
  { id: 'KNUST', name: 'Kwame Nkrumah University of Science and Technology' },
  { id: 'ASHESI', name: 'Ashesi University' },
  { id: 'RMU', name: 'Regional Maritime University' },
  { id: 'GCTU', name: 'Ghana Communication Technology University' },
  { id: 'AIT', name: 'Accra Institute of Technology' }
];

export const TECH_TAGS = [
  'React', 'Vue', 'Next.js', 'Vite', 'Node.js', 'Express', 
  'Python', 'Django', 'Flask', 'PostgreSQL', 'MongoDB', 
  'Prisma', 'TailwindCSS', 'SCSS', 'TypeScript', 'AI/ML'
];

// Suggestions for profiles; people can type others
export const SKILLS = [
  'Python', 'JavaScript', 'TypeScript', 'Java', 'C/C++', 'React', 'Node.js', 'Flutter', 'SQL',
  'Machine learning', 'Data analysis', 'UI/UX design', 'Figma', 'Cybersecurity', 'Networking',
  'DevOps', 'Embedded systems', 'Testing', 'Technical writing', 'Project management', 'Pitching'
];

export const DISCUSSION_TOPICS = ['General', 'Career', 'Learning', 'Tools', ...TECH_TAGS];

export const OPPORTUNITY_TYPES = [
  { id: 'INTERNSHIP', label: 'Internship' },
  { id: 'JOB', label: 'Job' },
  { id: 'NATIONAL_SERVICE', label: 'National service' },
  { id: 'HACKATHON', label: 'Hackathon' },
  { id: 'EVENT', label: 'Event' }
];

// Who a project can ask for; the API keeps the same list
export const PROJECT_ROLES = [
  'Tester', 'Frontend developer', 'Backend developer', 'Mobile developer',
  'UI/UX designer', 'Data & AI developer', 'Technical writer', 'Mentor'
];

// Who a hackathon team needs; the API keeps the same list
export const TEAM_ROLES = [
  'Frontend developer', 'Backend developer', 'Mobile developer', 'UI/UX designer',
  'Data & AI developer', 'Hardware builder', 'Pitch & slides', 'Team lead'
];

// Fits a job, an internship or a hackathon theme alike
export const ANY_FIELD = 'Any field';
export const OPPORTUNITY_FIELDS = [
  'Software engineering', 'Web development', 'Mobile development', 'Data & AI', 'Cybersecurity',
  'Cloud & DevOps', 'Networking & IT support', 'UI/UX design', 'Product management', 'Hardware & robotics'
];

export const LOCATIONS = [
  'Accra', 'Tema', 'Kumasi', 'Takoradi', 'Cape Coast', 'Tamale',
  'Elsewhere in Ghana', 'Remote', 'Outside Ghana'
];

export const formatUpvoteCount = (count) => {
  if (count >= 1000) return (count / 1000).toFixed(1) + 'k';
  return count.toString();
};