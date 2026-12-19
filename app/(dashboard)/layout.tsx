import type { PropsWithChildren } from "react";

import { Navbar } from "./_components/navbar";
import { OrgSidebar } from "./_components/org-sidebar";

const DashboardLayout = ({ children }: PropsWithChildren) => {
  return (
    <main className="h-full bg-background overflow-x-hidden">
      <div className="flex gap-3 p-3 h-full">
        <OrgSidebar />
        <div className="flex-1 min-w-0 h-full flex flex-col">
          <Navbar />

          {children}
        </div>
      </div>
    </main>
  );
};

export default DashboardLayout;
