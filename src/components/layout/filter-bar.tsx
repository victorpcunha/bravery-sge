'use client'

import { cn } from '@/lib/utils'
import { SearchInput } from '@/components/layout/search-input'

type FilterBarProps = {
  searchValue?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string
  searchLabel?: string
  searchClassName?: string
  searchDebounceMs?: number
  children?: React.ReactNode
  className?: string
}

export function FilterField({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <span className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}

export function FilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder,
  searchLabel,
  searchClassName,
  searchDebounceMs = 0,
  children,
  className,
}: FilterBarProps) {
  return (
    <div className={cn('flex items-end gap-4 flex-wrap', className)}>
      {searchValue !== undefined && onSearchChange && (
        <div className={cn('flex flex-col gap-1.5 flex-1 min-w-[200px]', searchClassName)}>
          {searchLabel && (
            <span className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">{searchLabel}</span>
          )}
          <SearchInput
            value={searchValue}
            onChange={onSearchChange}
            placeholder={searchPlaceholder}
            debounceMs={searchDebounceMs}
            className="min-w-0"
          />
        </div>
      )}
      {children}
    </div>
  )
}
