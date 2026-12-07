import { useState } from "react"
import { AppShell, type ModuleId } from "@/components/layout/AppShell"
import { SubnettingPage } from "@/modules/subnetting/SubnettingPage"
import { TopologyPage } from "@/modules/topology/TopologyPage"
import { UtilitiesPage } from "@/modules/utilities/UtilitiesPage"

export function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>("subnetting")

  return (
    <AppShell activeModule={activeModule} onModuleChange={setActiveModule}>
      {activeModule === "subnetting" && <SubnettingPage />}
      {activeModule === "topology" && <TopologyPage />}
      {activeModule === "utilities" && <UtilitiesPage />}
    </AppShell>
  )
}

export default App
