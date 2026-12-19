'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Save, Plus, Trash2, QrCode, Upload, Pencil, Check, X, Download, FileUp } from 'lucide-react'
import QRCode from 'qrcode'
import { saveAs } from 'file-saver'
import { CURRENCY_OPTIONS, isCurrencyCode, useCurrency } from '@/lib/currency'
import type { CurrencyCode } from '@/lib/currency'
import { LanguageToggle, useLanguage, LocalizedText, translateText } from '@/lib/language'
import { createOwnerBackup, importOwnerBackup } from '@/lib/backup/export'
import CustomSelect from '@/components/ui/CustomSelect'
interface Category {
  id: string
  name: string
  color: string
}

interface PaymentAccount {
  id: string
  bank_name: string
  account_number: string
  account_name: string
}

const PRESET_COLORS = [
  '#6366f1', '#8b5cf6', '#ec4899', '#ef4444',
  '#f97316', '#eab308', '#22c55e', '#14b8a6',
  '#3b82f6', '#06b6d4',
]

const toneOptions = [
  { value: 'classic', label: 'Classic' },
  { value: 'beep', label: 'Beep' },
  { value: 'soft', label: 'Soft' },
  { value: 'success', label: 'Success' },
]

const normalizeTone = (value: unknown) =>
  typeof value === 'string' && toneOptions.some(option => option.value === value)
    ? value
    : toneOptions[0].value

const inputClass = "w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"

interface StoreTimePickerProps {
  id: string
  value: string
  language: 'id' | 'en'
  label: string
  onChange: (value: string) => void
}

function StoreTimePicker({ id, value, language, label, onChange }: StoreTimePickerProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const [hourText, minuteText] = value.split(':')
  const hour24 = Number(hourText)
  const minute = Number(minuteText)
  const isPm = hour24 >= 12
  const hour12 = hour24 % 12 || 12

  useEffect(() => {
    if (!open) return
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [open])

  const displayValue = (() => {
    const date = new Date(2000, 0, 1, hour24, minute)
    return date.toLocaleTimeString(language === 'en' ? 'en-US' : 'id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: language === 'en',
    })
  })()

  const setHour24 = (nextHour: number) => {
    onChange(`${String(nextHour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`)
  }

  const setHour12 = (nextHour: number) => {
    const nextHour24 = isPm ? (nextHour % 12) + 12 : nextHour % 12
    setHour24(nextHour24)
  }

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-gray-700">
        <LocalizedText text={label} />
      </label>
      <button
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className={`${inputClass} flex cursor-pointer items-center justify-between text-left`}
      >
        <span>{displayValue}</span>
        <span className="text-gray-400">⌄</span>
      </button>
      {open && (
        <div className="absolute left-0 top-[72px] z-50 w-full min-w-[220px] rounded-xl border border-gray-200 bg-white p-3 shadow-lg">
          {language === 'en' && (
            <div className="mb-2 grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1">
              {(['AM', 'PM'] as const).map(period => (
                <button
                  key={period}
                  type="button"
                  onClick={() => {
                    const nextHour24 = period === 'PM'
                      ? (hour24 % 12) + 12
                      : hour24 % 12
                    setHour24(nextHour24)
                  }}
                  className={`rounded-md px-2 py-1.5 text-xs font-semibold ${
                    (period === 'PM') === isPm
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {period}
                </button>
              ))}
            </div>
          )}
          <div className={`grid gap-1 ${language === 'en' ? 'grid-cols-4' : 'grid-cols-6'}`}>
            {(language === 'en'
              ? Array.from({ length: 12 }, (_, index) => index + 1)
              : Array.from({ length: 24 }, (_, index) => index)
            ).map(hour => (
              <button
                key={hour}
                type="button"
                onClick={() => language === 'en' ? setHour12(hour) : setHour24(hour)}
                className={`h-9 rounded-lg text-xs font-semibold ${
                  (language === 'en' ? hour === hour12 : hour === hour24)
                    ? 'bg-indigo-600 text-white'
                    : 'bg-gray-50 text-gray-700 hover:bg-indigo-50 hover:text-indigo-700'
                }`}
              >
                {language === 'en' ? hour : String(hour).padStart(2, '0')}
              </button>
            ))}
          </div>
          <div className="my-2 border-t border-gray-100" />
          <div className="grid grid-cols-4 gap-1">
            {[0, 15, 30, 45].map(nextMinute => (
              <button
                key={nextMinute}
                type="button"
                onClick={() => {
                  onChange(`${String(hour24).padStart(2, '0')}:${String(nextMinute).padStart(2, '0')}`)
                  setOpen(false)
                }}
                className={`h-9 rounded-lg text-xs font-semibold ${
                  nextMinute === minute
                    ? 'bg-indigo-600 text-white'
                    : 'bg-gray-50 text-gray-700 hover:bg-indigo-50 hover:text-indigo-700'
                }`}
              >
                {String(nextMinute).padStart(2, '0')}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default function SettingsPage() {
  const localizedLanguage = useLanguage().language

  const supabase = useMemo(() => createClient(), [])
  const { currency, setCurrency, currencyError: profileCurrencyError } = useCurrency()
  const { language, isOwner: languageOwner, error: languageError } = useLanguage()
  const [profile, setProfile] = useState({
    business_name: '',
    owner_name: '',
    phone: '',
    address: '',
  })
  const [categories, setCategories] = useState<Category[]>([])
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentAccount[]>([])
  const [accountForm, setAccountForm] = useState({ bank_name: '', account_number: '', account_name: '' })
  const [accountSaving, setAccountSaving] = useState(false)
  const [newCatName, setNewCatName] = useState('')
  const [newCatColor, setNewCatColor] = useState('#6366f1')
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null)
  const [editingCategoryName, setEditingCategoryName] = useState('')
  const [categorySavingId, setCategorySavingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [saved, setSaved] = useState(false)
  const [qrisUrl, setQrisUrl] = useState<string | null>(null)
  const [qrisUploading, setQrisUploading] = useState(false)
  const [cashierSoundUrl, setCashierSoundUrl] = useState<string | null>(null)
  const [customerSoundUrl, setCustomerSoundUrl] = useState<string | null>(null)
  const [cashierTone, setCashierTone] = useState('classic')
  const [customerTone, setCustomerTone] = useState('classic')
  const [cashierCompactMode, setCashierCompactMode] = useState(false)
  const [cashierCompactModeReady, setCashierCompactModeReady] = useState(false)
  const [cashierCompactModeSaving, setCashierCompactModeSaving] = useState(false)
  const [cashierCompactModeError, setCashierCompactModeError] = useState('')
  const [lowStockThreshold, setLowStockThreshold] = useState('5')
  const [lowStockThresholdReady, setLowStockThresholdReady] = useState(false)
  const [lowStockThresholdSaving, setLowStockThresholdSaving] = useState(false)
  const [lowStockThresholdError, setLowStockThresholdError] = useState('')
  const [lowStockThresholdSaved, setLowStockThresholdSaved] = useState(false)
  const [soundUploading, setSoundUploading] = useState<'cashier' | 'customer' | null>(null)
  const [tableQrLinks, setTableQrLinks] = useState<Record<number, string>>({})
  const [qrReady, setQrReady] = useState(false)
  const [qrError, setQrError] = useState('')
  const [backupDownloading, setBackupDownloading] = useState(false)
  const [backupImporting, setBackupImporting] = useState(false)
  const [backupError, setBackupError] = useState('')
  const [backupMessage, setBackupMessage] = useState('')
  const backupFileInputRef = useRef<HTMLInputElement>(null)
  const [isOwner, setIsOwner] = useState(false)
  const [nextCurrency, setNextCurrency] = useState<CurrencyCode | null>(null)
  const [currencySaving, setCurrencySaving] = useState(false)
  const [currencyError, setCurrencyError] = useState('')
  const [currencySaved, setCurrencySaved] = useState(false)
  const [storeAutoOpenClose, setStoreAutoOpenClose] = useState(false)
  const [storeOpenTime, setStoreOpenTime] = useState('08:00')
  const [storeCloseTime, setStoreCloseTime] = useState('22:00')
  const [storeScheduleSaving, setStoreScheduleSaving] = useState(false)
  const [storeScheduleError, setStoreScheduleError] = useState('')
  const [storeScheduleSaved, setStoreScheduleSaved] = useState(false)
  const selectedCurrency = nextCurrency ?? currency

  useEffect(() => {
    const load = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const [{ data: prof }, { data: cats }, { data: accounts }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).single(),
        supabase.from('categories').select('*').eq('user_id', user.id).order('name'),
        supabase.from('payment_accounts').select('id, bank_name, account_number, account_name').eq('user_id', user.id).order('created_at'),
      ])
      if (prof) {
        setIsOwner(prof.role === 'owner')
        const hasCompactModeSetting = Object.prototype.hasOwnProperty.call(prof, 'cashier_compact_mode')
        setCashierCompactModeReady(hasCompactModeSetting)
        setCashierCompactMode(prof.cashier_compact_mode === true)
        if (!hasCompactModeSetting) {
          setCashierCompactModeError(
            'Pengaturan ini memerlukan pembaruan database. Jalankan supabase/add_cashier_compact_mode.sql di Supabase SQL Editor.'
          )
        }
        if (prof.role === 'staff' && !prof.owner_id) {
          setLowStockThresholdError(translateText("Profil pemilik toko tidak ditemukan.", localizedLanguage))
        } else {
          const lowStockProfile = prof.role === 'staff'
            ? await supabase.from('profiles').select('low_stock_threshold').eq('id', prof.owner_id).single()
            : { data: prof, error: null }
          if (lowStockProfile.error) {
            setLowStockThresholdError(
              `${translateText("Gagal memuat batas stok menipis:", localizedLanguage)} ${lowStockProfile.error.message} ${translateText("Jalankan supabase/add_low_stock_threshold.sql di Supabase SQL Editor.", localizedLanguage)}`
            )
          } else if (lowStockProfile.data) {
            const hasThresholdSetting = Object.prototype.hasOwnProperty.call(lowStockProfile.data, 'low_stock_threshold')
            setLowStockThresholdReady(hasThresholdSetting)
            if (hasThresholdSetting && Number.isSafeInteger(lowStockProfile.data.low_stock_threshold) && lowStockProfile.data.low_stock_threshold >= 1) {
              setLowStockThreshold(String(lowStockProfile.data.low_stock_threshold))
            } else if (!hasThresholdSetting) {
              setLowStockThresholdError(
                translateText("Pengaturan ini memerlukan pembaruan database. Jalankan supabase/add_low_stock_threshold.sql di Supabase SQL Editor.", localizedLanguage)
              )
            } else {
              setLowStockThresholdError(translateText("Batas stok menipis tidak valid. Muat ulang halaman atau hubungi dukungan.", localizedLanguage))
            }
          }
        }
        setProfile({
          business_name: prof.business_name ?? '',
          owner_name: prof.owner_name ?? '',
          phone: prof.phone ?? '',
          address: prof.address ?? '',
        })
        setQrisUrl(prof.qris_image_url ?? null)
        setCashierSoundUrl(prof.cashier_sound_url ?? null)
        setCustomerSoundUrl(prof.customer_sound_url ?? null)
        setCashierTone(normalizeTone(prof.cashier_tone))
        setCustomerTone(normalizeTone(prof.customer_tone))
        const scheduleProfile = prof.role === 'staff' && prof.owner_id
          ? (await supabase
              .from('profiles')
              .select('store_auto_open_close, store_open_time, store_close_time')
              .eq('id', prof.owner_id)
              .single()).data
          : prof
        if (scheduleProfile) {
          setStoreAutoOpenClose(scheduleProfile.store_auto_open_close === true)
          setStoreOpenTime(scheduleProfile.store_open_time?.slice(0, 5) ?? '08:00')
          setStoreCloseTime(scheduleProfile.store_close_time?.slice(0, 5) ?? '22:00')
        }
      }
      setCategories(cats ?? [])
      setPaymentAccounts(accounts ?? [])

      try {
        const response = await fetch('/api/table-qr', { method: 'POST' })
        const result = await response.json() as {
          tokens?: Record<number, string>
          serverId?: string
          error?: string
        }
        if (!response.ok || !result.tokens) {
          setQrError(result.error ?? translateText('Gagal menyiapkan QR meja.', localizedLanguage))
          setQrReady(true)
          return
        }

        const links = Object.fromEntries(await Promise.all(
          [1, 2, 3, 4].map(async table => {
            const token = result.tokens?.[table]
            if (!token) throw new Error(`Missing QR token for table ${table}.`)
            const target = `${window.location.origin}/table/${table}?server=${encodeURIComponent(result.serverId ?? '0')}&token=${encodeURIComponent(token)}`
            return [table, await QRCode.toDataURL(target, { width: 180, margin: 1 })]
          })
        )) as Record<number, string>

        setTableQrLinks(links)
      } catch {
        setQrError(translateText('Gagal menyiapkan QR meja. Periksa konfigurasi API dan coba lagi.', localizedLanguage))
      } finally {
        setQrReady(true)
      }
    }
    void load()
  }, [supabase, localizedLanguage])

  const handleStoreScheduleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isOwner || storeScheduleSaving) return
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(storeOpenTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(storeCloseTime)) {
      setStoreScheduleError(translateText('Format waktu tidak valid.', localizedLanguage))
      return
    }

    setStoreScheduleSaving(true)
    setStoreScheduleError('')
    setStoreScheduleSaved(false)
    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) {
      setStoreScheduleError(translateText('Sesi pengguna tidak ditemukan.', localizedLanguage))
      setStoreScheduleSaving(false)
      return
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        store_auto_open_close: storeAutoOpenClose,
        store_open_time: storeOpenTime,
        store_close_time: storeCloseTime,
      })
      .eq('id', user.id)

    if (error) {
      setStoreScheduleError(`${translateText('Gagal menyimpan jadwal toko:', localizedLanguage)} ${error.message}`)
    } else {
      setStoreScheduleSaved(true)
    }
    setStoreScheduleSaving(false)
  }

  const handleCurrencyChange = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isOwner || currencySaving || selectedCurrency === currency) return

    setCurrencySaving(true)
    setCurrencyError('')
    setCurrencySaved(false)
    const { data: { user }, error: userError } = await supabase.auth.getUser()

    if (userError || !user) {
      setCurrencyError(`${translateText("Gagal menyimpan mata uang: ", localizedLanguage)}${userError?.message ?? translateText('Sesi pengguna tidak ditemukan.', localizedLanguage)}`)
    } else {
      const { error } = await supabase
        .from('profiles')
        .update({ currency_code: selectedCurrency })
        .eq('id', user.id)

      if (error) {
        setCurrencyError(`${translateText("Gagal menyimpan mata uang: ", localizedLanguage)}${error.message}`)
      } else {
        setCurrency(selectedCurrency)
        setNextCurrency(null)
        setCurrencySaved(true)
      }
    }
    setCurrencySaving(false)
  }

  const handleCashierCompactModeChange = async () => {
    if (!cashierCompactModeReady || cashierCompactModeSaving) return
    setCashierCompactModeSaving(true)
    setCashierCompactModeError('')

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setCashierCompactModeError(translateText("Sesi pengguna tidak ditemukan. Muat ulang halaman lalu coba lagi.", localizedLanguage))
      setCashierCompactModeSaving(false)
      return
    }

    const nextValue = !cashierCompactMode
    const { error } = await supabase
      .from('profiles')
      .update({ cashier_compact_mode: nextValue })
      .eq('id', user.id)

    if (error) {
      setCashierCompactModeError(`${translateText("Gagal menyimpan pengaturan: ", localizedLanguage)}${error.message}`)
    } else {
      setCashierCompactMode(nextValue)
    }
    setCashierCompactModeSaving(false)
  }

  const handleLowStockThresholdSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!isOwner || !lowStockThresholdReady || lowStockThresholdSaving) return

    const threshold = Number(lowStockThreshold)
    if (!Number.isSafeInteger(threshold) || threshold < 1 || threshold > 2147483647) {
      setLowStockThresholdError(translateText("Masukkan batas stok berupa bilangan bulat lebih dari 0.", localizedLanguage))
      setLowStockThresholdSaved(false)
      return
    }

    setLowStockThresholdSaving(true)
    setLowStockThresholdError('')
    setLowStockThresholdSaved(false)
    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) {
      setLowStockThresholdError(
        `${translateText("Gagal menyimpan batas stok menipis:", localizedLanguage)} ${userError?.message ?? translateText('Sesi pengguna tidak ditemukan.', localizedLanguage)}`
      )
      setLowStockThresholdSaving(false)
      return
    }

    const { error } = await supabase
      .from('profiles')
      .update({ low_stock_threshold: threshold })
      .eq('id', user.id)

    if (error) {
      setLowStockThresholdError(`${translateText("Gagal menyimpan batas stok menipis:", localizedLanguage)} ${error.message}`)
    } else {
      setLowStockThreshold(String(threshold))
      setLowStockThresholdSaved(true)
    }
    setLowStockThresholdSaving(false)
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    await supabase.from('profiles').update(profile).eq('id', user.id)
    setLoading(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  const handleAddPaymentAccount = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!accountForm.bank_name.trim() || !accountForm.account_number.trim() || !accountForm.account_name.trim()) return
    setAccountSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setAccountSaving(false); return }

    const { data, error } = await supabase
      .from('payment_accounts')
      .insert({
        user_id: user.id,
        bank_name: accountForm.bank_name.trim(),
        account_number: accountForm.account_number.trim(),
        account_name: accountForm.account_name.trim(),
      })
      .select('id, bank_name, account_number, account_name')
      .single()

    if (error) {
      alert(translateText("Gagal menyimpan rekening: ", localizedLanguage) + error.message)
    } else if (data) {
      setPaymentAccounts(prev => [...prev, data])
      setAccountForm({ bank_name: '', account_number: '', account_name: '' })
    }
    setAccountSaving(false)
  }

  const handleDeletePaymentAccount = async (id: string) => {
    if (!confirm(translateText("Hapus rekening ini?", localizedLanguage))) return
    await supabase.from('payment_accounts').delete().eq('id', id)
    setPaymentAccounts(prev => prev.filter(account => account.id !== id))
  }

  const handleUploadQris = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      alert(translateText("File harus berupa gambar.", localizedLanguage))
      return
    }
    setQrisUploading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setQrisUploading(false); return }

    const ext = file.name.split('.').pop() || 'png'
    const path = `${user.id}/qris-${Date.now()}.${ext}`
    const { error: upErr } = await supabase.storage
      .from('product-images')
      .upload(path, file, { upsert: true })
    if (upErr) { alert(translateText("Gagal mengunggah QRIS.", localizedLanguage)); setQrisUploading(false); return }

    const { data: pub } = supabase.storage.from('product-images').getPublicUrl(path)
    await supabase.from('profiles').update({ qris_image_url: pub.publicUrl }).eq('id', user.id)
    setQrisUrl(pub.publicUrl)
    setQrisUploading(false)
  }

  const handleRemoveQris = async () => {
    if (!confirm(translateText("Hapus gambar QRIS?", localizedLanguage))) return
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    await supabase.from('profiles').update({ qris_image_url: null }).eq('id', user.id)
    setQrisUrl(null)
  }

  const handleUploadSound = async (kind: 'cashier' | 'customer', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('audio/')) {
      alert(translateText("File harus berupa audio. Format yang didukung: MP3, WAV, M4A.", localizedLanguage))
      return
    }

    setSoundUploading(kind)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setSoundUploading(null)
      return
    }

    const ext = file.name.split('.').pop() || 'mp3'
    const path = `${user.id}/${kind}-sound-${Date.now()}.${ext}`
    const { error: upErr } = await supabase.storage
      .from('product-images')
      .upload(path, file, { upsert: true })

    if (upErr) {
      alert(translateText("Gagal mengunggah suara notifikasi.", localizedLanguage))
      setSoundUploading(null)
      return
    }

    const { data: pub } = supabase.storage.from('product-images').getPublicUrl(path)
    const payload = kind === 'cashier' ? { cashier_sound_url: pub.publicUrl } : { customer_sound_url: pub.publicUrl }
    await supabase.from('profiles').update(payload).eq('id', user.id)

    if (kind === 'cashier') setCashierSoundUrl(pub.publicUrl)
    else setCustomerSoundUrl(pub.publicUrl)

    setSoundUploading(null)
  }

  const handleRemoveSound = async (kind: 'cashier' | 'customer') => {
    if (!confirm(`${translateText("Hapus suara notifikasi ", localizedLanguage)}${kind === 'cashier' ? translateText("kasir", localizedLanguage) : translateText("pelanggan", localizedLanguage)}${translateText("?", localizedLanguage)}`)) return
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const payload = kind === 'cashier' ? { cashier_sound_url: null } : { customer_sound_url: null }
    await supabase.from('profiles').update(payload).eq('id', user.id)

    if (kind === 'cashier') setCashierSoundUrl(null)
    else setCustomerSoundUrl(null)
  }

  const handleTestSound = (kind: 'cashier' | 'customer') => {
    const url = kind === 'cashier' ? cashierSoundUrl : customerSoundUrl
    if (url) {
      const audio = new Audio(url)
      audio.volume = 1
      void audio.play().catch(() => {
        alert(translateText("Browser memblokir suara otomatis. Klik sekali di halaman ini lalu coba lagi.", localizedLanguage))
      })
      return
    }

    const tone = kind === 'cashier' ? cashierTone : customerTone
    const AudioCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtor) return

    const context = new AudioCtor()
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = tone === 'beep' ? 720 : tone === 'soft' ? 540 : tone === 'success' ? 880 : 660
    gain.gain.value = 0.04
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start()
    oscillator.stop(context.currentTime + 0.2)
  }

  const handleDownloadBackup = async () => {
    if (backupDownloading || backupImporting) return

    setBackupDownloading(true)
    setBackupError('')
    setBackupMessage('')

    try {
      const { blob, filename } = await createOwnerBackup(supabase)
      saveAs(blob, filename)
      setBackupMessage(translateText('Backup berhasil diunduh. Simpan file ZIP ini di tempat yang aman.', localizedLanguage))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error.'
      console.error('Unable to create store backup:', error)
      setBackupError(`${translateText('Backup gagal dibuat:', localizedLanguage)} ${message}`)
    } finally {
      setBackupDownloading(false)
    }
  }

  const handleImportBackup = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!confirm(translateText(
      'Impor backup hanya bisa dilakukan ke akun owner yang masih kosong. Lanjutkan?',
      localizedLanguage
    ))) return

    setBackupImporting(true)
    setBackupError('')
    setBackupMessage(translateText('Memulai impor backup...', localizedLanguage))

    try {
      const result = await importOwnerBackup(supabase, file, message => {
        setBackupMessage(translateText(message, localizedLanguage))
      })
      setBackupMessage(
        `${translateText('Impor berhasil.', localizedLanguage)} ${result.recordCount} ${translateText('data dan', localizedLanguage)} ${result.mediaCount} ${translateText('file media dipulihkan. Buat ulang QR meja dari halaman ini.', localizedLanguage)}`
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error.'
      console.error('Unable to import store backup:', error)
      setBackupError(`${translateText('Impor backup gagal:', localizedLanguage)} ${message}`)
    } finally {
      setBackupImporting(false)
    }
  }

  const handleToneChange = async (kind: 'cashier' | 'customer', value: string) => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const payload = kind === 'cashier' ? { cashier_tone: value } : { customer_tone: value }
    await supabase.from('profiles').update(payload).eq('id', user.id)

    if (kind === 'cashier') setCashierTone(value)
    else setCustomerTone(value)
  }

  const handleAddCategory = async () => {
    if (!newCatName.trim()) return
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data } = await supabase
      .from('categories')
      .insert({ user_id: user.id, name: newCatName.trim(), color: newCatColor })
      .select()
      .single()
    if (data) { setCategories(prev => [...prev, data]); setNewCatName('') }
  }

  const handleUpdateCategory = async (id: string) => {
    const name = editingCategoryName.trim()
    if (!name) {
      alert(translateText("Nama kategori tidak boleh kosong.", localizedLanguage))
      return
    }

    setCategorySavingId(id)
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser()
      if (authError || !user) {
        alert(translateText("Sesi berakhir. Silakan masuk kembali.", localizedLanguage))
        return
      }

      const { data, error } = await supabase
        .from('categories')
        .update({ name })
        .eq('id', id)
        .eq('user_id', user.id)
        .select()
        .single()

      if (error) {
        alert(`${translateText("Gagal mengubah nama kategori: ", localizedLanguage)}${error.message}`)
        return
      }

      setCategories(prev => prev.map(category => category.id === id ? data : category))
      setEditingCategoryId(null)
      setEditingCategoryName('')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi kesalahan yang tidak diketahui.'
      alert(`${translateText("Gagal mengubah nama kategori: ", localizedLanguage)}${message}`)
    } finally {
      setCategorySavingId(null)
    }
  }

  const cancelCategoryEdit = () => {
    setEditingCategoryId(null)
    setEditingCategoryName('')
  }

  const handleDeleteCategory = async (id: string) => {
    if (!confirm(translateText("Hapus kategori ini?", localizedLanguage))) return
    await supabase.from('categories').delete().eq('id', id)
    setCategories(prev => prev.filter(c => c.id !== id))
  }

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-8">
      <h1 className="text-xl font-bold text-gray-900">{<LocalizedText text={"Pengaturan"} />}</h1>

      {/* Profil Toko */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-800 mb-4">{<LocalizedText text={"Profil Toko"} />}</h2>
        <form onSubmit={handleSaveProfile} className="space-y-4">

          {saved && (
            <div className="bg-green-50 text-green-700 text-sm px-4 py-2.5 rounded-lg border border-green-200">
              {<LocalizedText text={"\r\n              ✅ Perubahan berhasil disimpan!\r\n            "} />}</div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{<LocalizedText text={"Nama Bisnis"} />}</label>
            <input
              value={profile.business_name}
              onChange={e => setProfile(p => ({ ...p, business_name: e.target.value }))}
              placeholder={translateText("Toko Shinx", localizedLanguage)}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{<LocalizedText text={"Nama Pemilik"} />}</label>
            <input
              value={profile.owner_name}
              onChange={e => setProfile(p => ({ ...p, owner_name: e.target.value }))}
              placeholder={translateText("Nama pemilik toko", localizedLanguage)}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{<LocalizedText text={"Nomor Telepon"} />}</label>
            <input
              value={profile.phone}
              onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))}
              placeholder={translateText("08xxxxxxxxxx", localizedLanguage)}
              className={inputClass}
            />
          </div>

          <div suppressHydrationWarning>
            <label className="block text-sm font-medium text-gray-700 mb-1">{<LocalizedText text={"Alamat"} />}</label>
            <textarea
              suppressHydrationWarning
              value={profile.address}
              onChange={e => setProfile(p => ({ ...p, address: e.target.value }))}
              rows={3}
              placeholder={translateText("Alamat lengkap toko", localizedLanguage)}
              className={`${inputClass} resize-none`}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-2 bg-indigo-600 text-white px-5 py-2.5 rounded-xl text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            <Save size={15} />
            {loading ? <LocalizedText text={"Menyimpan..."} /> : <LocalizedText text={"Simpan Perubahan"} />}
          </button>
        </form>
      </div>

      {/* Jadwal Toko */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-800 mb-1">{<LocalizedText text="Jadwal Buka & Tutup" />}</h2>
        <p className="text-sm text-gray-500 mb-4">
          {<LocalizedText text="Saat aktif, status toko berubah otomatis berdasarkan waktu yang ditentukan." />}
        </p>
        {storeScheduleSaved && (
          <p className="mb-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2.5 text-sm text-green-700">
            <LocalizedText text="Jadwal toko berhasil disimpan." />
          </p>
        )}
        {storeScheduleError && (
          <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
            <LocalizedText text={storeScheduleError} />
          </p>
        )}
        {!isOwner ? (
          <p className="text-sm text-gray-500">{<LocalizedText text="Hanya pemilik toko yang dapat mengatur jadwal." />}</p>
        ) : (
          <form onSubmit={handleStoreScheduleSave} className="space-y-4">
            <label className="flex items-center justify-between gap-4 rounded-xl border border-gray-300 bg-white p-4">
              <span>
                <span className="block text-sm font-medium text-gray-800"><LocalizedText text="Buka/tutup otomatis" /></span>
                <span className="block text-xs text-gray-500 mt-0.5"><LocalizedText text="Aktifkan jadwal operasional toko." /></span>
              </span>
              <input
                type="checkbox"
                checked={storeAutoOpenClose}
                onChange={e => {
                  setStoreAutoOpenClose(e.target.checked)
                  setStoreScheduleSaved(false)
                }}
                className="h-5 w-5 accent-indigo-600"
              />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <StoreTimePicker
                id="store-open-time"
                value={storeOpenTime}
                language={localizedLanguage}
                label="Jam buka"
                onChange={value => {
                  setStoreOpenTime(value)
                  setStoreScheduleSaved(false)
                }}
              />
              <StoreTimePicker
                id="store-close-time"
                value={storeCloseTime}
                language={localizedLanguage}
                label="Jam tutup"
                onChange={value => {
                  setStoreCloseTime(value)
                  setStoreScheduleSaved(false)
                }}
              />
            </div>
            <button
              type="submit"
              disabled={storeScheduleSaving}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
            >
              <Save size={15} />
              {storeScheduleSaving
                ? <LocalizedText text="Menyimpan..." />
                : <LocalizedText text="Simpan Jadwal" />}
            </button>
          </form>
        )}
      </div>

      {/* Mata Uang Toko */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-800 mb-1">{language === 'id' ? <LocalizedText text={"Bahasa Toko"} /> : <LocalizedText text={"Store Language"} />}</h2>
        <p className="text-sm text-gray-500 mb-4">
          {language === 'id'
            ? <LocalizedText text={"Bahasa ini berlaku untuk seluruh aplikasi dan halaman QR meja, serta tersinkron di semua perangkat."} />
            : <LocalizedText text={"This language applies to the entire app and table QR pages, and syncs across devices."} />}
        </p>
        {languageOwner ? (
          <LanguageToggle />
        ) : (
          <p className="text-sm text-gray-500">
            {language === 'id' ? <LocalizedText text={"Bahasa mengikuti pengaturan pemilik toko."} /> : <LocalizedText text={"The language follows the store owner’s setting."} />}
          </p>
        )}
        {languageError && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {languageError}
            {" "}
            {language === 'id'
              ? <LocalizedText text={"Pastikan supabase/multi_language.sql sudah dijalankan di Supabase SQL Editor."} />
              : <LocalizedText text={"Make sure supabase/multi_language.sql has been run in the Supabase SQL Editor."} />}
          </p>
        )}
      </div>

      {/* Mata Uang Toko */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-800 mb-1">{<LocalizedText text={"Mata Uang Toko"} />}</h2>
        <p className="text-sm text-gray-500 mb-4">
          {<LocalizedText text={"\r\n          Pilihan ini hanya mengubah format tampilan, bukan angka yang sudah tersimpan. Jika benar-benar berpindah mata uang, sesuaikan angka lama secara manual terlebih dahulu.\r\n        "} />}</p>

        {profileCurrencyError && (
          <p role="alert" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
            {<LocalizedText text={"\r\n            Gagal memuat mata uang toko: "} />}<LocalizedText text={profileCurrencyError} />{<LocalizedText text={". Jika kolom atau fungsi mata uang belum ada, jalankan "} />}<code>{<LocalizedText text={"supabase/multi_currency.sql"} />}</code> {<LocalizedText text={" di Supabase SQL Editor.\r\n          "} />}</p>
        )}

        {!isOwner ? (
          <p className="text-sm text-gray-500">{<LocalizedText text={"Hanya pemilik toko yang dapat mengganti mata uang."} />}</p>
        ) : (
          <form onSubmit={handleCurrencyChange} className="space-y-4">
            {currencySaved && (
              <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2.5 text-sm text-green-700">
                {<LocalizedText text={"\r\n                Mata uang tampilan berhasil diubah. Nilai yang tersimpan tidak diubah.\r\n              "} />}</p>
            )}
            {currencyError && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
                <LocalizedText text={currencyError} />
              </p>
            )}

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">{<LocalizedText text={"Mata uang saat ini"} />}</label>
              <p className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-700">
                <LocalizedText text={CURRENCY_OPTIONS.find(option => option.code === currency)?.label ?? currency} />
              </p>
            </div>

            <div>
              <label htmlFor="store-currency" className="mb-1 block text-sm font-medium text-gray-700">
                {<LocalizedText text={"\r\n                Mata uang baru\r\n              "} />}</label>
              <CustomSelect
                id="store-currency"
                ariaLabel={translateText('Mata uang baru', localizedLanguage)}
                value={selectedCurrency}
                onValueChange={value => {
                  if (isCurrencyCode(value)) setNextCurrency(value)
                  setCurrencyError('')
                  setCurrencySaved(false)
                }}
                options={CURRENCY_OPTIONS.map(option => ({
                  value: option.code,
                  label: <LocalizedText text={option.label} />,
                }))}
                className={`${inputClass} pr-9 text-left`}
                disabled={currencySaving || !!profileCurrencyError}
              />
            </div>

            <button
              type="submit"
              disabled={currencySaving || !!profileCurrencyError || selectedCurrency === currency}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save size={15} />
              {currencySaving ? <LocalizedText text={"Menyimpan..."} /> : `${translateText('Simpan ', localizedLanguage)}${selectedCurrency}`}
            </button>
          </form>
        )}
      </div>

      {/* Tampilan Kasir */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-800 mb-1">{<LocalizedText text={"Tampilan Kasir"} />}</h2>
        <p className="text-sm text-gray-400 mb-4">
          {<LocalizedText text={"\r\n          Sembunyikan gambar produk agar lebih banyak item terlihat di layar kasir.\r\n        "} />}</p>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-25 p-4">
          <div>
            <p className="text-sm font-medium text-gray-800">{<LocalizedText text={"Mode Compact"} />}</p>
            <p className="text-xs text-gray-500">
              {cashierCompactMode ? <LocalizedText text={"Aktif — gambar produk nonaktif"} /> : <LocalizedText text={"Nonaktif — gambar produk aktif"} />}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={cashierCompactMode}
            aria-label={translateText("Mode tanpa gambar", localizedLanguage)}
            aria-disabled={!cashierCompactModeReady || cashierCompactModeSaving}
            onClick={() => void handleCashierCompactModeChange()}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors ${
              !cashierCompactModeReady || cashierCompactModeSaving ? 'cursor-not-allowed opacity-50' : ''
            } ${
              cashierCompactMode ? 'bg-indigo-600' : 'bg-gray-300'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                cashierCompactMode ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
        {cashierCompactModeError && (
          <p role="alert" className="mt-3 text-sm text-amber-700">
            <LocalizedText text={cashierCompactModeError} />
          </p>
        )}
        {cashierCompactModeSaving && (
          <p className="mt-2 text-xs text-gray-400">{<LocalizedText text={"Menyimpan pengaturan..."} />}</p>
        )}
      </div>

      {/* Peringatan Stok Menipis */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-800 mb-1"><LocalizedText text={"Batas Stok Menipis"} /></h2>
        <p className="text-sm text-gray-500 mb-4">
          <LocalizedText text={"Peringatan muncul saat stok produk tersisa pada atau di bawah batas ini."} />
        </p>
        {!isOwner ? (
          <p className="text-sm text-gray-500"><LocalizedText text={"Batas stok mengikuti pengaturan pemilik toko."} /></p>
        ) : (
          <form onSubmit={handleLowStockThresholdSave} className="space-y-3">
            {lowStockThresholdSaved && (
              <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2.5 text-sm text-green-700">
                <LocalizedText text={"Batas stok menipis berhasil disimpan."} />
              </p>
            )}
            {lowStockThresholdError && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
                {lowStockThresholdError}
              </p>
            )}
            <div>
              <label htmlFor="low-stock-threshold" className="mb-1 block text-sm font-medium text-gray-700">
                <LocalizedText text={"Tampilkan peringatan saat stok tersisa"} />
              </label>
              <input
                id="low-stock-threshold"
                type="number"
                min={1}
                max={2147483647}
                step={1}
                required
                value={lowStockThreshold}
                onChange={event => {
                  setLowStockThreshold(event.target.value)
                  setLowStockThresholdError('')
                  setLowStockThresholdSaved(false)
                }}
                disabled={!lowStockThresholdReady || lowStockThresholdSaving}
                className={inputClass}
              />
            </div>
            <button
              type="submit"
              disabled={!lowStockThresholdReady || lowStockThresholdSaving}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save size={15} />
              {lowStockThresholdSaving ? <LocalizedText text={"Menyimpan..."} /> : <LocalizedText text={"Simpan Batas Stok"} />}
            </button>
          </form>
        )}
      </div>

      {/* Rekening Transfer */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-800 mb-1">{<LocalizedText text={"Rekening Transfer"} />}</h2>
        <p className="text-sm text-gray-400 mb-4">
          {<LocalizedText text={"\r\n          Rekening ini akan muncul di kasir saat metode pembayaran Transfer dipilih.\r\n        "} />}</p>

        <form onSubmit={handleAddPaymentAccount} className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <input
            required
            value={accountForm.bank_name}
            onChange={e => setAccountForm(prev => ({ ...prev, bank_name: e.target.value }))}
            placeholder={translateText("Nama bank", localizedLanguage)}
            className={inputClass}
          />
          <input
            required
            value={accountForm.account_number}
            onChange={e => setAccountForm(prev => ({ ...prev, account_number: e.target.value }))}
            placeholder={translateText("Nomor rekening", localizedLanguage)}
            className={inputClass}
          />
          <input
            required
            value={accountForm.account_name}
            onChange={e => setAccountForm(prev => ({ ...prev, account_name: e.target.value }))}
            placeholder={translateText("Nama pemilik rekening", localizedLanguage)}
            className={inputClass}
          />
          <button
            type="submit"
            disabled={accountSaving}
            className="sm:col-span-3 flex items-center justify-center gap-1.5 bg-indigo-600 text-white px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            <Plus size={15} /> {accountSaving ? <LocalizedText text={"Menyimpan..."} /> : <LocalizedText text={"Tambah Rekening"} />}
          </button>
        </form>

        {paymentAccounts.length > 0 && (
          <div className="space-y-2">
            {paymentAccounts.map(account => (
              <div key={account.id} className="flex items-center justify-between gap-3 rounded-lg bg-gray-0 border border-gray-200 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-800">{account.bank_name} {<LocalizedText text={" · "} />}{account.account_number}</p>
                  <p className="text-xs text-gray-500">{<LocalizedText text={"a.n. "} />}{account.account_name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeletePaymentAccount(account.id)}
                  className="text-gray-400 hover:text-indigo-600 transition-colors"
                  aria-label={`${translateText('Hapus rekening ', localizedLanguage)}${account.bank_name}`}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* QRIS Pembayaran */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center gap-2 mb-1">
          <QrCode size={18} className="text-indigo-600" />
          <h2 className="font-semibold text-gray-800">{<LocalizedText text={"QRIS Pembayaran"} />}</h2>
        </div>
        <p className="text-sm text-gray-400 mb-4">
          {<LocalizedText text={"\r\n          Unggah gambar QRIS toko. Akan tampil di kasir saat metode bayar QRIS dipilih.\r\n        "} />}</p>

        {qrisUrl ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrisUrl}
              alt={translateText("QRIS Toko", localizedLanguage)}
              className="w-40 h-40 object-contain rounded-lg border border-gray-200 bg-white"
            />
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 bg-gray-100 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-200 cursor-pointer transition-colors w-fit">
                <Upload size={15} />
                {qrisUploading ? <LocalizedText text={"Mengunggah..."} /> : <LocalizedText text={"Ganti Gambar"} />}
                <input type="file" accept="image/*" onChange={handleUploadQris} disabled={qrisUploading} className="hidden" />
              </label>
              <button
                onClick={handleRemoveQris}
                className="flex items-center gap-2 text-red-500 px-4 py-2 rounded-lg text-sm font-medium hover:bg-red-50 transition-colors w-fit"
              >
                <Trash2 size={15} />
                {<LocalizedText text={"\r\n                Hapus\r\n              "} />}</button>
            </div>
          </div>
        ) : (
          <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-gray-300 rounded-xl py-8 cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/30 transition-colors">
            <Upload size={22} className="text-gray-400" />
            <span className="text-sm text-gray-500 font-medium">
              {qrisUploading ? <LocalizedText text={"Mengunggah..."} /> : <LocalizedText text={"Klik untuk unggah gambar QRIS"} />}
            </span>
            <span className="text-xs text-gray-400">{<LocalizedText text={"PNG / JPG"} />}</span>
            <input type="file" accept="image/*" onChange={handleUploadQris} disabled={qrisUploading} className="hidden" />
          </label>
        )}
      </div>

      {/* Suara Notifikasi */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-800 mb-4">{<LocalizedText text={"Suara Notifikasi"} />}</h2>

        <div className="space-y-5">
          <div className="rounded-xl border border-gray-200 bg-gray-0 p-4">
            <div className="flex items-center justify-between gap-3 mb-2">
              <div>
                <p className="text-sm font-semibold text-gray-800">{<LocalizedText text={"Suara Kasir"} />}</p>
                <p className="text-xs text-gray-500">{<LocalizedText text={"Diputar saat ada pesanan baru atau meja selesai"} />}</p>
              </div>
              {cashierSoundUrl && (
                <audio controls src={cashierSoundUrl} className="h-8" />
              )}
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center justify-center bg-indigo-600 text-white px-3 py-2 rounded-lg text-sm font-medium cursor-pointer hover:bg-indigo-700">
                  {soundUploading === 'cashier' ? <LocalizedText text={"Mengunggah..."} /> : <LocalizedText text={"Upload suara"} />}
                  <input type="file" accept="audio/*" onChange={e => handleUploadSound('cashier', e)} className="hidden" />
                </label>
                <button onClick={() => handleTestSound('cashier')} className="bg-gray-200 text-gray-700 px-3 py-2 rounded-lg text-sm font-medium hover:bg-gray-300">
                  {<LocalizedText text={"\r\n                  Tes suara\r\n                "} />}</button>
                {cashierSoundUrl && (
                  <button onClick={() => handleRemoveSound('cashier')} className="text-red-500 px-3 py-2 rounded-lg text-sm font-medium hover:bg-red-50">
                    {<LocalizedText text={"\r\n                    Hapus\r\n                  "} />}</button>
                )}
              </div>
              <div className="w-full max-w-xs">
                <label htmlFor="cashier-tone" className="block text-xs font-medium text-gray-600 mb-1">{<LocalizedText text={"Variasi nada default"} />}</label>
                <CustomSelect
                  id="cashier-tone"
                  ariaLabel={translateText('Variasi nada default kasir', localizedLanguage)}
                  value={cashierTone}
                  onValueChange={value => void handleToneChange('cashier', value)}
                  options={toneOptions.map(option => ({
                    value: option.value,
                    label: <LocalizedText text={option.label} />,
                  }))}
                  className={`${inputClass} pr-9 text-left`}
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-0 p-4">
            <div className="flex items-center justify-between gap-3 mb-2">
              <div>
                <p className="text-sm font-semibold text-gray-800">{<LocalizedText text={"Suara Pelanggan"} />}</p>
                <p className="text-xs text-gray-500">{<LocalizedText text={"Diputar saat pesanan sudah siap di meja pelanggan"} />}</p>
              </div>
              {customerSoundUrl && (
                <audio controls src={customerSoundUrl} className="h-8" />
              )}
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center justify-center bg-indigo-600 text-white px-3 py-2 rounded-lg text-sm font-medium cursor-pointer hover:bg-indigo-700">
                  {soundUploading === 'customer' ? <LocalizedText text={"Mengunggah..."} /> : <LocalizedText text={"Upload suara"} />}
                  <input type="file" accept="audio/*" onChange={e => handleUploadSound('customer', e)} className="hidden" />
                </label>
                <button onClick={() => handleTestSound('customer')} className="bg-gray-200 text-gray-700 px-3 py-2 rounded-lg text-sm font-medium hover:bg-gray-300">
                  {<LocalizedText text={"\r\n                  Tes suara\r\n                "} />}</button>
                {customerSoundUrl && (
                  <button onClick={() => handleRemoveSound('customer')} className="text-red-500 px-3 py-2 rounded-lg text-sm font-medium hover:bg-red-50">
                    {<LocalizedText text={"\r\n                    Hapus\r\n                  "} />}</button>
                )}
              </div>
              <div className="w-full max-w-xs">
                <label htmlFor="customer-tone" className="block text-xs font-medium text-gray-600 mb-1">{<LocalizedText text={"Variasi nada default"} />}</label>
                <CustomSelect
                  id="customer-tone"
                  ariaLabel={translateText('Variasi nada default pelanggan', localizedLanguage)}
                  value={customerTone}
                  onValueChange={value => void handleToneChange('customer', value)}
                  options={toneOptions.map(option => ({
                    value: option.value,
                    label: <LocalizedText text={option.label} />,
                  }))}
                  className={`${inputClass} pr-9 text-left`}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* QR Meja Pelanggan */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center gap-2 mb-4">
          <QrCode size={18} className="text-indigo-600" />
          <h2 className="font-semibold text-gray-800">{<LocalizedText text={"QR Meja Pelanggan"} />}</h2>
        </div>

        {qrReady ? (
          qrError ? (
            <p role="alert" className="text-sm text-red-600">{qrError}</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map(tableNumber => (
                <div key={tableNumber} className="flex flex-col items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={tableQrLinks[tableNumber]}
                    alt={`${translateText('QR Meja ', localizedLanguage)}${tableNumber}`}
                    className="w-24 h-24 rounded-lg bg-white border border-gray-200"
                  />
                  <span className="text-xs font-medium text-gray-700">{<LocalizedText text={"Meja "} />}{tableNumber}</span>
                  <a
                    href={tableQrLinks[tableNumber]}
                    download={`qr-meja-${tableNumber}.png`}
                    className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100"
                  >
                    <Download size={14} />
                    <LocalizedText text="Unduh QR" />
                  </a>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="text-sm text-gray-400">{<LocalizedText text={"Menyiapkan QR meja..."} />}</div>
        )}
      </div>

      {isOwner && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-lg">
              <h2 className="font-semibold text-gray-800 mb-2">
                <LocalizedText text="Impor & Ekspor" />
              </h2>
              <p className="text-sm text-gray-500">
                <LocalizedText text="Unduh salinan data toko dan seluruh file foto produk. Kredensial login tidak disertakan." />
              </p>
              <p className="mt-2 text-xs text-amber-700">
                <LocalizedText text="Backup berisi data bisnis dan transaksi. QR meja perlu dibuat ulang setelah pemulihan." />
              </p>
              <p className="mt-1 text-xs text-gray-500">
                <LocalizedText text="Impor hanya untuk akun owner baru yang belum memiliki data. Akun karyawan dan kredensial login harus dibuat ulang." />
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:items-end">
              <button
                type="button"
                onClick={() => void handleDownloadBackup()}
                disabled={backupDownloading || backupImporting}
                className="flex w-24 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download size={16} />
                {backupDownloading
                  ? <LocalizedText text="Membuat backup..." />
                  : <LocalizedText text="Ekspor" />}
              </button>
              <button
                type="button"
                onClick={() => backupFileInputRef.current?.click()}
                disabled={backupDownloading || backupImporting}
                className="flex w-24 items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FileUp size={16} />
                {backupImporting
                  ? <LocalizedText text="Mengimpor backup..." />
                  : <LocalizedText text="Impor" />}
              </button>
              <input
                ref={backupFileInputRef}
                type="file"
                accept=".zip,application/zip"
                onChange={event => void handleImportBackup(event)}
                className="hidden"
              />
            </div>
          </div>
          {backupMessage && (
            <p role="status" className="mt-3 text-sm text-green-700">{backupMessage}</p>
          )}
          {backupError && (
            <p role="alert" className="mt-3 text-sm text-red-600">{backupError}</p>
          )}
        </div>
      )}

      {/* Kategori */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-800 mb-4">{<LocalizedText text={"Kategori Produk"} />}</h2>

        <div className="flex gap-2 mb-4">
          <input
            value={newCatName}
            onChange={e => setNewCatName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleAddCategory()}
            placeholder={translateText("Nama kategori baru...", localizedLanguage)}
            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            onClick={handleAddCategory}
            className="flex items-center gap-1.5 bg-indigo-600 text-white px-3 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors"
          >
            <Plus size={15} /> {<LocalizedText text={" Tambah\r\n          "} />}</button>
        </div>

        {/* Pilih warna */}
        <div className="flex gap-2 mb-5 flex-wrap">
          {PRESET_COLORS.map(color => (
            <button
              key={color}
              onClick={() => setNewCatColor(color)}
              className={`w-7 h-7 rounded-full transition-transform hover:scale-110 ${newCatColor === color ? "ring-2 ring-offset-2 ring-gray-400 scale-110" : ""}`}
              style={{ backgroundColor: color }}
            />
          ))}
        </div>

        {categories.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-4">{<LocalizedText text={"Belum ada kategori"} />}</p>
        ) : (
          <div className="space-y-2">
            {categories.map(cat => (
              <div key={cat.id} className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-gray-50">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: cat.color }} />
                  {editingCategoryId === cat.id ? (
                    <form
                      className="flex min-w-0 flex-1 items-center gap-2"
                      onSubmit={event => {
                        event.preventDefault()
                        void handleUpdateCategory(cat.id)
                      }}
                    >
                      <input
                        autoFocus
                        aria-label={`${translateText('Nama kategori ', localizedLanguage)}${cat.name}`}
                        value={editingCategoryName}
                        onChange={event => setEditingCategoryName(event.target.value)}
                        onKeyDown={event => {
                          if (event.key === 'Escape') cancelCategoryEdit()
                        }}
                        className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <button
                        type="submit"
                        aria-label={`${translateText('Simpan nama kategori ', localizedLanguage)}${cat.name}`}
                        disabled={categorySavingId === cat.id || !editingCategoryName.trim()}
                        className="text-green-600 transition-colors hover:text-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Check size={17} />
                      </button>
                      <button
                        type="button"
                        aria-label={`${translateText('Batal mengedit kategori ', localizedLanguage)}${cat.name}`}
                        disabled={categorySavingId === cat.id}
                        onClick={cancelCategoryEdit}
                        className="text-gray-400 transition-colors hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <X size={17} />
                      </button>
                    </form>
                  ) : (
                    <span className="truncate text-sm text-gray-700">{cat.name}</span>
                  )}
                </div>
                {editingCategoryId !== cat.id && (
                  <div className="ml-3 flex items-center gap-3">
                    <button
                      type="button"
                      aria-label={`${translateText('Edit kategori ', localizedLanguage)}${cat.name}`}
                      onClick={() => {
                        setEditingCategoryId(cat.id)
                        setEditingCategoryName(cat.name)
                      }}
                      className="text-gray-400 transition-colors hover:text-indigo-600"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label={`${translateText('Hapus kategori ', localizedLanguage)}${cat.name}`}
                      onClick={() => handleDeleteCategory(cat.id)}
                      className="text-gray-400 transition-colors hover:text-indigo-600"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}