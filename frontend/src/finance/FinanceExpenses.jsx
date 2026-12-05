import { Receipt } from 'lucide-react';
import '../style.css';
import '../styles/dashboard-glass.css';
import '../styles/finance.css';

// Expenses has no backend yet, so this page holds its place in the panel with an honest empty state.
export default function FinanceExpenses() {
  return (
    <div className="dashboard-content scrollable dash-glass">
      <div className="page-header">
        <div><p>Track company spending in one place.</p></div>
      </div>
      <div className="fin-empty-state">
        <Receipt size={30} />
        <h3>No expenses recorded</h3>
        <p>Expense tracking is not set up yet. Once it is, entries will show up here.</p>
      </div>
    </div>
  );
}
