import { Wifi } from 'lucide-react';
import { OnlineNow } from '../superadmin/OnlineActivity';
import { ROLE_NAMES } from '../roleNames';
import '../style.css';
import '../styles/dashboard-glass.css';
import '../styles/hr.css';

// Admin page: who is signed in right now. Users only: admin accounts (and the super admin) are never listed.
const USER_ROLES = Object.keys(ROLE_NAMES).filter((r) => r !== 'admin');

const AdminOnline = () => (
  <div className="dashboard-content scrollable dash-glass hr-page">
    <div className="page-header">
      <div>
        <p><Wifi size={14} style={{ verticalAlign: '-2px' }} /> See which of your users are online or offline right now.</p>
      </div>
    </div>
    <OnlineNow
      endpoint="/admin/presence"
      roles={USER_ROLES}
      subtitle="All users across departments. Updates every 30 seconds."
    />
  </div>
);

export default AdminOnline;
