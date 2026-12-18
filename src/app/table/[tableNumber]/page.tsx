'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { CurrencyCode, formatCurrency as formatStoreCurrency, isCurrencyCode } from '@/lib/currency'
import { isLanguageCode, useLanguage, LocalizedText, translateText } from '@/lib/language'
import { isSupabaseServerId, type SupabaseServerId } from '@/lib/supabase/config'
import { Minus, Plus, ShoppingCart, CheckCircle2, AlertCircle, Wallet, X, ChevronLeft, ChevronRight } from 'lucide-react'
import { getEffectiveStoreStatus } from '@/lib/store-status'

interface Product {
  id: string
  name: string
  price: number
  stock: number
  image_url: string | null
  sku?: string | null
  category?: { name: string; color: string } | null
  category2?: { name: string; color: string } | null
}

interface TableQrProfile {
  business_name: string | null
  qris_image_url: string | null
  customer_sound_url: string | null
  customer_tone: string | null
  currency_code: string | null
  language_code: string | null
  store_is_open: boolean
  store_auto_open_close: boolean
  store_open_time: string
  store_close_time: string
}

export default function TableOrderPage() {
  const localizedLanguage = useLanguage().language

  const params = useParams()
  const searchParams = useSearchParams()
  const { applyProfileLanguage } = useLanguage()

  const tableNumber = Number(params.tableNumber)
  const tableToken = searchParams.get('token') ?? ''
  const serverParam = searchParams.get('server')
  const serverId: SupabaseServerId = isSupabaseServerId(serverParam) ? serverParam : '0'
  const serverQuery = `server=${encodeURIComponent(serverId)}`

  const [products, setProducts] = useState<Product[]>([])
  const [activeCategory, setActiveCategory] = useState('all')
  const [businessName, setBusinessName] = useState('Toko')
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>('IDR')
  const [cart, setCart] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [orderStatus, setOrderStatus] = useState<'pending' | 'processing' | 'ready' | 'done' | null>(null)
  const [orderId, setOrderId] = useState<string | null>(null)
  const [showOrderDetail, setShowOrderDetail] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'qris'>('cash')
  const [qrisImageUrl, setQrisImageUrl] = useState<string | null>(null)
  const [customerSoundUrl, setCustomerSoundUrl] = useState<string | null>(null)
  const [customerTone, setCustomerTone] = useState('classic')
  const [latestOrderItems, setLatestOrderItems] = useState<Array<{ id: string; name: string; quantity: number; price: number; subtotal: number }>>([])
  const [latestOrderTotal, setLatestOrderTotal] = useState(0)
  const [latestOrderNote, setLatestOrderNote] = useState('')
  const [latestOrderCreatedAt, setLatestOrderCreatedAt] = useState<string | null>(null)
  const [customerNote, setCustomerNote] = useState('')
  const [showPaymentSummary, setShowPaymentSummary] = useState(false)
  const [storeOpen, setStoreOpen] = useState(true)
  const audioContextRef = useRef<AudioContext | null>(null)
  const lastStatusRef = useRef<'pending' | 'processing' | 'ready' | 'done' | null>(null)
  const lastOrderIdRef = useRef<string | null>(null)
  const hasUserInteractionRef = useRef(false)
  const orderDetailUserOverrideRef = useRef(false)
  const categorySliderRef = useRef<HTMLDivElement>(null)

  const unlockAudio = useCallback(async () => {
    if (hasUserInteractionRef.current) return

    try {
      const AudioCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtor) return

      const context = audioContextRef.current ?? new AudioCtor()
      audioContextRef.current = context
      if (context.state === 'suspended') {
        await context.resume()
      }
      hasUserInteractionRef.current = true
    } catch {
      // ignored on unsupported browsers
    }
  }, [])

  useEffect(() => {
    const onUserInteraction = () => {
      void unlockAudio()
    }

    window.addEventListener('pointerdown', onUserInteraction)
    window.addEventListener('keydown', onUserInteraction)
    window.addEventListener('touchstart', onUserInteraction)

    return () => {
      window.removeEventListener('pointerdown', onUserInteraction)
      window.removeEventListener('keydown', onUserInteraction)
      window.removeEventListener('touchstart', onUserInteraction)
    }
  }, [unlockAudio])

  const playReadyTone = useCallback(() => {
    const fallbackTone = () => {
      try {
        const AudioCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!AudioCtor) return

        const context = audioContextRef.current ?? new AudioCtor()
        audioContextRef.current = context

        const oscillator = context.createOscillator()
        const gain = context.createGain()
        const variation = customerTone || 'classic'
        const now = context.currentTime

        if (variation === 'beep') {
          oscillator.type = 'square'
          oscillator.frequency.setValueAtTime(700, now)
          oscillator.frequency.exponentialRampToValueAtTime(1200, now + 0.16)
        } else if (variation === 'soft') {
          oscillator.type = 'sine'
          oscillator.frequency.setValueAtTime(420, now)
          oscillator.frequency.exponentialRampToValueAtTime(650, now + 0.24)
        } else if (variation === 'success') {
          oscillator.type = 'triangle'
          oscillator.frequency.setValueAtTime(560, now)
          oscillator.frequency.exponentialRampToValueAtTime(900, now + 0.18)
        } else {
          oscillator.type = 'sine'
          oscillator.frequency.setValueAtTime(880, now)
          oscillator.frequency.exponentialRampToValueAtTime(1320, now + 0.18)
        }

        gain.gain.setValueAtTime(0.04, now)
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25)

        oscillator.connect(gain)
        gain.connect(context.destination)
        oscillator.start(now)
        oscillator.stop(now + 0.25)
      } catch {
        // ignore unsupported browsers
      }
    }

    const preferredSource = customerSoundUrl || '/sounds/pelanggan.wav'

    try {
      void unlockAudio()
      const audio = new Audio(preferredSource)
      audio.volume = 1
      const playPromise = audio.play()
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => fallbackTone())
      }
    } catch {
      fallbackTone()
    }
  }, [customerSoundUrl, customerTone, unlockAudio])

  const playReadyToneRef = useRef(playReadyTone)
  useEffect(() => {
    playReadyToneRef.current = playReadyTone
  }, [playReadyTone])

  useEffect(() => {
    const load = async () => {
      if (!tableToken) {
        setError(translateText('Link pesanan tidak valid. Hubungi kasir untuk mendapatkan QR meja.', localizedLanguage))
        setLoading(false)
        return
      }

      try {
        const response = await fetch(
          `/api/table-menu?${serverQuery}&token=${encodeURIComponent(tableToken)}&table=${tableNumber}`,
          { cache: 'no-store' }
        )
        const result = await response.json() as {
          error?: string
          profile?: TableQrProfile
          products?: Product[]
        }

        if (!response.ok || !result.profile) {
          setError(result.error ?? translateText('Gagal memuat menu meja.', localizedLanguage))
          return
        }

        const profile = result.profile
        if (profile.business_name) setBusinessName(profile.business_name)
        if (profile.currency_code && isCurrencyCode(profile.currency_code)) {
          setCurrencyCode(profile.currency_code)
        }
        if (profile.language_code && isLanguageCode(profile.language_code)) {
          applyProfileLanguage(profile.language_code)
        }
        if (profile.qris_image_url) setQrisImageUrl(profile.qris_image_url)
        if (profile.customer_sound_url) setCustomerSoundUrl(profile.customer_sound_url)
        setCustomerTone(profile.customer_tone ?? 'classic')
        setStoreOpen(getEffectiveStoreStatus(profile))
        setProducts(result.products ?? [])
      } catch {
        setError(translateText('Gagal memuat menu meja. Periksa koneksi lalu coba lagi.', localizedLanguage))
      } finally {
        setLoading(false)
      }
    }

    void load()
  }, [tableToken, tableNumber, serverQuery, applyProfileLanguage, localizedLanguage])

  const formatCurrency = (amount: number) => formatStoreCurrency(amount, currencyCode)

  useEffect(() => {
    if (!tableToken || !tableNumber) return
    let active = true

    const normalizeOrderItems = (items: unknown) => {
      if (!Array.isArray(items)) return []

      return items
        .map(item => {
          const record = item as {
            id?: string
            product_id?: string
            name?: string
            quantity?: number
            price?: number
            subtotal?: number
          }

          const id = record.id ?? record.product_id ?? ''
          const name = record.name ?? 'Produk'
          const quantity = Number(record.quantity ?? 0)
          const price = Number(record.price ?? 0)
          const subtotal = Number(record.subtotal ?? quantity * price)

          if (!id && !name) return null

          return {
            id,
            name,
            quantity,
            price,
            subtotal,
          }
        })
        .filter(Boolean) as Array<{ id: string; name: string; quantity: number; price: number; subtotal: number }>
    }

    const pickLatestTableOrder = (rows: Array<{ id?: string; status?: 'pending' | 'processing' | 'ready' | 'done'; items?: unknown; total?: number; payment_method?: 'cash' | 'qris'; note?: string; updated_at?: string; created_at?: string }>) => {
      if (!rows || rows.length === 0) return null

      const sortedRows = [...rows].sort((a, b) => {
        const at = new Date(a.updated_at ?? a.created_at ?? 0).getTime()
        const bt = new Date(b.updated_at ?? b.created_at ?? 0).getTime()
        return bt - at
      })

      const activeRow = sortedRows.find(row => row.status && row.status !== 'done') ?? sortedRows[0]
      return activeRow ?? null
    }

    const loadLatestOrderStatus = async () => {
      try {
        const response = await fetch(
          `/api/table-orders?${serverQuery}&token=${encodeURIComponent(tableToken)}&table=${tableNumber}`,
          { cache: 'no-store' }
        )
        const result = await response.json() as {
          error?: string
          order?: {
            id?: string
            status?: 'pending' | 'processing' | 'ready' | 'done'
            items?: unknown
            total?: number
            payment_method?: 'cash' | 'qris'
            note?: string
            updated_at?: string
            created_at?: string
          } | null
        }

        if (!active) return
        if (!response.ok) {
          setError(result.error ?? translateText('Status pesanan belum bisa dimuat.', localizedLanguage))
          return
        }

        const latest = pickLatestTableOrder(result.order ? [result.order] : [])

        if (latest) {
          const items = normalizeOrderItems(latest.items)
          const nextStatus = latest.status ?? 'pending'
          const nextOrderId = latest.id ?? null

          setOrderId(nextOrderId)
          setOrderStatus(nextStatus)
          if (nextStatus === 'ready' && (lastStatusRef.current !== 'ready' || lastOrderIdRef.current !== nextOrderId)) {
            playReadyToneRef.current()
          }
          lastStatusRef.current = nextStatus
          lastOrderIdRef.current = nextOrderId
          setPaymentMethod(latest.payment_method ?? 'cash')
          setLatestOrderItems(items)
          setLatestOrderTotal(Number(latest.total ?? items.reduce((sum, item) => sum + item.subtotal, 0)))
          setLatestOrderNote(latest.note?.split(' — ').slice(1).join(' — ') ?? '')
          setLatestOrderCreatedAt(latest.created_at ?? null)

          if (nextStatus === 'done') {
            orderDetailUserOverrideRef.current = false
            setShowOrderDetail(false)
          } else if (!orderDetailUserOverrideRef.current) {
            setShowOrderDetail(Boolean(latest.id))
          }
        } else {
          setOrderId(null)
          setOrderStatus(null)
          lastStatusRef.current = null
          lastOrderIdRef.current = null
          setLatestOrderItems([])
          setLatestOrderTotal(0)
          setLatestOrderNote('')
          setLatestOrderCreatedAt(null)
          orderDetailUserOverrideRef.current = false
          setShowOrderDetail(false)
        }
      } catch {
        if (active) {
          setError(translateText('Status pesanan belum bisa dimuat. Periksa koneksi lalu coba lagi.', localizedLanguage))
        }
      }
    }

    void loadLatestOrderStatus()

    const intervalId = window.setInterval(() => {
      void loadLatestOrderStatus()
    }, 4000)

    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [tableToken, tableNumber, serverQuery, localizedLanguage])

  const totalItems = Object.values(cart).reduce((sum, qty) => sum + qty, 0)
  const subtotal = useMemo(
    () => products.reduce((sum, product) => {
      const qty = cart[product.id] ?? 0
      return sum + qty * product.price
    }, 0),
    [cart, products]
  )
  const orderReview = products.filter(product => (cart[product.id] ?? 0) > 0)
  const categories = useMemo(
    () => Array.from(
      new Map(
        products
          .flatMap(product => [product.category, product.category2])
          .filter((category): category is { name: string; color: string } => Boolean(category?.name))
          .map(category => [category.name, category])
      ).values()
    ).sort((a, b) => a.name.localeCompare(b.name)),
    [products]
  )
  const visibleProducts = useMemo(
    () => products.filter(product =>
      activeCategory === 'all' ||
      product.category?.name === activeCategory ||
      product.category2?.name === activeCategory
    ),
    [activeCategory, products]
  )

  const scrollCategories = (direction: 'left' | 'right') => {
    categorySliderRef.current?.scrollBy({
      left: direction === 'left' ? -220 : 220,
      behavior: 'smooth',
    })
  }

  const liveOrderStatus = orderStatus ?? (orderId ? 'pending' : null)
  const hasOrderRecord = Boolean(orderId || latestOrderItems.length > 0 || liveOrderStatus)
  const hasActiveOrder = Boolean(orderId || latestOrderItems.length > 0 || (liveOrderStatus && liveOrderStatus !== 'done'))
  const canCancelOrder = Boolean(liveOrderStatus === 'pending')
  const isOrderLocked = Boolean(hasActiveOrder && liveOrderStatus && liveOrderStatus !== 'done' && liveOrderStatus !== 'pending')
  const canShowPaymentButton = !hasOrderRecord && !isOrderLocked && totalItems > 0
  const summaryItems = latestOrderItems.length > 0 ? latestOrderItems : orderReview.map(product => ({
    id: product.id,
    name: product.name,
    quantity: cart[product.id] ?? 0,
    price: product.price,
    subtotal: (cart[product.id] ?? 0) * product.price,
  }))
  const summaryTotal = latestOrderItems.length > 0 ? latestOrderTotal : subtotal

  const orderStatusMeta: Record<NonNullable<typeof orderStatus>, { label: string; className: string }> = {
    pending: {
      label: 'Menunggu konfirmasi',
      className: 'bg-amber-100 text-amber-700 border border-amber-200 shadow-[0_0_0_4px_rgba(251,191,36,0.12)] animate-pulse',
    },
    processing: { label: 'Sedang diproses', className: 'bg-blue-100 text-blue-700 border border-blue-200 shadow-[0_0_0_4px_rgba(59,130,246,0.12)] animate-pulse' },
    ready: { label: 'Sudah siap', className: 'bg-emerald-100 text-emerald-700 border border-emerald-200 shadow-[0_0_0_4px_rgba(16,185,129,0.12)] animate-pulse' },
    done: { label: 'Selesai', className: 'bg-slate-200 text-slate-700 border border-slate-300' },
  }

  const addItem = (product: Product) => {
    if (isOrderLocked) return

    setCart(prev => {
      const qty = prev[product.id] ?? 0
      if (product.stock <= 0) return prev
      if (qty >= product.stock) return prev
      return { ...prev, [product.id]: qty + 1 }
    })
  }

  const removeItem = (product: Product) => {
    if (isOrderLocked) return

    setCart(prev => {
      const qty = prev[product.id] ?? 0
      if (!qty) return prev
      if (qty === 1) {
        const next = { ...prev }
        delete next[product.id]
        return next
      }
      return { ...prev, [product.id]: qty - 1 }
    })
  }

  const submitOrder = async () => {
    if (!storeOpen) {
      setError(translateText('Toko sedang tutup. Pesanan QR meja belum dapat dikirim.', localizedLanguage))
      return
    }
    if (isOrderLocked) {
      setError(translateText("Order yang sedang aktif tidak bisa diubah. Tunggu proses selesai dulu.", localizedLanguage))
      return
    }

    if (!tableToken || !tableNumber || totalItems === 0) return

    const orderItems = products
      .filter(product => (cart[product.id] ?? 0) > 0)
      .map(product => ({
        id: product.id,
        name: product.name,
        quantity: cart[product.id],
        price: product.price,
        subtotal: (cart[product.id] ?? 0) * product.price,
      }))

    setSubmitting(true)
    setError('')
    setSuccess('')

    const trimmedNote = customerNote.trim()
    try {
      const response = await fetch('/api/table-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: tableToken,
          serverId,
          tableNumber,
          items: orderItems.map(item => ({ productId: item.id, quantity: item.quantity })),
          note: trimmedNote,
          paymentMethod,
        }),
      })
      const result = await response.json() as { id?: string; error?: string }

      if (!response.ok || !result.id) {
        setError(result.error ?? translateText('Gagal mengirim order. Coba ulang sebentar lagi.', localizedLanguage))
        setSubmitting(false)
        return
      }

      setOrderId(result.id)
    } catch {
      setError(translateText('Gagal mengirim order. Periksa koneksi lalu coba lagi.', localizedLanguage))
      setSubmitting(false)
      return
    }

    setCart({})
    setOrderStatus('pending')
    setLatestOrderItems(orderItems)
    setLatestOrderTotal(subtotal)
    setLatestOrderNote(trimmedNote)
    setLatestOrderCreatedAt(new Date().toISOString())
    setCustomerNote('')
    orderDetailUserOverrideRef.current = false
    setShowOrderDetail(true)
    setSuccess(
      paymentMethod === 'qris'
        ? `${translateText("✅ Pesanan meja ", localizedLanguage)}${tableNumber}${translateText(" diterima. Bayar via QRIS dulu, lalu tunggu konfirmasi kasir.", localizedLanguage)}`
        : `${translateText("✅ Pesanan meja ", localizedLanguage)}${tableNumber}${translateText(" berhasil dikirim ke kasir.", localizedLanguage)}`
    )
    setSubmitting(false)
  }

  const cancelOrder = async () => {
    if (!canCancelOrder) {
      setError(translateText("Order sudah diproses oleh kasir, pembatalan tidak tersedia.", localizedLanguage))
      return
    }

    if (!tableToken || !tableNumber || !orderId) {
      setError(translateText("Belum ada pesanan yang bisa dibatalkan.", localizedLanguage))
      return
    }

    try {
      const response = await fetch(
        `/api/table-orders/${encodeURIComponent(orderId)}?${serverQuery}&token=${encodeURIComponent(tableToken)}&table=${tableNumber}`,
        { method: 'DELETE' }
      )
      const result = await response.json() as { error?: string }
      if (!response.ok) {
        setError(result.error ?? translateText("Gagal membatalkan pesanan. Coba ulang sebentar lagi.", localizedLanguage))
        return
      }
    } catch {
      setError(translateText("Gagal membatalkan pesanan. Periksa koneksi lalu coba lagi.", localizedLanguage))
      return
    }

    setOrderId(null)
    setOrderStatus(null)
    setLatestOrderItems([])
    setLatestOrderTotal(0)
    orderDetailUserOverrideRef.current = false
    setShowOrderDetail(false)
    setSuccess(`${translateText("✅ Pesanan meja ", localizedLanguage)}${tableNumber}${translateText(" berhasil dibatalkan.", localizedLanguage)}`)
    setError('')
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="bg-white border border-gray-200 rounded-2xl px-6 py-5 text-sm text-gray-600 shadow-sm">
          {<LocalizedText text={"\r\n          Memuat menu meja "} />}{tableNumber || ""}{<LocalizedText text={"...\r\n        "} />}</div>
      </div>
    )
  }

  if (!tableToken || Number.isNaN(tableNumber) || tableNumber < 1 || tableNumber > 4) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="bg-white border border-red-200 rounded-2xl px-6 py-5 max-w-md text-sm text-red-700 shadow-sm">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle size={18} />
            {<LocalizedText text={"\r\n            QR meja tidak valid\r\n          "} />}</div>
          <p className="mt-2">{<LocalizedText text={"Silakan scan QR dari meja yang benar."} />}</p>
        </div>
      </div>
    )
  }

  if (!storeOpen) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="bg-white border border-red-200 rounded-2xl px-6 py-5 max-w-md text-sm text-red-700 shadow-sm">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle size={18} />
            <LocalizedText text="Toko sedang tutup" />
          </div>
          <p className="mt-2">
            <LocalizedText text="Pesanan lewat QR meja belum dapat diterima. Silakan kembali saat toko sudah buka." />
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-gray-50">
      <div className="mx-auto w-full max-w-5xl min-w-0 overflow-x-hidden px-4 py-6">
        <header className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm mb-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-400 font-medium">{<LocalizedText text={"Pesanan Meja"} />}</p>
              <h1 className="max-w-full break-words text-2xl font-bold text-gray-900">{businessName}</h1>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="bg-indigo-50 text-indigo-700 rounded-full px-3 py-1.5 text-sm font-semibold">
                {<LocalizedText text={"\r\n                Meja "} />}{tableNumber}
              </div>
              {liveOrderStatus ? (
                <div className={`rounded-full px-3 py-1.5 text-xs font-semibold ${orderStatusMeta[liveOrderStatus].className}`}>
                  <LocalizedText text={orderStatusMeta[liveOrderStatus].label} />
                </div>
              ) : (
                <div className="bg-gray-100 text-gray-600 rounded-full px-3 py-1.5 text-xs font-semibold">
                  {<LocalizedText text={"\r\n                  Belum ada pesanan\r\n                "} />}</div>
              )}
              {hasActiveOrder && liveOrderStatus && liveOrderStatus !== 'done' && (
                <button
                  type="button"
                  onClick={() => {
                    orderDetailUserOverrideRef.current = true
                    setShowOrderDetail(value => !value)
                  }}
                  className="bg-slate-900 text-white rounded-full px-3 py-1.5 text-xs font-semibold hover:bg-slate-700 transition-colors"
                >
                  {showOrderDetail ? <LocalizedText text={"Sembunyikan Detail"} /> : <LocalizedText text={"Lihat Detail"} />}
                </button>
              )}
            </div>
          </div>

          {hasOrderRecord && liveOrderStatus && showOrderDetail && (
            <div className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4">
              <div className="flex items-center justify-between gap-3 mb-3">
                <p className="text-sm font-bold tracking-wide text-indigo-900">{<LocalizedText text={"RINCIAN ORDER"} />}</p>
                <span className="text-xs font-medium text-indigo-600"><LocalizedText text={orderStatusMeta[liveOrderStatus].label} /></span>
              </div>

              {latestOrderCreatedAt && (
                <div className="mb-3 rounded-lg border border-indigo-100 bg-white px-3 py-2 text-[11px] text-indigo-800 shadow-sm">
                  <span className="font-semibold">{<LocalizedText text={"WAKTU ORDER:"} />}</span>{" "}
                  {new Date(latestOrderCreatedAt).toLocaleString(localizedLanguage === 'en' ? 'en-US' : 'id-ID', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  })}
                </div>
              )}

              <div className="rounded-lg border border-indigo-100 bg-white p-3 shadow-sm">
                <div className="space-y-2 text-sm text-indigo-900">
                  {summaryItems.map(item => (
                    <div key={`${item.id}-${item.name}`} className="flex items-center justify-between gap-3">
                      <span>
                        {item.name} <span className="text-indigo-600">{<LocalizedText text={"x"} />}{item.quantity}</span>
                      </span>
                      <span className="font-semibold">{formatCurrency(item.subtotal)}</span>
                    </div>
                  ))}
                </div>

              {latestOrderNote && (
                <div className="mt-3 border-t border-indigo-100 pt-3 text-xs text-indigo-800 break-words whitespace-pre-wrap">
                  <span className="font-semibold">{<LocalizedText text={"Catatan:"} />}</span> {latestOrderNote}
                </div>
              )}

              <div className="mt-3 border-t border-indigo-100 pt-3 flex items-center justify-between text-sm font-bold text-indigo-900">
                <span>{<LocalizedText text={"Total"} />}</span>
                <span>{formatCurrency(summaryTotal)}</span>
              </div>

              {canCancelOrder && (
                <button
                  type="button"
                  onClick={cancelOrder}
                  className="mt-3 w-full rounded-lg border border-red-200 bg-red-50 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-100"
                >
                  {<LocalizedText text={"\r\n                  Batal Order\r\n                "} />}</button>
              )}
              </div>
            </div>
          )}
        </header>

        {error && (
          <div className="bg-red-50 text-red-700 border border-red-200 rounded-xl px-4 py-3 text-sm mb-4">
            <LocalizedText text={error} />
          </div>
        )}

        {success && (
          <div className="bg-green-50 text-green-700 border border-green-200 rounded-xl px-4 py-3 text-sm mb-4 flex items-center gap-2">
            <CheckCircle2 size={16} />
            {success}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(290px,0.95fr)]">
          <div className="min-w-0 space-y-4">
            {products.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-gray-500 text-sm">
                {<LocalizedText text={"\r\n                Menu untuk meja ini belum tersedia.\r\n              "} />}</div>
            ) : (
              <>
                <div className="flex items-center gap-1 pb-1">
                  <button
                    type="button"
                    onClick={() => scrollCategories('left')}
                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 shadow-sm hover:bg-gray-50"
                    aria-label={translateText("Geser kategori ke kiri", localizedLanguage)}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <div
                    ref={categorySliderRef}
                    className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setActiveCategory('all')}
                      className={`flex-shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        activeCategory === 'all'
                          ? "bg-indigo-600 text-white"
                          : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      {<LocalizedText text={"\r\n                      Semua\r\n                    "} />}</button>
                    {categories.map(category => (
                      <button
                        type="button"
                        key={category.name}
                        onClick={() => setActiveCategory(category.name)}
                        className={`flex flex-shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          activeCategory === category.name
                            ? "bg-indigo-600 text-white"
                            : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-100"
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: category.color || "#9ca3af" }}
                        />
                        {category.name}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => scrollCategories('right')}
                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 shadow-sm hover:bg-gray-50"
                    aria-label={translateText("Geser kategori ke kanan", localizedLanguage)}
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>

                {visibleProducts.length === 0 ? (
                  <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-gray-500 text-sm">
                    {<LocalizedText text={"\r\n                    Belum ada produk di kategori ini.\r\n                  "} />}</div>
                ) : visibleProducts.map(product => {
                const qty = cart[product.id] ?? 0
                const outOfStock = product.stock <= 0

                return (
                  <div key={product.id} className="min-w-0 max-w-full overflow-hidden bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="w-20 h-20 rounded-xl bg-gray-100 border border-gray-200 overflow-hidden flex items-center justify-center">
                        {product.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xs text-gray-400">{<LocalizedText text={"IMG"} />}</span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <h2 className="font-semibold text-gray-900 text-base">{product.name}</h2>
                        <p className="text-sm text-gray-500 mt-1">{product.category?.name ?? <LocalizedText text={"Umum"} />}</p>

                        {outOfStock ? (
                          <div className="mt-3 flex items-center justify-between gap-3">
                            <span className="font-bold text-indigo-600">{formatCurrency(product.price)}</span>
                            <span className="text-xs font-medium text-red-500">{<LocalizedText text={"Stok habis"} />}</span>
                          </div>
                        ) : (
                          <div className="mt-2 flex items-center justify-between gap-3">
                            <span className="font-bold text-indigo-600">{formatCurrency(product.price)}</span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => removeItem(product)}
                                disabled={isOrderLocked}
                                className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                                  isOrderLocked
                                    ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                                }`}
                                aria-label={`${translateText('Kurangi ', localizedLanguage)}${product.name}`}
                              >
                                <Minus size={15} />
                              </button>
                              <span className="w-6 text-center text-sm font-semibold text-gray-800">{qty}</span>
                              <button
                                onClick={() => addItem(product)}
                                disabled={isOrderLocked}
                                className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                                  isOrderLocked
                                    ? "bg-indigo-300 text-white cursor-not-allowed"
                                    : "bg-indigo-600 text-white hover:bg-indigo-700"
                                }`}
                                aria-label={`${translateText('Tambah ', localizedLanguage)}${product.name}`}
                              >
                                <Plus size={15} />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )
                })}
              </>
            )}
          </div>

          <aside className="min-w-0 max-w-full overflow-hidden bg-white border border-gray-200 rounded-2xl p-4 shadow-sm h-fit sticky top-4">
            <div className="flex items-center gap-2 mb-4 text-gray-800">
              <ShoppingCart size={18} className="text-indigo-600" />
              <h3 className="font-semibold">{<LocalizedText text={"Ringkasan Order"} />}</h3>
            </div>

            <div className="space-y-3 text-sm text-gray-600">
              <div className="flex justify-between">
                <span>{<LocalizedText text={"Item"} />}</span>
                <span>{orderId && latestOrderItems.length > 0 ? summaryItems.reduce((sum, item) => sum + item.quantity, 0) : totalItems}</span>
              </div>

              {summaryItems.length > 0 ? (
                <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{orderId ? <LocalizedText text={"Detail pesanan Anda"} /> : <LocalizedText text={"Rincian order"} />}</p>
                  {summaryItems.map(item => (
                    <div key={`${item.id}-${item.name}`} className="flex items-center justify-between gap-3 text-xs">
                      <span className="text-gray-700">{item.name} <span className="text-gray-400">{<LocalizedText text={"x"} />}{item.quantity}</span></span>
                      <span className="font-semibold text-gray-900">{formatCurrency(item.subtotal)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-3 text-xs text-gray-400">
                  {<LocalizedText text={"\r\n                  Belum ada produk yang dipilih.\r\n                "} />}</div>
              )}

              <div className="flex justify-between">
                <span>{hasActiveOrder ? <LocalizedText text={"Total pesanan"} /> : <LocalizedText text={"Subtotal"} />}</span>
                <span className="font-semibold text-gray-900">{formatCurrency(summaryTotal)}</span>
              </div>

              {!hasActiveOrder && (
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-2">
                    {<LocalizedText text={"\r\n                    Catatan untuk kasir\r\n                  "} />}</label>
                  <textarea
                    value={customerNote}
                    onChange={e => setCustomerNote(e.target.value.slice(0, 200))}
                    rows={3}
                    maxLength={200}
                    placeholder={translateText("Contoh: tidak pedas, tolong dipisah pakai wadah", localizedLanguage)}
                    className="w-full resize-none rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 overflow-y-auto break-words"
                  />
                </div>
              )}

              <div className="rounded-xl border border-gray-200 bg-white p-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-2">{<LocalizedText text={"Metode bayar"} />}</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['cash', 'qris'] as const).map(method => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                        paymentMethod === method
                          ? "bg-indigo-600 text-white"
                          : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                      }`}
                    >
                      {method === 'cash' ? <LocalizedText text={"Tunai"} /> : <LocalizedText text={"QRIS"} />}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMethod === 'qris' && (
                <div className="rounded-xl border border-indigo-200 bg-white p-3">
                  {qrisImageUrl ? (
                    <div className="flex flex-col items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={qrisImageUrl} alt={translateText("QRIS pembayaran", localizedLanguage)} className="w-32 h-32 object-contain rounded-xl border border-gray-200 bg-white" />
                      <p className="text-center text-[11px] text-gray-600">
                        {<LocalizedText text={"\r\n                        Bayar sebesar "} />}<span className="font-semibold text-gray-900">{formatCurrency(summaryTotal)}</span>
                      </p>
                      <p className="text-center text-[10px] text-amber-700 font-medium">
                        {<LocalizedText text={"\r\n                        Setelah bayar, tunggu konfirmasi kasir untuk melanjutkan proses pesanan.\r\n                      "} />}</p>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-center text-[11px] text-amber-700">
                      {<LocalizedText text={"\r\n                      QRIS belum diatur oleh pemilik toko.\r\n                    "} />}</div>
                  )}
                </div>
              )}

              {hasOrderRecord && liveOrderStatus && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
                  {<LocalizedText text={"\r\n                  Status pesanan: "} />}<span className="font-semibold"><LocalizedText text={orderStatusMeta[liveOrderStatus].label} /></span>
                </div>
              )}
            </div>

            {!hasActiveOrder || orderStatus === 'done' ? (
              <button
                onClick={submitOrder}
                disabled={submitting || totalItems === 0 || !!orderId}
                className="w-full mt-5 bg-indigo-600 text-white rounded-xl py-3 text-sm font-semibold disabled:opacity-50 hover:bg-indigo-700 transition-colors"
              >
                {submitting ? <LocalizedText text={"Mengirim..."} /> : orderId ? <LocalizedText text={"Order sudah dikirim"} /> : `${translateText('Kirim ke kasir • ', localizedLanguage)}${formatCurrency(subtotal)}`}
              </button>
            ) : null}

            {hasActiveOrder && orderStatus && orderStatus !== 'pending' && orderStatus !== 'done' && (
              <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-700">
                {<LocalizedText text={"\r\n                Order sedang diproses oleh kasir, pembatalan tidak tersedia.\r\n              "} />}</div>
            )}
          </aside>
        </div>
      </div>

      {/* Floating Payment Button */}
      {canShowPaymentButton && (
        <button
          onClick={() => setShowPaymentSummary(true)}
          className="fixed bottom-6 right-6 z-50 bg-indigo-600 text-white rounded-full shadow-lg hover:bg-indigo-700 transition-all flex items-center gap-2 px-5 py-3"
        >
          <Wallet size={20} />
          <span className="font-semibold text-sm">{formatCurrency(summaryTotal)}</span>
        </button>
      )}

      {/* Payment Summary Bottom Sheet */}
      {showPaymentSummary && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowPaymentSummary(false)} />
          <div className="relative bg-white rounded-2xl w-full max-w-sm mx-4 mb-2 max-h-[85vh] overflow-y-auto shadow-2xl">

            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <h3 className="font-bold text-gray-900">{<LocalizedText text={"Ringkasan Pembayaran"} />}</h3>
              <button
                onClick={() => setShowPaymentSummary(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-5 space-y-4">

              {/* Rincian Order */}
              <div className="rounded-xl border border-gray-200 bg-white p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-2">
                  {<LocalizedText text={"\r\n                  Rincian Order\r\n                "} />}</p>
                <div className="space-y-2">
                  {summaryItems.map(item => (
                    <div key={`${item.id}-${item.name}`} className="flex items-center justify-between gap-3 text-xs">
                      <span className="text-gray-700">
                        {item.name} <span className="text-gray-400">{<LocalizedText text={"x"} />}{item.quantity}</span>
                      </span>
                      <span className="font-semibold text-gray-900">{formatCurrency(item.subtotal)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Rincian Harga */}
              <div className="bg-gray-50 rounded-xl px-4 py-3 space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">{<LocalizedText text={"Subtotal"} />}</span>
                  <span className="text-gray-700">{formatCurrency(summaryTotal)}</span>
                </div>
                <div className="flex justify-between text-base font-bold border-t border-gray-200 pt-2 mt-1">
                  <span className="text-gray-800">{<LocalizedText text={"Total"} />}</span>
                  <span className="text-indigo-700">{formatCurrency(summaryTotal)}</span>
                </div>
              </div>

              {/* Metode Bayar */}
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-2">{<LocalizedText text={"Metode Bayar"} />}</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['cash', 'qris'] as const).map(method => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(method)
                      }}
                      className={`rounded-lg px-3 py-3 text-sm font-semibold transition-colors ${
                        paymentMethod === method
                          ? "bg-indigo-600 text-white"
                          : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                      }`}
                    >
                      {method === 'cash' ? <LocalizedText text={"Tunai"} /> : <LocalizedText text={"QRIS"} />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-2">
                  {<LocalizedText text={"\r\n                  Catatan untuk kasir\r\n                "} />}</label>
                <textarea
                  value={customerNote}
                  onChange={e => setCustomerNote(e.target.value.slice(0, 200))}
                  rows={3}
                  maxLength={200}
                  placeholder={translateText("Contoh: tidak pedas, tolong dipisah pakai wadah", localizedLanguage)}
                  className="w-full resize-none rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 overflow-y-auto break-words"
                />
              </div>

              {/* QRIS */}
              {paymentMethod === 'qris' && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase mb-2">{<LocalizedText text={"Scan QRIS"} />}</p>
                  {qrisImageUrl ? (
                    <div className="flex flex-col items-center bg-gray-50 rounded-xl p-4">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={qrisImageUrl}
                        alt={translateText("QRIS Pembayaran", localizedLanguage)}
                        className="w-48 h-48 object-contain rounded-lg bg-white"
                      />
                      <p className="text-xs text-gray-500 mt-3">{<LocalizedText text={"Scan & bayar sejumlah"} />}</p>
                      <p className="text-lg font-bold text-indigo-700">{formatCurrency(summaryTotal)}</p>
                    </div>
                  ) : (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-center">
                      <p className="text-sm text-amber-700 font-medium">{<LocalizedText text={"QRIS belum diatur"} />}</p>
                      <p className="text-xs text-amber-600 mt-1">
                        {<LocalizedText text={"\r\n                        Unggah gambar QRIS di menu Pengaturan terlebih dahulu.\r\n                      "} />}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Status Pesanan */}
              {hasOrderRecord && liveOrderStatus && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
                  {<LocalizedText text={"\r\n                  Status pesanan: "} />}<span className="font-semibold"><LocalizedText text={orderStatusMeta[liveOrderStatus].label} /></span>
                </div>
              )}
            </div>

            {/* Tombol Bayar */}
            <div className="px-5 pb-5">
              <button
                onClick={() => {
                  setShowPaymentSummary(false)
                  submitOrder()
                }}
                disabled={submitting || totalItems === 0 || isOrderLocked}
                className="w-full bg-indigo-600 text-white py-3 rounded-xl font-semibold text-sm hover:bg-indigo-700 disabled:opacity-50 transition-colors"
              >
                {submitting
                ? <LocalizedText text={"Memproses..."} />
                  : isOrderLocked
                  ? <LocalizedText text={"Order sedang diproses"} />
                    : paymentMethod === 'qris'
                      ? `${translateText('Bayar ', localizedLanguage)}${formatCurrency(summaryTotal)} via QRIS`
                      : `${translateText('Bayar ', localizedLanguage)}${formatCurrency(summaryTotal)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
