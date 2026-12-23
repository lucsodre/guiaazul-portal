import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, RefreshCw, AlertTriangle, Clock, Pencil } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import {
  getDashboardData, formatDueDate, isOverdue,
  type DashboardData, type DashboardConsolidationFilter,
} from '../services/dashboardService'
import { getMonthlyExpensesByCategory, type CategoryExpenseItem } from '../services/reportService'
import { formatBRL, formatBRLCompact } from '../utils/currency'
import { formatDateShort } from '../utils/date'
import CategoryIcon from '../components/ui/CategoryIcon'
import DonutChart from '../components/ui/DonutChart'
import TopBar from '../components/layout/TopBar'
import { SkeletonCard, Skeleton } from '../components/ui/Skeleton'

function useWindowWidth() {
  const [width, setWidth] = useState(window.innerWidth)
  useEffect(() => {
    const handler = () => setWidth(window.innerWidth)
    window.addEventListener('resize', handler)
    return () => window.removeEventListener('resize', handler)
  }, [])
  return width
}

export default function HomePage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const windowWidth = useWindowWidth()
  const isMobile = windowWidth < 768

  const cardPad = isMobile ? { padding: '12px' } : {}
  const cardLgPad = isMobile ? { padding: '12px' } : {}

  const [data, setData] = useState<DashboardData | null>(null)
  const [categoryExpenses, setCategoryExpenses] = useState<CategoryExpenseItem[]>([])
  const [totalExpense, setTotalExpense] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showAllAccounts, setShowAllAccounts] = useState(false)

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true); setError('')
    try {
      const [dash, report] = await Promise.all([
        getDashboardData(user.id, 'all'),
        getMonthlyExpensesByCategory(user.id, new Date()),
      ])
      setData(dash)
      setCategoryExpenses(report.categories.slice(0, 6))
      setTotalExpense(report.totalExpense)
    } catch (e: any) {
      setError(e.message || 'Erro ao carregar dados')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => { load() }, [load])

  const budgetProgress = data?.budgetUsage.percentage ?? 0
  const progressClass = budgetProgress >= 100 ? 'progress-fill--danger'
                      : budgetProgress >= 75  ? 'progress-fill--warn'
                                              : 'progress-fill--ok'

  const donutSegments = categoryExpenses.map(c => ({
    value: c.total, color: c.color, label: c.name,
  }))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
      <TopBar
        title="Início"
        actions={
          <button
            className="topbar-back"
            onClick={load}
            aria-label="Recarregar"
            style={{ opacity: loading ? 0.5 : 1 }}
          >
            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
          </button>
        }
      />

      <div className="page-container" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16, overflowX: 'hidden' }}>
        {error && (
          <div className="error-banner">
            <AlertTriangle size={16} />
            <span>{error}</span>
          </div>
        )}

        {/* Total Balance Card */}
        {loading ? <SkeletonCard lines={4} /> : data && (
          <div className="card card-lg" style={{ background: 'var(--color-primary)', color: '#fff', ...cardLgPad }}>
            <p style={{ fontSize: 12, fontWeight: 600, opacity: 0.7, marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              Saldo em contas
            </p>
            <p style={{ fontSize: isMobile ? 24 : 32, fontWeight: 800, letterSpacing: '-0.5px', marginBottom: 12 }}>
              {formatBRL(data.totalBalance)}
            </p>

            {/* Account breakdown */}
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: 12 }}>
              {(showAllAccounts ? data.cashAccounts : data.cashAccounts.slice(0, 2)).map(acc => (
                <div key={acc.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span style={{ fontSize: isMobile ? 12 : 13, opacity: 0.85, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{acc.name}</span>
                  <span style={{ fontSize: isMobile ? 12 : 13, fontWeight: 700, flexShrink: 0 }}>{formatBRLCompact(acc.current_balance)}</span>
                </div>
              ))}
              {data.cashAccounts.length > 2 && (
                <button
                  onClick={() => setShowAllAccounts(v => !v)}
                  style={{ fontSize: 12, opacity: 0.7, background: 'none', border: 'none', color: '#fff', cursor: 'pointer', marginTop: 4 }}
                >
                  {showAllAccounts ? 'Mostrar menos' : `+ ${data.cashAccounts.length - 2} conta(s)`}
                </button>
              )}
              {data.cardsTotal > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 8, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.2)' }}>
                  <span style={{ fontSize: isMobile ? 12 : 13, opacity: 0.85 }}>Faturas de cartão</span>
                  <span style={{ fontSize: isMobile ? 12 : 13, fontWeight: 700, flexShrink: 0 }}>{formatBRLCompact(-data.cardsTotal)}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Budget thermometer */}
        {loading ? <SkeletonCard lines={3} /> : data?.budgetUsage.hasIncome && (
          <div className="card" style={cardPad}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text-heading)', flex: 1, minWidth: 0 }}>Gastos do mês</span>
              <span style={{ fontSize: 13, color: 'var(--color-text-muted)', flexShrink: 0, whiteSpace: 'nowrap' }}>
                {data.budgetUsage.percentage}% da receita
              </span>
            </div>
            <div className="progress-track" style={{ height: 10 }}>
              <div
                className={`progress-fill ${progressClass}`}
                style={{ width: `${Math.min(budgetProgress, 100)}%` }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--color-expense)', whiteSpace: 'nowrap' }}>
                Gasto: {formatBRLCompact(data.budgetUsage.spent)}
              </span>
              <span style={{ fontSize: 12, color: 'var(--color-income)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                Receita: {formatBRLCompact(data.budgetUsage.income)}
              </span>
            </div>
          </div>
        )}

        {/* Upcoming transactions */}
        {loading ? <SkeletonCard lines={4} /> : (data?.upcomingTransactions.length ?? 0) > 0 && (
          <div className="card" style={cardPad}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Clock size={16} color="var(--color-warning)" />
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-text-heading)' }}>Próximos vencimentos</span>
            </div>
            {data!.upcomingTransactions.map(tx => {
              const overdue = isOverdue(tx.transaction_date)
              return (
                <div key={tx.id} style={{ display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 10, marginBottom: 10, borderBottom: '1px solid var(--color-border)' }}>
                  <CategoryIcon
                    name={(tx as any).category?.icon}
                    color={(tx as any).category?.color || 'var(--color-text-subtle)'}
                    size={36}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {tx.description}
                    </p>
                    <p style={{ fontSize: 12, color: overdue ? 'var(--color-expense)' : 'var(--color-text-muted)' }}>
                      {formatDueDate(tx.transaction_date)}
                    </p>
                  </div>
                  <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-expense)', flexShrink: 0 }}>
                    {formatBRLCompact(Math.abs(tx.amount))}
                  </span>
                </div>
              )
            })}
          </div>
        )}

        {/* Category donut */}
        {loading ? <SkeletonCard lines={5} /> : categoryExpenses.length > 0 && (
          <div className="card" style={cardPad}>
            <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-text-heading)', marginBottom: 16 }}>
              Gastos por categoria
            </p>
            <div style={{ display: 'flex', gap: isMobile ? 10 : 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <DonutChart
                segments={donutSegments}
                total={totalExpense}
                size={isMobile ? 120 : 160}
                strokeWidth={isMobile ? 18 : 22}
                centerLabel="Despesas"
                centerValue={formatBRLCompact(totalExpense)}
              />
              <div style={{ flex: 1, minWidth: isMobile ? 110 : 180, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {categoryExpenses.map(cat => (
                  <div key={cat.categoryId} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: cat.color, flexShrink: 0 }} />
                    <span style={{ flex: 1, fontSize: isMobile ? 12 : 13, color: 'var(--color-text)', minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{cat.name}</span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-text-muted)', flexShrink: 0 }}>{cat.percentage}%</span>
                    <span style={{ fontSize: isMobile ? 12 : 13, fontWeight: 700, color: 'var(--color-expense)', flexShrink: 0, minWidth: isMobile ? 60 : 70, textAlign: 'right' }}>
                      {formatBRLCompact(cat.total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Recent transactions */}
        {loading ? <SkeletonCard lines={5} /> : (data?.recentTransactions.length ?? 0) > 0 && (
          <div className="card" style={cardPad}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-text-heading)' }}>Movimentações recentes</p>
              <button
                onClick={() => navigate('/app/transactions')}
                style={{ fontSize: 12, color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}
              >
                Ver todas
              </button>
            </div>
            {data!.recentTransactions.map((tx, idx) => {
              const amountColor = tx.type === 'income' ? 'var(--color-income)' : tx.type === 'expense' ? 'var(--color-expense)' : 'var(--color-transfer)'
              const isLast = idx === data!.recentTransactions.length - 1
              return (
                <div key={tx.id} style={{ display: 'flex', alignItems: 'center', gap: 10, paddingBottom: isLast ? 0 : 8, marginBottom: isLast ? 0 : 8, borderBottom: isLast ? 'none' : '1px solid var(--color-border)' }}>
                  <CategoryIcon
                    name={(tx as any).category?.icon}
                    color={(tx as any).category?.color || 'var(--color-text-subtle)'}
                    size={32}
                  />
                  <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                    <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {tx.description || (tx.type === 'income' ? 'Receita' : tx.type === 'expense' ? 'Despesa' : 'Transferência')}
                    </p>
                    <p style={{ fontSize: 11, color: 'var(--color-text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {formatDateShort(tx.transaction_date)}{(tx as any).account?.name ? ` · ${(tx as any).account.name}` : ''}
                    </p>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 700, color: amountColor, flexShrink: 0 }}>
                    {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}{formatBRLCompact(Math.abs(tx.amount))}
                  </span>
                  <button
                    onClick={() => navigate(`/app/transactions/${tx.id}`)}
                    className="tx-action-btn tx-action-edit"
                    title="Editar"
                    style={{ flexShrink: 0 }}
                  >
                    <Pencil size={14} />
                  </button>
                </div>
              )
            })}
          </div>
        )}

        {loading && (
          <>
            <SkeletonCard lines={3} />
            <SkeletonCard lines={5} />
          </>
        )}
      </div>

      {/* FAB */}
      <button className="fab" onClick={() => navigate('/app/transactions/new')} aria-label="Nova transação">
        <Plus size={24} />
      </button>
    </div>
  )
}
