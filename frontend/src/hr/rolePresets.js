// Ready-made roles and the skills usually asked for. HR picks a role from the dropdown on the
// Base Skills page and only has to tick / untick skills. Skill names match what the resume reader
// recognises (backend/hr/skills.js), so scoring works without any typing.
export const ROLE_PRESETS = [
  { role: 'Graphic Designer', skills: ['Photoshop', 'Illustrator', 'InDesign', 'CorelDRAW', 'Figma', 'Canva', 'Typography', 'Branding', 'Logo Design', 'Graphic Design'] },
  { role: 'UI/UX Designer', skills: ['Figma', 'Adobe XD', 'Sketch', 'Wireframing', 'Prototyping', 'UI Design', 'UX Design', 'Photoshop', 'Illustrator', 'HTML', 'CSS'] },
  { role: 'Video Editor', skills: ['Premiere Pro', 'After Effects', 'Final Cut Pro', 'DaVinci Resolve', 'CapCut', 'Video Editing', 'Motion Graphics', 'Photoshop', 'Audition'] },
  { role: 'Motion Graphics Designer', skills: ['After Effects', 'Illustrator', 'Photoshop', 'Premiere Pro', 'Cinema 4D', 'Blender', 'Motion Graphics', 'Animation'] },
  { role: 'Social Media Executive', skills: ['Social Media Marketing', 'Content Creation', 'Canva', 'Meta Business Suite', 'Hootsuite', 'Buffer', 'Content Strategy', 'Video Editing', 'Copywriting', 'Google Analytics'] },
  { role: 'Digital Marketing Executive', skills: ['SEO', 'SEM', 'Google Ads', 'Meta Ads', 'Google Analytics', 'Email Marketing', 'Mailchimp', 'Digital Marketing', 'Content Strategy', 'Lead Generation'] },
  { role: 'Content Writer', skills: ['Content Writing', 'Copywriting', 'SEO', 'Storytelling', 'Content Strategy', 'WordPress', 'Market Research', 'Communication'] },
  { role: 'Frontend Developer', skills: ['HTML', 'CSS', 'JavaScript', 'TypeScript', 'React', 'Redux', 'Tailwind CSS', 'Bootstrap', 'Git', 'REST API', 'Figma'] },
  { role: 'Backend Developer', skills: ['Node.js', 'Express.js', 'MongoDB', 'SQL', 'MySQL', 'PostgreSQL', 'REST API', 'Python', 'Docker', 'AWS', 'Git'] },
  { role: 'MERN Stack Developer', skills: ['JavaScript', 'React', 'Node.js', 'Express.js', 'MongoDB', 'HTML', 'CSS', 'Redux', 'REST API', 'Git'] },
  { role: 'WordPress Developer', skills: ['WordPress', 'PHP', 'HTML', 'CSS', 'JavaScript', 'MySQL', 'Elementor', 'WooCommerce', 'SEO'] },
  { role: 'Mobile App Developer', skills: ['Flutter', 'React Native', 'Kotlin', 'Swift', 'Android', 'Firebase', 'REST API', 'Git'] },
  { role: 'Business Development Executive', skills: ['Business Development', 'Lead Generation', 'Sales', 'Negotiation', 'Client Handling', 'Market Research', 'Communication', 'HubSpot', 'Salesforce'] },
  { role: 'HR Executive', skills: ['Recruitment', 'Onboarding', 'Payroll', 'Employee Engagement', 'Interviewing', 'MS Excel', 'Communication', 'Team Management'] },
  { role: 'Accountant', skills: ['Tally', 'MS Excel', 'GST', 'Accounting', 'Bookkeeping', 'Taxation', 'Payroll', 'Data Analysis'] },
  { role: 'Project Manager', skills: ['Project Management', 'Team Management', 'Jira', 'Trello', 'Asana', 'Communication', 'Leadership', 'Time Management'] },
  { role: 'Photographer / Videographer', skills: ['Photography', 'Videography', 'Photo Editing', 'Video Editing', 'Lightroom', 'Photoshop', 'Premiere Pro'] },
];

export const presetFor = (role) =>
  ROLE_PRESETS.find((p) => p.role.toLowerCase() === String(role || '').trim().toLowerCase()) || null;
