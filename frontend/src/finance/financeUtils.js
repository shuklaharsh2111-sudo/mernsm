// Shared helpers for the finance panel pages.
export const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const fmtDay = (d) => {
  const date = d ? new Date(d) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';
};

export const TYPE_LABELS = { PFI: 'Proforma', TAX: 'Tax invoice', INT: 'Late interest' };

// Totals worked out from the invoices the finance user has raised.
export const summarize = (invoices = []) => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return invoices.reduce((acc, i) => {
    acc.count += 1;
    acc.total += Number(i.totalAmount) || 0;
    acc.gst += Number(i.gstAmount) || 0;
    if (i.dueDate && new Date(i.dueDate) < today) acc.overdue += 1;
    acc.byType[i.invoiceType] = (acc.byType[i.invoiceType] || 0) + 1;
    return acc;
  }, { count: 0, total: 0, gst: 0, overdue: 0, byType: {} });
};
