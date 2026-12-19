'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useDebounce } from '@/hooks/useDebounce'

export interface SearchableOption {
  ref: string
  cityRef?: string
  label: string
  sublabel?: string
}

interface Props {
  label: string
  placeholder: string
  value: SearchableOption | null
  onSelect: (option: SearchableOption | null) => void
  fetchOptions: (query: string, signal: AbortSignal) => Promise<SearchableOption[]>
  disabled?: boolean
  minChars?: number
}

export default function SearchableSelect({
  label,
  placeholder,
  value,
  onSelect,
  fetchOptions,
  disabled = false,
  minChars = 2,
}: Props) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState<SearchableOption[]>([])
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [retry, setRetry] = useState(0)
  const wrapper = useRef<HTMLDivElement>(null)
  const debounced = useDebounce(query, 350)

  useEffect(() => {
    if (disabled || !open || value || debounced.trim().length < minChars) return
    const controller = new AbortController()
    fetchOptions(debounced.trim(), controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setOptions(result)
        setActive(0)
        setState('ready')
      })
      .catch(() => {
        if (!controller.signal.aborted) setState('error')
      })
    return () => controller.abort()
  }, [debounced, disabled, fetchOptions, minChars, open, retry, value])

  useEffect(() => {
    const outside = (event: MouseEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', outside)
    return () => document.removeEventListener('mousedown', outside)
  }, [])

  const choose = (option: SearchableOption) => {
    onSelect(option)
    setQuery('')
    setOpen(false)
  }

  return (
    <div ref={wrapper} className="relative">
      <label htmlFor={`${id}-input`} className="mb-1.5 block text-sm font-medium text-brand-brown">
        {label}
      </label>
      <input
        id={`${id}-input`}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open && !disabled}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && options[active] ? `${id}-option-${active}` : undefined}
        type="text"
        autoComplete="off"
        disabled={disabled}
        placeholder={placeholder}
        value={value?.label ?? query}
        onChange={(event) => {
          onSelect(null)
          setQuery(event.target.value)
          setOpen(true)
          setOptions([])
          setState('loading')
        }}
        onFocus={() => {
          setOpen(true)
          if (!value) setState('loading')
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false)
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            setOpen(true)
            setActive((current) => Math.min(current + 1, options.length - 1))
          }
          if (event.key === 'ArrowUp') {
            event.preventDefault()
            setActive((current) => Math.max(0, current - 1))
          }
          if (event.key === 'Enter' && open && options[active]) {
            event.preventDefault()
            choose(options[active])
          }
        }}
        className="w-full rounded-xl border border-brand-brown/20 bg-white px-4 py-3 text-sm text-brand-text outline-none focus:border-brand-brown disabled:bg-brand-bg disabled:text-brand-muted"
      />
      {open && !disabled && !value && query.trim().length >= minChars ? (
        <div
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          className="absolute z-20 mt-2 max-h-72 w-full overflow-y-auto rounded-xl border border-brand-brown/10 bg-white shadow-lg"
        >
          {state === 'loading' ? (
            <p role="status" className="p-4 text-sm">
              Шукаємо…
            </p>
          ) : null}
          {state === 'error' ? (
            <div role="alert" className="p-4 text-sm text-error">
              Довідник недоступний.{' '}
              <button
                type="button"
                className="underline"
                onClick={() => {
                  setState('loading')
                  setRetry((current) => current + 1)
                }}
              >
                Повторити
              </button>
            </div>
          ) : null}
          {state === 'ready' && options.length === 0 ? (
            <p role="status" className="p-4 text-sm">
              Нічого не знайдено
            </p>
          ) : null}
          {state === 'ready'
            ? options.map((option, index) => (
                <div
                  id={`${id}-option-${index}`}
                  key={option.ref}
                  role="option"
                  aria-selected={index === active}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(option)}
                  className={`cursor-pointer border-b border-brand-brown/5 px-4 py-3 text-sm last:border-0 ${index === active ? 'bg-brand-bg' : ''}`}
                >
                  <span className="block font-medium text-brand-brown">{option.label}</span>
                  {option.sublabel ? (
                    <span className="block text-xs text-brand-muted">{option.sublabel}</span>
                  ) : null}
                </div>
              ))
            : null}
        </div>
      ) : null}
    </div>
  )
}
