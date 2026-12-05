import { Wallet, TrendingUp, Receipt, CreditCard } from 'lucide-react';

export default function FinanceDashboard() {
  return (
    <div className="finance-dashboard">
      <div className="finance-header">
        <div>
          <h1>Finance Dashboard</h1>
          <p>Manage and monitor company finances</p>
        </div>
        <Wallet size={32} />
      </div>

      <div className="finance-cards">
        <div className="finance-card">
          <Receipt size={24} />
          <h3>Total Expenses</h3>
          <p>₹0</p>
        </div>

        <div className="finance-card">
          <TrendingUp size={24} />
          <h3>Total Income</h3>
          <p>₹0</p>
        </div>

        <div className="finance-card">
          <CreditCard size={24} />
          <h3>Pending Payments</h3>
          <p>₹0</p>
        </div>
      </div>
    </div>
  );
}