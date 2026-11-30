import RmTeam from '../rm/RmTeam';

// Super admin Employee Overview: the reporting manager's team page, but for every employee.
export default function EmployeeOverview() {
  return <RmTeam scope="super" />;
}
