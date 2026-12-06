import { Suspense } from "react";
import { redirect } from "next/navigation";
import Image from "next/image";
import AdminSectionScreen from "@/features/admin/screens/AdminSectionScreen";

export default function AdminSectionPage(props: PageProps<"/admin/[section]">) {
  return (
    <Suspense fallback={<AdminSectionFallback />}>
      <AdminSectionContent params={props.params} />
    </Suspense>
  );
}

async function AdminSectionContent({ params }: { params: PageProps<"/admin/[section]">["params"] }) {
  const { section } = await params;
  if (section === "manage") redirect("/admin/areas");
  return <AdminSectionScreen section={section} />;
}

function AdminSectionFallback() {
  return (
    <main className="dashboard-page admin-shell admin-section-loading" aria-busy="true" aria-label="Loading administrator workspace">
      <aside className="sidebar" aria-hidden="true">
        <div className="sidebar-brand"><span className="brand-mark"><Image src="/Img/2.png" alt="" width={36} height={36} /></span><span><strong>Waste Collection</strong><small>Operations portal</small></span></div>
        <div className="sidebar-section-label">WORKSPACE</div>
        <div className="section-loading-nav"><span /><span /><span /><span /></div>
        <div className="sidebar-section-label sidebar-section-spaced">OPERATIONS</div>
        <div className="section-loading-nav"><span /><span /><span /><span /><span /><span /></div>
      </aside>
      <section className="dashboard-main">
        <header className="dashboard-topbar"><span className="breadcrumbs">Workspace <span>/</span> Loading section</span></header>
        <div className="dashboard-content">
          <div className="dashboard-heading-row"><div><div className="auth-eyebrow">ADMINISTRATION</div><h1>Administrator workspace</h1><p>Opening this section…</p></div></div>
          <section className="panel"><div className="panel-heading"><div><h2>Loading workspace</h2><p>Your administrator tools are being prepared.</p></div></div><div className="table-loading"><span className="spinner spinner-dark" /> Loading section…</div></section>
        </div>
      </section>
    </main>
  );
}
