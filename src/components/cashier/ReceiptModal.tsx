'use client'
import { LocalizedText, translateText, useLanguage } from '@/lib/language'


import { useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import { useCurrency } from '@/lib/currency'
import { X, Printer, Share2, ChevronDown } from 'lucide-react'

interface ReceiptItem {
  product_name: string
  category_name?: string | null
  quantity: number
  unit_price: number
  subtotal: number
  note?: string | null
}

const getLabelCount = (quantity: number) => Math.max(1, Math.ceil(quantity))

const getLabelProductName = (item: ReceiptItem) => {
  const category = item.category_name?.trim()
  if (!category) return item.product_name

  const categoryPrefix = `${category}:`
  return item.product_name.trimStart().toLowerCase().startsWith(categoryPrefix.toLowerCase())
    ? item.product_name
    : `${category}: ${item.product_name}`
}

export interface ReceiptData {
  invoice_number: string
  created_at: string
  items: ReceiptItem[]
  subtotal: number
  discount: number
  tax: number
  total: number
  payment_method: string
  payment_account?: string | null
  payment_details: Array<{
    method: string
    amount: number
    payment_account: string | null
  }>
  amount_paid: number
  change_amount: number
  business_name: string
  cashier_name?: string
  address?: string
  phone?: string
  table_number?: number | null
  table_label?: string
}

export default function ReceiptModal({
  data,
  onClose,
}: {
  data: ReceiptData
  onClose: () => void
}) {
  const localizedLanguage = useLanguage().language
  const { formatCurrency } = useCurrency()
  const previewRef = useRef<HTMLDivElement>(null)
  const labelPreviewRefs = useRef<Array<HTMLDivElement | null>>([])
  const [sharing, setSharing] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [printingLabelIndex, setPrintingLabelIndex] = useState<number | null>(null)
  const [labelPrintError, setLabelPrintError] = useState('')
  const [showItemLabels, setShowItemLabels] = useState(false)
  const [openLabelPreviewIndex, setOpenLabelPreviewIndex] = useState<number | null>(null)

  const formatDate = (str: string) =>
    new Date(str).toLocaleDateString(localizedLanguage === 'en' ? 'en-US' : 'id-ID', {
      day: 'numeric', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    }) + ' WIB'

  const paymentLabel: Record<string, string> = {
    cash: translateText('Tunai', localizedLanguage),
    transfer: 'Transfer',
    ewallet: 'E-Wallet',
    qris: 'QRIS',
    mixed: translateText('Split', localizedLanguage),
  }
  const labelDestination = data.table_number != null
    ? `${translateText('Meja', localizedLanguage)} ${data.table_number}`
    : data.table_label?.trim() || translateText('Bawa Pulang', localizedLanguage)
  const labelTime = new Date(data.created_at).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Jakarta',
  })
  const totalLabelCount = data.items.reduce((total, item) => total + getLabelCount(item.quantity), 0)

  // Ambil "foto" dari tampilan preview struk supaya hasil cetak & gambar identik dgn yg di layar
  const captureImage = async () => {
    const node = previewRef.current
    if (!node) return null
    return await toPng(node, { backgroundColor: '#ffffff', pixelRatio: 3 })
  }

  // Cetak: render preview jadi gambar, lalu cetak gambarnya lewat iframe (andal di HP & desktop)
  const handlePrint = async () => {
    setPrinting(true)
    try {
      const dataUrl = await captureImage()
      if (!dataUrl) return

      const iframe = document.createElement('iframe')
      iframe.style.position = 'fixed'
      iframe.style.right = '0'
      iframe.style.bottom = '0'
      iframe.style.width = '0'
      iframe.style.height = '0'
      iframe.style.border = '0'
      document.body.appendChild(iframe)

      const doc = iframe.contentWindow?.document
      if (!doc) { iframe.remove(); return }

      doc.open()
      doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
        @page { size: 58mm auto; margin: 0; }
        html, body { margin: 0; padding: 0; }
        body { width: 58mm; }
        img { width: 100%; display: block; }
      </style></head><body><img src="${dataUrl}" /></body></html>`)
      doc.close()

      const win = iframe.contentWindow
      const imgEl = doc.querySelector('img')
      let fired = false
      const triggerPrint = () => {
        if (fired) return
        fired = true
        win?.focus()
        win?.print()
        setTimeout(() => iframe.remove(), 1000)
      }
      if (imgEl && !imgEl.complete) {
        imgEl.onload = triggerPrint
        setTimeout(triggerPrint, 1500) // fallback kalau onload tak terpicu
      } else {
        setTimeout(triggerPrint, 200)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setPrinting(false)
    }
  }

  const handlePrintLabel = async (item: ReceiptItem, itemIndex: number) => {
    if (printing || printingLabelIndex !== null) return

    setLabelPrintError('')
    setPrintingLabelIndex(itemIndex)

    let iframe: HTMLIFrameElement | null = null
    try {
      const preview = labelPreviewRefs.current[itemIndex]
      if (!preview) throw new Error('Label preview is not available')
      const labelCount = getLabelCount(item.quantity)
      const firstLabelNumber = data.items
        .slice(0, itemIndex)
        .reduce((total, previousItem) => total + getLabelCount(previousItem.quantity), 0) + 1
      const captureHost = document.createElement('div')
      captureHost.style.position = 'fixed'
      captureHost.style.left = '-10000px'
      captureHost.style.top = '0'
      document.body.appendChild(captureHost)

      let imageUrls: string[]
      try {
        imageUrls = []
        for (let copy = 0; copy < labelCount; copy += 1) {
          const label = preview.cloneNode(true) as HTMLDivElement
          const orderNumber = label.querySelector<HTMLElement>('[data-label-order]')
          if (!orderNumber) throw new Error('Label order number is not available')
          orderNumber.textContent = `${firstLabelNumber + copy}/${totalLabelCount}`
          captureHost.appendChild(label)
          try {
            imageUrls.push(await toPng(label, { backgroundColor: '#ffffff', pixelRatio: 3 }))
          } finally {
            label.remove()
          }
        }
      } finally {
        captureHost.remove()
      }

      const printFrame = document.createElement('iframe')
      iframe = printFrame
      printFrame.style.position = 'fixed'
      printFrame.style.right = '0'
      printFrame.style.bottom = '0'
      printFrame.style.width = '0'
      printFrame.style.height = '0'
      printFrame.style.border = '0'
      document.body.appendChild(printFrame)

      const doc = printFrame.contentDocument
      const win = printFrame.contentWindow
      if (!doc || !win) throw new Error('Unable to access print frame')

      doc.open()
      doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
        @page { size: 40mm 30mm; margin: 0; }
        html, body { width: 40mm; height: 30mm; margin: 0; padding: 0; }
        img {
          display: block;
          box-sizing: border-box;
          width: 40mm;
          height: 30mm;
          page-break-after: always;
          break-after: page;
        }
        img:last-child { page-break-after: auto; break-after: auto; }
      </style></head><body></body></html>`)
      doc.close()

      for (const imageUrl of imageUrls) {
        const image = doc.createElement('img')
        image.src = imageUrl
        doc.body.appendChild(image)
      }

      let cleaned = false
      const cleanup = () => {
        if (cleaned) return
        cleaned = true
        printFrame.remove()
        setPrintingLabelIndex(null)
      }

      win.addEventListener('afterprint', cleanup, { once: true })
      window.setTimeout(cleanup, 30000)
      const images = Array.from(doc.querySelectorAll('img'))
      let fired = false
      const triggerPrint = () => {
        if (fired) return
        fired = true
        try {
          win.focus()
          win.print()
        } catch (error) {
          console.error('Gagal mencetak label item:', error)
          setLabelPrintError(translateText('Gagal menyiapkan label untuk dicetak.', localizedLanguage))
          cleanup()
        }
      }
      if (images.every((image) => image.complete)) {
        window.setTimeout(triggerPrint, 200)
      } else {
        images.forEach((image) => {
          image.onload = () => {
            if (images.every((loadedImage) => loadedImage.complete)) triggerPrint()
          }
        })
        window.setTimeout(triggerPrint, 1500)
      }
    } catch (error) {
      console.error('Gagal menyiapkan label item:', error)
      iframe?.remove()
      setPrintingLabelIndex(null)
      setLabelPrintError(translateText('Gagal menyiapkan label untuk dicetak.', localizedLanguage))
    }
  }

  // Bagikan/simpan struk sebagai gambar PNG — jalan di semua kondisi (termasuk in-app browser & HP tanpa printer)
  const handleShare = async () => {
    setSharing(true)
    try {
      const dataUrl = await captureImage()
      if (!dataUrl) return
      const blob = await (await fetch(dataUrl)).blob()
      const file = new File([blob], `struk-${data.invoice_number}.png`, { type: 'image/png' })

      const nav = navigator as Navigator & {
        canShare?: (d: { files: File[] }) => boolean
        share?: (d: { files?: File[]; title?: string; text?: string }) => Promise<void>
      }

      if (nav.canShare && nav.share && nav.canShare({ files: [file] })) {
        await nav.share({
          files: [file],
          title: translateText('Struk Pembayaran', localizedLanguage),
          text: `${translateText('Struk', localizedLanguage)} ${data.invoice_number}`,
        })
      } else {
        // Fallback: download gambar
        const a = document.createElement('a')
        a.href = dataUrl
        a.download = `struk-${data.invoice_number}.png`
        a.click()
      }
    } catch (err) {
      // Diabaikan kalau user membatalkan dialog share
      console.error(err)
    } finally {
      setSharing(false)
    }
  }

  return (
    <>
      {/* Modal UI */}
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/50">
        <div className="bg-white rounded-2xl w-full max-w-sm max-h-[90vh] overflow-y-auto">

          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h3 className="font-bold text-gray-900">{<LocalizedText text={"Struk Pembayaran"} />}</h3>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
              <X size={20} />
            </button>
          </div>

          {/* Preview Struk */}
          <div className="p-5">
            <div ref={previewRef} className="bg-gray-50 rounded-xl p-4 font-mono text-xs space-y-1">
              <p className="text-center font-bold text-sm text-gray-900 placeholder-gray-400">{data.business_name}</p>
              {data.address && <p className="text-center text-gray-500">{data.address}</p>}
              {data.phone && <p className="text-center text-gray-500">{data.phone}</p>}
              <p className="text-center text-gray-300">{'- '.repeat(16)}</p>
              <p className="text-gray-600">{<LocalizedText text={"No: "} />}{data.invoice_number}</p>
              <p className="text-gray-600">{<LocalizedText text={"Tgl: "} />}{formatDate(data.created_at)}</p>
              {((data.table_label || data.table_number != null) || data.cashier_name) && (
                <p className="text-gray-600">
                  {data.cashier_name && (
                    <>
                      <LocalizedText text="Kasir" />: {data.cashier_name}
                    </>
                  )}
                  {data.cashier_name && (data.table_label || data.table_number != null) ? ' | ' : ''}
                  {data.table_number != null ? (
                    <><LocalizedText text="Meja" /> {data.table_number}</>
                  ) : data.table_label}
                </p>
              )}
              <p className="text-gray-300">{'- '.repeat(16)}</p>

              {data.items.map((item, i) => (
                <div key={i}>
                  <p className="text-gray-700">{item.product_name}</p>
                  <div className="flex justify-between text-gray-500 pl-2">
                    <span>{item.quantity}{<LocalizedText text={"x "} />}{formatCurrency(item.unit_price)}</span>
                    <span>{formatCurrency(item.subtotal)}</span>
                  </div>
                  {item.note?.trim() && (
                    <p className="pl-2 whitespace-pre-wrap break-words text-gray-600">
                      <LocalizedText text="Catatan:" /> {item.note}
                    </p>
                  )}
                </div>
              ))}

              <p className="text-gray-300">{'- '.repeat(16)}</p>
              <div className="flex justify-between text-gray-600">
                <span>{<LocalizedText text={"Subtotal"} />}</span><span>{formatCurrency(data.subtotal)}</span>
              </div>
              {data.discount > 0 && (
                <div className="flex justify-between text-red-400">
                  <span>{<LocalizedText text={"Diskon"} />}</span><span>{<LocalizedText text={"-"} />}{formatCurrency(data.discount)}</span>
                </div>
              )}
              {data.tax > 0 && (
                <div className="flex justify-between text-orange-400">
                  <span>{<LocalizedText text={"Pajak"} />}</span><span>{<LocalizedText text={"+"} />}{formatCurrency(data.tax)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-gray-800 text-sm border-t border-gray-200 pt-1">
                <span>{<LocalizedText text={"TOTAL"} />}</span><span>{formatCurrency(data.total)}</span>
              </div>
              <p className="text-gray-300">{'- '.repeat(16)}</p>
              {data.payment_method === 'mixed' ? (
                <>
                  <p className="font-medium text-gray-700"><LocalizedText text="Rincian pembayaran" /></p>
                  {data.payment_details.map((detail, index) => (
                    <div key={`${detail.method}-${index}`}>
                      <div className="flex justify-between text-gray-600">
                        <span>{paymentLabel[detail.method] ?? detail.method}</span>
                        <span>{formatCurrency(detail.amount)}</span>
                      </div>
                      {detail.method === 'transfer' && detail.payment_account && (
                        <p className="text-gray-500">
                          <LocalizedText text="Rekening:" /> {detail.payment_account}
                        </p>
                      )}
                    </div>
                  ))}
                  <div className="flex justify-between text-gray-600">
                    <span><LocalizedText text="Total Diterima" /></span>
                    <span>{formatCurrency(data.amount_paid)}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-between text-gray-600">
                    <span>{<LocalizedText text={"Bayar ("} />}{paymentLabel[data.payment_method]}{<LocalizedText text={")"} />}</span>
                    <span>{formatCurrency(data.amount_paid)}</span>
                  </div>
                  {data.payment_method === 'transfer' && data.payment_account && (
                    <div className="text-gray-600">
                      <span>{<LocalizedText text={"Rekening: "} />}</span><span>{data.payment_account}</span>
                    </div>
                  )}
                </>
              )}
              {(data.payment_method === 'cash' || data.payment_method === 'mixed') && (
                <div className="flex justify-between text-green-600 font-medium">
                  <span>{<LocalizedText text={"Kembalian"} />}</span><span>{formatCurrency(data.change_amount)}</span>
                </div>
              )}
              <p className="text-center text-gray-400 pt-2">{<LocalizedText text={"— Terima kasih! —"} />}</p>
            </div>

            <div className="mt-4 border-t border-gray-100 pt-4">
              <button
                type="button"
                onClick={() => setShowItemLabels((visible) => !visible)}
                aria-expanded={showItemLabels}
                aria-controls="receipt-item-labels"
                className="flex w-full items-center justify-between text-sm font-semibold text-gray-800"
              >
                <span>
                  <LocalizedText text="Label Item" /> <span className="font-normal text-gray-400">(40 × 30 mm)</span>
                </span>
                <ChevronDown
                  size={16}
                  className={`shrink-0 text-gray-500 transition-transform ${showItemLabels ? 'rotate-180' : ''}`}
                />
              </button>
              {showItemLabels && (
                <div id="receipt-item-labels" className="mt-2">
                  <div className="space-y-2">
                    {data.items.map((item, index) => {
                      const labelNumber = data.items
                        .slice(0, index)
                        .reduce((total, previousItem) => total + getLabelCount(previousItem.quantity), 0) + 1
                      return (
                        <div key={`label-${index}`} className="rounded-lg bg-gray-50 px-3 py-2">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-1">
                            <p className="truncate text-sm font-medium text-gray-800">{item.product_name}</p>
                            <p className="shrink-0 text-xs text-gray-500">{item.quantity}{<LocalizedText text={"x "} />}</p>
                          </div>
                          <button
                            onClick={() => handlePrintLabel(item, index)}
                            disabled={printing || printingLabelIndex !== null}
                            className="shrink-0 flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                          >
                            <Printer size={14} />
                            {printingLabelIndex === index
                              ? <LocalizedText text="Menyiapkan..." />
                              : <LocalizedText text="Cetak Label" />}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setOpenLabelPreviewIndex((current) => current === index ? null : index)}
                          aria-expanded={openLabelPreviewIndex === index}
                          aria-controls={`label-preview-${index}`}
                          className="mt-2 flex w-full items-center justify-between text-xs text-gray-600"
                        >
                          <LocalizedText text="Pratinjau" />
                          <ChevronDown
                            size={14}
                            className={`transition-transform ${openLabelPreviewIndex === index ? 'rotate-180' : ''}`}
                          />
                        </button>
                        <div
                          id={`label-preview-${index}`}
                          className="mt-2 flex justify-center rounded-md border border-dashed border-gray-300 bg-white p-2"
                          aria-hidden={openLabelPreviewIndex !== index}
                          style={openLabelPreviewIndex === index ? undefined : { position: 'fixed', left: '-10000px', top: 0 }}
                        >
                          <div
                            ref={(element) => { labelPreviewRefs.current[index] = element }}
                            style={{
                              boxSizing: 'border-box',
                              width: '40mm',
                              height: '30mm',
                              padding: '2mm',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'center',
                              alignItems: 'stretch',
                              overflow: 'hidden',
                              fontFamily: 'Arial, sans-serif',
                              color: '#000',
                            }}
                          >
                            <div style={{ width: '100%', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', fontSize: '6pt', lineHeight: 1, textAlign: 'left' }}>
                              No. {data.invoice_number}
                            </div>
                            <div style={{ display: 'flex', width: '100%', alignItems: 'center', gap: '1mm', marginTop: '1mm', marginBottom: '1mm', overflow: 'hidden', whiteSpace: 'nowrap', fontSize: '8pt', lineHeight: 1.1 }}>
                              <span>{labelTime}</span>
                              <span>|</span>
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{labelDestination}</span>
                            </div>
                            <div style={{ display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center', width: '100%', minHeight: 0, overflow: 'hidden', textAlign: 'left' }}>
                              <span style={{ display: 'block', width: '100%', overflow: 'hidden', overflowWrap: 'anywhere', fontSize: '10pt', fontWeight: 600, lineHeight: 1.05 }}>
                                {getLabelProductName(item)}
                              </span>
                              {item.note?.trim() && (
                                <span style={{ width: '100%', maxHeight: '2.2em', marginTop: '1mm', overflow: 'hidden', overflowWrap: 'anywhere', fontSize: '8pt', lineHeight: 1.1 }}>
                                  {item.note.trim()}
                                </span>
                              )}
                            </div>
                            <div data-label-order="" style={{ width: '100%', marginTop: '1mm', fontSize: '9pt', fontWeight: 700, textAlign: 'left' }}>
                              {labelNumber}/{totalLabelCount}
                            </div>
                          </div>
                        </div>
                        </div>
                      )
                    })}
                  </div>
                  {labelPrintError && (
                    <p role="alert" className="mt-2 text-xs text-red-600">{labelPrintError}</p>
                  )}
                </div>
              )}
            </div>

            {/* Tombol */}
            <div className="mt-4 space-y-2">
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={handleShare}
                  disabled={sharing}
                  className="py-2.5 border border-indigo-200 bg-indigo-50 text-indigo-700 rounded-xl text-sm font-medium hover:bg-indigo-100 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Share2 size={15} />
                  {sharing ? <LocalizedText text={"Membuat..."} /> : <LocalizedText text={"Bagikan"} />}
                </button>
                <button
                  onClick={handlePrint}
                  disabled={printing || printingLabelIndex !== null}
                  className="py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Printer size={15} />
                  {printing ? <LocalizedText text={"Menyiapkan..."} /> : <LocalizedText text={"Cetak"} />}
                </button>
              </div>
              <button
                onClick={onClose}
                className="w-full py-2.5 border border-gray-300 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                {<LocalizedText text={"\r\n                Tutup\r\n              "} />}</button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
