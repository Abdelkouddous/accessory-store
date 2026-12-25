import { CheckCircle2, Clock, Coins, Package } from 'lucide-react';
import { useI18n } from '../../i18n';
import type { ApiStats } from '../../api/types';
import { Card, Money } from './ui';

/** Dashboard numbers straight from GET /admin/stats (never summed in the browser). */
export default function StatsCards({ stats }: { stats: ApiStats }) {
  const { t } = useI18n();
  const items = [
    { label: t.admin.stats.completed, value: <Money amount={stats.revenueCompleted} />, icon: Coins },
    { label: t.admin.stats.pendingCod, value: <Money amount={stats.revenuePendingCod} />, icon: Clock },
    { label: t.admin.stats.pending, value: <span className="font-mono">{stats.ordersByStatus.pending}</span>, icon: CheckCircle2, extra: t.admin.stats.today(stats.ordersToday) },
    { label: t.admin.stats.soldOut, value: <span className="font-mono">{stats.productsOutOfStock} / {stats.productsTotal}</span>, icon: Package },
  ];
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {items.map(({ label, value, icon: Icon, extra }) => (
        <Card key={label} className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-bold"><Icon size={16} aria-hidden="true" />{label}</div>
          <div className="text-lg sm:text-2xl font-black text-slate-900">{value}</div>
          {extra && <div className="text-[11px] text-slate-400">{extra}</div>}
        </Card>
      ))}
    </div>
  );
}
