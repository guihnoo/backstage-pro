import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"
import { m as motion } from "framer-motion"
import { MOTION } from "@/lib/motionTokens"

import { cn } from "@/lib/utils"

const Tabs = TabsPrimitive.Root

const TabsList = React.forwardRef(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      "inline-flex h-9 items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground",
      className
    )}
    {...props} />
))
TabsList.displayName = TabsPrimitive.List.displayName

// indicator + active (opcional): a pílula da aba ativa desliza de uma aba para a outra
// (layoutId compartilhado). indicatorClassName pinta a pílula. Motion "troca de aba", 03/12/2026.
const TabsTrigger = React.forwardRef(({ className, indicator, active, indicatorClassName, children, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow",
      indicator && "relative isolate",
      className
    )}
    {...props}>
    {indicator && active ? (
      <motion.span
        aria-hidden="true"
        layoutId={indicator}
        transition={MOTION.tabSwitch}
        className={cn("absolute inset-0 -z-10 rounded-[inherit]", indicatorClassName)}
      />
    ) : null}
    {children}
  </TabsPrimitive.Trigger>
))
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

const TabsContent = React.forwardRef(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      className
    )}
    {...props} />
))
TabsContent.displayName = TabsPrimitive.Content.displayName

export { Tabs, TabsList, TabsTrigger, TabsContent }
