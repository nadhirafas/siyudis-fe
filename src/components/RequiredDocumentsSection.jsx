import { Upload } from 'lucide-react'
import {
  uploadRule,
  resolveEffectiveConditionalRulesForStudent,
  evaluateFieldRequiredForProdi,
  buildFieldStatusBadgesForStudent,
} from '../services/mahasiswaStatus'

const CARD_SURFACE_STYLE = {
  backgroundColor: '#F6F9FD',
  backgroundImage: [
    'radial-gradient(circle at 12% 14%, rgba(238, 244, 250, 0.85) 0%, rgba(238, 244, 250, 0) 48%)',
    'radial-gradient(circle at 88% 82%, rgba(245, 197, 24, 0.08) 0%, rgba(245, 197, 24, 0) 45%)',
    'radial-gradient(circle at 92% 16%, rgba(0, 51, 102, 0.07) 0%, rgba(0, 51, 102, 0) 46%)',
  ].join(', '),
}

function formatMaxSizeLabel(rawSize) {
  const clean = String(rawSize || '5 MB')
    .replace(/\s+/g, '')
    .toUpperCase()
  return clean || '5MB'
}

function renderTextWithLinks(text) {
  const urlRegex = /(https?:\/\/[^\s,)]+)/g
  const parts = String(text).split(urlRegex)

  return parts.map((part, idx) => {
    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="break-all font-medium text-[#2563EB] hover:underline"
        >
          {part}
        </a>
      )
    }
    return <span key={idx}>{part}</span>
  })
}

function renderCardDescription(description) {
  if (!description) return null

  const lines = String(description)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  return (
    <div className="mt-3 space-y-1.5 text-[12.5px] leading-[1.55] text-[#475569]">
      {lines.map((line, idx) => {
        const isBullet = line.startsWith('•') || line.startsWith('-')
        const content = isBullet ? line.replace(/^[•-]\s*/, '') : line

        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[#475569]" />
              <div className="min-w-0 flex-1">{renderTextWithLinks(content)}</div>
            </div>
          )
        }

        return <p key={idx}>{renderTextWithLinks(content)}</p>
      })}
    </div>
  )
}

function normalizeBadgeItem(raw) {
  const label = typeof raw === 'string' ? raw.trim() : String(raw?.label || '').trim()
  if (!label) return null

  const isOptional = /opsional|optional/i.test(label) && !/wajib/i.test(label)
  const variant = isOptional
    ? 'slate'
    : typeof raw === 'object' && raw?.variant
      ? raw.variant
      : /wajib|khusus/i.test(label)
        ? 'amber'
        : 'slate'

  return { label, variant }
}

export default function RequiredDocumentsSection({
  documents = [],
  prodiList = [],
  selectedProdi = null,
  uploadedFiles = {},
  onPickFile,
  readOnly = false,
  headerRight = null,
}) {
  return (
    <div className="space-y-4 rounded-2xl border border-[#E6ECF5] bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[16px] font-bold text-[#0F172A]">Dokumen Persyaratan</h3>
        {headerRight}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {documents.map((doc, index) => {
          const rule = uploadRule(doc.type, doc)
          const isPhoto =
            String(doc.type || '').toLowerCase() === 'image' ||
            /pas\s*photo|foto/i.test(doc.name || '')
          const actionLabel = isPhoto ? 'Pilih Foto JPG/PNG' : `Pilih Berkas ${rule.label}`
          const maxSizeText = formatMaxSizeLabel(doc.maxFileSize || doc.max_file_size)

          const effectiveRules = resolveEffectiveConditionalRulesForStudent(doc, prodiList)
          const rawBadges = buildFieldStatusBadgesForStudent(doc, prodiList)

          const badges = []
          const seenLabels = new Set()
          rawBadges.forEach((item) => {
            const normalized = normalizeBadgeItem(item)
            if (!normalized) return
            const key = normalized.label.toLowerCase()
            if (!seenLabels.has(key)) {
              seenLabels.add(key)
              badges.push(normalized)
            }
          })

          const isRequiredNow = evaluateFieldRequiredForProdi(doc, selectedProdi, prodiList)
          const uploadedFile = uploadedFiles?.[doc.id]

          return (
            <div
              key={doc.id ?? index}
              style={CARD_SURFACE_STYLE}
              className="flex h-[320px] flex-col justify-between overflow-hidden rounded-2xl border border-[#E6ECF5] p-5 transition hover:border-[#CBD5E1]"
            >
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex shrink-0 items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EBF1F8] text-[12px] font-bold text-[#526987]">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <h4 className="line-clamp-2 text-[13.5px] font-bold leading-[1.35] text-[#1E293B]">
                      {doc.name}
                      {isRequiredNow && <span className="ml-0.5 text-rose-500">*</span>}
                    </h4>

                    {badges.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {badges.map((badge, bIdx) => (
                          <span
                            key={bIdx}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                              badge.variant === 'amber'
                                ? 'bg-[#FEF3C7] text-[#B45309]'
                                : 'bg-[#F1F5F9] text-[#475569]'
                            }`}
                          >
                            {badge.label}
                          </span>
                        ))}
                        {selectedProdi && effectiveRules.length > 0 && (
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                              isRequiredNow
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-slate-200/80 text-slate-600'
                            }`}
                          >
                            {isRequiredNow ? 'Wajib untuk prodi Anda' : 'Opsional untuk prodi Anda'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                  {renderCardDescription(doc.description)}

                  {uploadedFile?.name && (
                    <p className="mt-2.5 truncate rounded-lg border border-[#E2E8F0] bg-white/90 px-2.5 py-1 text-[11px] font-medium text-[#0F172A]">
                      {uploadedFile.name}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 flex shrink-0 items-center justify-between gap-2 rounded-xl border border-[#E5EBF3] bg-white/90 px-3.5 py-2.5">
                {readOnly ? (
                  <button
                    type="button"
                    onClick={() => onPickFile?.(doc, rule)}
                    className="inline-flex min-w-0 items-center gap-2 text-left text-[12px] font-bold text-[#1E293B] transition hover:text-[#0B3A68]"
                  >
                    <Upload size={14} className="shrink-0 text-[#475569]" />
                    <span className="truncate">{actionLabel}</span>
                  </button>
                ) : (
                  <label className="inline-flex min-w-0 cursor-pointer items-center gap-2 text-left text-[12px] font-bold text-[#1E293B] transition hover:text-[#0B3A68]">
                    <Upload size={14} className="shrink-0 text-[#475569]" />
                    <span className="truncate">
                      {uploadedFile?.name ? 'Ganti Berkas' : actionLabel}
                    </span>
                    <input
                      type="file"
                      accept={rule.accept}
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) onPickFile?.(doc, file, rule)
                        e.target.value = ''
                      }}
                    />
                  </label>
                )}

                <span className="shrink-0 text-[11.5px] font-medium text-[#94A3B8]">
                  Maks {maxSizeText}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}