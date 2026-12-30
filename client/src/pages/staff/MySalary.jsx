import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PageHeader } from '../../components/ui/Blocks';
import { Button, ErrorState } from '../../components/ui';
import SalaryBreakdown from '../../components/SalaryBreakdown';
import { useFetch } from '../../hooks/useFetch';
import { fmtMonth, monthKey, shiftMonth } from '../../utils/format';

export default function MySalary() {
  const [month, setMonth] = useState(monthKey());
  const { data, loading, error } = useFetch('/salary/me', { month });
  return (
    <>
      <PageHeader title="My Salary" description="Your monthly salary and what has been deducted for absences, late arrival and early leave."
        actions={<div className="flex items-center gap-2"><Button variant="outline" size="icon" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft className="h-4 w-4" /></Button><span className="min-w-[130px] text-center font-medium">{fmtMonth(month)}</span><Button variant="outline" size="icon" disabled={month >= monthKey()} onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight className="h-4 w-4" /></Button></div>} />
      {error && <div className="mb-4"><ErrorState message={`${error}. If you just updated the app, restart the API server.`} /></div>}
      <SalaryBreakdown d={data} loading={loading} />
    </>
  );
}
