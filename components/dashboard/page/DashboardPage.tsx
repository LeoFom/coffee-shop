'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import ProductTab from '@/components/dashboard/products/ProductTab'
import DashboardStats, { DashboardOverviewStats } from '@/components/dashboard/DashboardStats'
import DashboardTabs from '@/components/dashboard/layout/DashboardTabs'
import OrdersList from '@/components/dashboard/OrdersList'
import { useDispatch } from 'react-redux'
import { setProducts } from '@/store/products/productSlice'
import { ProductsType } from '@/types/products.types'
import { Order } from '@/types/orders.types'
import { DASHBOARD_TABS } from '@/lib/data/dashboard.data'
import type { AdminListQuery } from '@/lib/products/list-query'
import type { ProductDTO } from '@/lib/contracts/v1/schema'

type ProductListView = {
  query: AdminListQuery
  page: { number: number; size: number; total: number }
}

const EMPTY_OVERVIEW: DashboardOverviewStats = {
  totalOrders: 0,
  cartItemCount: 0,
  recentOrders: [],
}

interface DashboardPageInterface {
  productsData: ProductsType[]
  adminProducts?: ProductDTO[]
  isAdmin: boolean
  initialTab?: string
  overview?: DashboardOverviewStats
  orders?: Order[]
  productList?: ProductListView
}

export default function DashboardPage(props: DashboardPageInterface) {
  return (
    <DashboardPageContent
      key={`${props.isAdmin ? 'admin' : 'customer'}-${props.initialTab ?? 'overview'}`}
      {...props}
    />
  )
}

function DashboardPageContent({
  productsData,
  adminProducts = [],
  isAdmin,
  initialTab = 'overview',
  overview = EMPTY_OVERVIEW,
  orders = [],
  productList,
}: DashboardPageInterface) {
  const dispatch = useDispatch()
  const router = useRouter()
  const pathname = usePathname()
  const admin = isAdmin

  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    dispatch(setProducts(productsData))
  }, [productsData, dispatch])

  const tabs = DASHBOARD_TABS.filter((tab) =>
    admin
      ? tab.id === 'products' || tab.id === 'orders'
      : tab.id === 'overview' || tab.id === 'orders',
  )

  const handleTabChange = (tabId: string) => {
    if (tabId === 'orders' && admin) {
      router.push('/admin/orders')
      return
    }
    if (tabId === 'products') {
      router.push('/dashboard/products')
      return
    }
    if (pathname === '/dashboard/products') {
      router.push(tabId === 'orders' ? '/dashboard?tab=orders' : '/dashboard')
      return
    }
    setActiveTab(tabId)
  }

  return (
    <div className="max-w-7xl mx-auto py-10 px-4 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-4xl font-serif font-bold text-brand-brown mb-2">
          {admin ? 'Керування товарами' : 'Мій кабінет'}
        </h1>

        <p className="text-brand-muted">
          {admin ? 'Ваш каталог і замовлення.' : 'Ваші замовлення та кошик.'}
        </p>
      </div>

      <DashboardTabs tabs={tabs} activeTab={activeTab} onChange={handleTabChange} />

      <div className="min-h-[400px]">
        {activeTab === 'overview' && <DashboardStats {...overview} />}

        {activeTab === 'products' && admin && productList && (
          <ProductTab list={productList} products={adminProducts} />
        )}

        {activeTab === 'orders' && <OrdersList orders={orders} />}
      </div>
    </div>
  )
}
