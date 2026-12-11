import { Skeleton } from '@/components/ui/skeleton'
import { SidebarMenu, SidebarMenuItem } from '@/components/ui/sidebar'

export function SidebarSkeleton() {
  return (
    <SidebarMenu aria-hidden="true" aria-busy="true">
      {Array.from({ length: 9 }).map((_, indice) => (
        <SidebarMenuItem key={indice}>
          <div className="flex items-center gap-3 px-3 py-2.5">
            <Skeleton className="h-4 w-4 shrink-0 bg-sidebar-foreground/20" />
            <Skeleton
              className="h-3.5 bg-sidebar-foreground/20"
              style={{ width: `${55 + (indice % 3) * 12}%` }}
            />
          </div>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  )
}
