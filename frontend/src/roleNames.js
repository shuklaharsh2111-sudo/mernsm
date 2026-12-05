
export const ROLE_NAMES = {
  admin: 'Admin',
  operation_manager: 'Operation Manager',
  reporting_manager: 'Reporting Manager',
  sme: 'Social Media Executive',
  smi: 'Social Media Intern',
  des: 'Design Executive',
  hr: 'Human Resources',
  finance: 'Finance',
  clients: 'Clients',
};

export const roleName = (role) => {
  const key = String(role || '').toLowerCase();
  return ROLE_NAMES[key] || String(role || '').replace(/_/g, ' ');
};
