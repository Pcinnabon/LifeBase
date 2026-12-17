import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from 'cn'
import { Tabs as TabsPrimitive } from 'radix-ui'

/*
 * Tabs with an indicator that slides to the chosen tab: a raised segment (default) or
 * a line under the tab (line). The indicator is measured from the active tab, so tabs
 * of any width work; it does not move on the first paint.
 */

function Tabs({
  className,
  orientation = 'horizontal',
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      className={cn('group/tabs flex flex-col gap-2', className)}
      orientation={orientation}
      {...props}
    />
  )
}

const tabsListVariants = cva(
  'group/tabs-list relative inline-flex w-fit items-center text-muted-foreground',
  {
    variants: {
      variant: {
        default: 'h-9 rounded-md bg-muted p-[3px]',
        line: 'h-9 gap-4 border-b border-border',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

interface IndicatorBox {
  left: number
  width: number
}

/** Follows the active tab of a list: its position, updated on changes and resizes. */
function useIndicator(list: React.RefObject<HTMLDivElement | null>) {
  const [box, setBox] = React.useState<IndicatorBox | null>(null)
  React.useLayoutEffect(() => {
    const element = list.current
    if (!element) return undefined
    const measure = () => {
      const active = element.querySelector<HTMLElement>(
        '[data-slot=tabs-trigger][data-state=active]',
      )
      setBox(
        active ? { left: active.offsetLeft, width: active.offsetWidth } : null,
      )
    }
    measure()
    const changes = new MutationObserver(measure)
    changes.observe(element, {
      attributes: true,
      attributeFilter: ['data-state'],
      subtree: true,
    })
    const resizes = new ResizeObserver(measure)
    resizes.observe(element)
    return () => {
      changes.disconnect()
      resizes.disconnect()
    }
  }, [list])
  return box
}

function TabsList({
  className,
  variant = 'default',
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> &
  VariantProps<typeof tabsListVariants>) {
  const list = React.useRef<HTMLDivElement>(null)
  const box = useIndicator(list)
  // The indicator appears in place, and only later changes slide.
  const [placed, setPlaced] = React.useState(false)
  React.useEffect(() => {
    if (!box || placed) return undefined
    const frame = requestAnimationFrame(() => setPlaced(true))
    return () => cancelAnimationFrame(frame)
  }, [box, placed])
  return (
    <TabsPrimitive.List
      ref={list}
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    >
      {box && (
        <span
          aria-hidden="true"
          data-slot="tabs-indicator"
          className={cn(
            'pointer-events-none absolute left-0 ease-standard',
            placed && 'transition-[transform,width] duration-(--duration-base)',
            variant === 'line'
              ? '-bottom-px h-0.5 rounded-full bg-tone'
              : 'inset-y-[3px] rounded-sm bg-card shadow-sm',
          )}
          style={{
            width: box.width,
            transform: `translateX(${box.left}px)`,
          }}
        />
      )}
      {children}
    </TabsPrimitive.List>
  )
}

function TabsTrigger({
  className,
  onMouseDown,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      // Radix focuses a tab from script when it is pressed (Safari does not focus
      // buttons on a click), and Chrome draws the focus ring for that script focus on
      // the first click after a page loads. Focusing it first without the ring keeps
      // the ring for the keyboard only; Radix's own focus() then changes nothing.
      onMouseDown={(event) => {
        if (event.button === 0 && !event.ctrlKey) {
          event.currentTarget.focus({ focusVisible: false })
        }
        onMouseDown?.(event)
      }}
      className={cn(
        'relative z-10 inline-flex h-full flex-1 items-center justify-center gap-1.5 rounded-sm px-3 text-sm font-medium whitespace-nowrap transition-colors duration-(--duration-base) ease-standard outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 data-[state=active]:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*="size-"])]:size-4',
        'group-data-[variant=line]/tabs-list:px-0',
        className,
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn('flex-1 text-sm outline-none', className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants }
