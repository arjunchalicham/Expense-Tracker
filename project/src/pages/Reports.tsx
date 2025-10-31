import { useEffect, useState } from 'react';
import { BarChart3, TrendingUp, TrendingDown, Calendar, Download } from 'lucide-react';
import { supabase, Transaction, Category } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

type MonthlyData = {
  month: string;
  income: number;
  expenses: number;
  balance: number;
};

type CategoryData = {
  name: string;
  amount: number;
  color: string;
  count: number;
};

export default function Reports() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>('all');
  const [monthlyData, setMonthlyData] = useState<MonthlyData[]>([]);
  const [categoryData, setCategoryData] = useState<CategoryData[]>([]);
  const [totals, setTotals] = useState({ income: 0, expenses: 0, balance: 0 });

  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const availableYears = Array.from(
    { length: 5 },
    (_, i) => new Date().getFullYear() - i
  );

  useEffect(() => {
    if (user) {
      loadReportData();
    }
  }, [user, selectedYear, selectedMonth]);

  const loadReportData = async () => {
    try {
      let query = supabase
        .from('transactions')
        .select('*, category:categories(*)')
        .eq('user_id', user!.id);

      const startDate = new Date(selectedYear, 0, 1).toISOString().split('T')[0];
      const endDate = new Date(selectedYear, 11, 31).toISOString().split('T')[0];
      query = query.gte('date', startDate).lte('date', endDate);

      if (selectedMonth !== 'all') {
        const monthStart = new Date(selectedYear, selectedMonth, 1).toISOString().split('T')[0];
        const monthEnd = new Date(selectedYear, selectedMonth + 1, 0).toISOString().split('T')[0];
        query = query.gte('date', monthStart).lte('date', monthEnd);
      }

      const { data: transactions, error } = await query;
      if (error) throw error;

      const monthlyMap: Record<string, MonthlyData> = {};
      const categoryMap: Record<string, CategoryData> = {};

      let totalIncome = 0;
      let totalExpenses = 0;

      transactions?.forEach((t) => {
        const date = new Date(t.date);
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        const monthName = months[date.getMonth()];

        if (!monthlyMap[monthKey]) {
          monthlyMap[monthKey] = { month: monthName, income: 0, expenses: 0, balance: 0 };
        }

        const amount = Number(t.amount);
        if (t.type === 'income') {
          monthlyMap[monthKey].income += amount;
          totalIncome += amount;
        } else {
          monthlyMap[monthKey].expenses += amount;
          totalExpenses += amount;
        }

        if (t.type === 'expense' && t.category) {
          const catKey = t.category.id;
          if (!categoryMap[catKey]) {
            categoryMap[catKey] = {
              name: t.category.name,
              amount: 0,
              color: t.category.color,
              count: 0,
            };
          }
          categoryMap[catKey].amount += amount;
          categoryMap[catKey].count += 1;
        }
      });

      Object.values(monthlyMap).forEach((m) => {
        m.balance = m.income - m.expenses;
      });

      setMonthlyData(Object.values(monthlyMap));
      setCategoryData(
        Object.values(categoryMap).sort((a, b) => b.amount - a.amount)
      );
      setTotals({
        income: totalIncome,
        expenses: totalExpenses,
        balance: totalIncome - totalExpenses,
      });
    } catch (error) {
      console.error('Error loading report data:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  const maxAmount = Math.max(
    ...monthlyData.map((m) => Math.max(m.income, m.expenses)),
    1
  );

  const exportData = () => {
    const csvData = [
      ['Month', 'Income', 'Expenses', 'Balance'],
      ...monthlyData.map((m) => [m.month, m.income, m.expenses, m.balance]),
      [],
      ['Category', 'Amount', 'Transactions'],
      ...categoryData.map((c) => [c.name, c.amount, c.count]),
    ];

    const csv = csvData.map((row) => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expense-report-${selectedYear}${selectedMonth !== 'all' ? `-${months[selectedMonth as number]}` : ''}.csv`;
    a.click();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Reports</h1>
          <p className="text-slate-600 mt-1">Analyze your financial patterns</p>
        </div>
        <button
          onClick={exportData}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-cyan-600 text-white rounded-lg hover:shadow-lg transition-all"
        >
          <Download className="w-5 h-5" />
          Export CSV
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex flex-col md:flex-row gap-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Year</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
            >
              {availableYears.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Month</label>
            <select
              value={selectedMonth}
              onChange={(e) =>
                setSelectedMonth(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
            >
              <option value="all">All Months</option>
              {months.map((month, index) => (
                <option key={index} value={index}>
                  {month}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 rounded-xl p-6 border border-emerald-200">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 bg-emerald-500 rounded-lg flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-white" />
              </div>
              <span className="text-sm font-medium text-emerald-900">Total Income</span>
            </div>
            <div className="text-2xl font-bold text-emerald-900">
              {formatCurrency(totals.income)}
            </div>
          </div>

          <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-xl p-6 border border-red-200">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 bg-red-500 rounded-lg flex items-center justify-center">
                <TrendingDown className="w-5 h-5 text-white" />
              </div>
              <span className="text-sm font-medium text-red-900">Total Expenses</span>
            </div>
            <div className="text-2xl font-bold text-red-900">
              {formatCurrency(totals.expenses)}
            </div>
          </div>

          <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl p-6 border border-blue-200">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 bg-blue-500 rounded-lg flex items-center justify-center">
                <BarChart3 className="w-5 h-5 text-white" />
              </div>
              <span className="text-sm font-medium text-blue-900">Net Balance</span>
            </div>
            <div className={`text-2xl font-bold ${totals.balance >= 0 ? 'text-blue-900' : 'text-red-900'}`}>
              {formatCurrency(totals.balance)}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl shadow-lg p-6">
          <h2 className="text-xl font-semibold text-slate-900 mb-6 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-blue-600" />
            Monthly Overview
          </h2>
          {monthlyData.length > 0 ? (
            <div className="space-y-6">
              {monthlyData.map((data) => (
                <div key={data.month}>
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-medium text-slate-900">{data.month}</span>
                    <span className="text-sm text-slate-600">
                      {formatCurrency(data.balance)}
                    </span>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-emerald-600 w-16">Income</span>
                      <div className="flex-1 bg-slate-100 rounded-full h-6 overflow-hidden">
                        <div
                          className="bg-gradient-to-r from-emerald-500 to-emerald-600 h-full flex items-center justify-end pr-2 transition-all duration-300"
                          style={{ width: `${(data.income / maxAmount) * 100}%` }}
                        >
                          <span className="text-xs text-white font-medium">
                            {formatCurrency(data.income)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-red-600 w-16">Expense</span>
                      <div className="flex-1 bg-slate-100 rounded-full h-6 overflow-hidden">
                        <div
                          className="bg-gradient-to-r from-red-500 to-red-600 h-full flex items-center justify-end pr-2 transition-all duration-300"
                          style={{ width: `${(data.expenses / maxAmount) * 100}%` }}
                        >
                          <span className="text-xs text-white font-medium">
                            {formatCurrency(data.expenses)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-slate-500">
              <Calendar className="w-16 h-16 mx-auto mb-4 opacity-50" />
              <p>No data for selected period</p>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl shadow-lg p-6">
          <h2 className="text-xl font-semibold text-slate-900 mb-6 flex items-center gap-2">
            <TrendingDown className="w-5 h-5 text-red-600" />
            Top Spending Categories
          </h2>
          {categoryData.length > 0 ? (
            <div className="space-y-4">
              {categoryData.map((cat) => (
                <div key={cat.name} className="border-b border-slate-100 pb-4 last:border-0">
                  <div className="flex justify-between items-center mb-2">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      ></div>
                      <span className="font-medium text-slate-900">{cat.name}</span>
                      <span className="text-xs text-slate-500">({cat.count} transactions)</span>
                    </div>
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(cat.amount)}
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2">
                    <div
                      className="h-2 rounded-full transition-all duration-300"
                      style={{
                        width: `${(cat.amount / totals.expenses) * 100}%`,
                        backgroundColor: cat.color,
                      }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-slate-500">
              <Calendar className="w-16 h-16 mx-auto mb-4 opacity-50" />
              <p>No expenses recorded</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
